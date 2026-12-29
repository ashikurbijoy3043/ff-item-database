/**
 * FFDB v1 Binary Container Decoder + FFSE v2 (RSA-2048-OAEP + AES-256-GCM) Encrypted Binary Client
 *
 * FFSE v2 Wire Format (application/octet-stream):
 *   [0..4]   Magic: "FFSE"
 *   [4]      Version: 2
 *   [5..7]   Encrypted AES key length (uint16 LE, 256 for RSA-2048)
 *   [7..19]  12-byte AES-256-GCM IV
 *   [19..275] RSA-2048-OAEP(SHA-256) wrapped 32-byte AES-256 key
 *   [275..]  AES-256-GCM ciphertext || 16-byte auth tag
 */

export interface DecodedFFDB<T = unknown> {
  data: T;
  version: number;
  compressedBytes: number;
  uncompressedBytes: number;
  sha256: string;
  verified: boolean;
  decodeMs: number;
}

export interface EphemeralRsaSession {
  publicKeySpkiB64: string;
  privateKey: CryptoKey;
}

let cachedRsaSessionPromise: Promise<EphemeralRsaSession> | null = null;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function getEphemeralRsaSession(): Promise<EphemeralRsaSession> {
  if (!cachedRsaSessionPromise) {
    cachedRsaSessionPromise = (async () => {
      const pair = await crypto.subtle.generateKey(
        {
          name: "RSA-OAEP",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        false,
        ["encrypt", "decrypt"]
      );
      const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
      return {
        publicKeySpkiB64: bytesToB64(new Uint8Array(spki)),
        privateKey: pair.privateKey,
      };
    })();
  }
  return cachedRsaSessionPromise;
}

export async function fetchAndDecryptFFSE(
  url: string,
  itemId: number
): Promise<Uint8Array> {
  const session = await getEphemeralRsaSession();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: String(itemId),
      pub: session.publicKeySpkiB64,
    }),
  });
  if (!res.ok) {
    throw new Error(`FFSE fetch failed: HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== "FFSE" || bytes[4] !== 2) {
    throw new Error("Invalid FFSE v2 binary envelope");
  }

  const encKeyLen = view.getUint16(5, true);
  const iv = bytes.slice(7, 19);
  const wrappedKey = bytes.slice(19, 19 + encKeyLen);
  const ciphertext = bytes.slice(19 + encKeyLen);

  // Unwrap 256-bit AES key using ephemeral RSA-2048 private key
  const rawAesKey = await crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    session.privateKey,
    wrappedKey
  );
  const aesKey = await crypto.subtle.importKey(
    "raw",
    rawAesKey,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  // Decrypt AES-256-GCM authenticated payload
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    aesKey,
    ciphertext
  );
  return new Uint8Array(plainBuf);
}

export async function fetchAndDecodeFFDB<T = unknown>(
  url: string
): Promise<DecodedFFDB<T>> {
  const t0 = performance.now();
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`FFDB binary fetch failed: HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== "FFDB") {
    throw new Error(`Invalid FFDB magic header: ${magic}`);
  }

  const version = view.getUint8(4);
  const flags = view.getUint8(5);
  const payloadLen = view.getUint32(6, true);
  const expectedSha = bytesToHex(bytes.slice(10, 42));
  const payloadSlice = bytes.slice(42, 42 + payloadLen);

  let rawJsonBytes: Uint8Array;
  if (flags === 1) {
    const ds = new DecompressionStream("gzip");
    const writer = ds.writable.getWriter();
    writer.write(payloadSlice);
    writer.close();
    const decompressedBuf = await new Response(ds.readable).arrayBuffer();
    rawJsonBytes = new Uint8Array(decompressedBuf);
  } else {
    rawJsonBytes = payloadSlice;
  }

  let verified = false;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      rawJsonBytes.buffer.slice(
        rawJsonBytes.byteOffset,
        rawJsonBytes.byteOffset + rawJsonBytes.byteLength
      ) as ArrayBuffer
    );
    const actualSha = bytesToHex(new Uint8Array(digest));
    verified = actualSha === expectedSha;
  }

  const text = new TextDecoder("utf-8").decode(rawJsonBytes);
  const data = JSON.parse(text) as T;

  return {
    data,
    version,
    compressedBytes: buf.byteLength,
    uncompressedBytes: rawJsonBytes.byteLength,
    sha256: expectedSha,
    verified,
    decodeMs: Math.round(performance.now() - t0),
  };
}

export async function signHmacSha256(
  secret: string,
  method: string,
  pathname: string,
  timestampSec: number
): Promise<string> {
  const payload = `${method.toUpperCase()}:${pathname}:${timestampSec}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}
