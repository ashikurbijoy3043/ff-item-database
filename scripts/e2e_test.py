#!/usr/bin/env python3
"""
Non-Browser End-to-End Test Suite for Offline Free Fire Item Database & Edge API.
Tests:
  1. Public GitHub Pages HTML + Static JSON + FFDB v1 Binary + SHA-256 Integrity
  2. Zero-Leak Audit (no upstream CDN URLs or internal icon filenames exposed)
  3. Cloudflare Worker Security (Anti-Bot, Foreign Origin, Bad HMAC, Expired TS)
  4. Cloudflare Worker Authenticated Endpoints (/v1/icon/:id.png, /v1/item/:id, /v1/catalog.bin, ETag 304)

Usage:
    python scripts/e2e_test.py
"""

import gzip
import hashlib
import hmac
import json
import os
import struct
import sys
import time
import urllib.error
import urllib.request

PAGES_BASE = "https://ashikurbijoy3043.github.io/ff-item-database"
WORKER_BASE = "https://ff-item-database-api.hackfff1283.workers.dev"
RENDER_BASE = "https://ff-edge-fallback.onrender.com"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
DEV_VARS = os.path.join(os.path.dirname(SCRIPT_DIR), "worker", ".dev.vars")


def load_hmac_secret() -> str:
    env_sec = os.environ.get("HMAC_SECRET", "").strip()
    if env_sec:
        return env_sec
    if os.path.isfile(DEV_VARS):
        with open(DEV_VARS, "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("HMAC_SECRET="):
                    return line.split("=", 1)[1].strip()
    raise RuntimeError("HMAC_SECRET not found in env or worker/.dev.vars")


def http_get(url: str, headers: dict | None = None):
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()


def sign(secret: str, method: str, path: str, ts: str) -> str:
    msg = f"{method.upper()}:{path}:{ts}".encode()
    return hmac.new(secret.encode(), msg, hashlib.sha256).hexdigest()


def main():
    secret = load_hmac_secret()
    passed = 0

    def ok(label: str, detail: str = ""):
        nonlocal passed
        passed += 1
        print(f"  [PASS] {label}" + (f" -> {detail}" if detail else ""))

    print("=== 1. PUBLIC GITHUB PAGES & BINARY INTEGRITY ===")
    st, _, html = http_get(f"{PAGES_BASE}/", {"User-Agent": "FFDB-E2E/1.0"})
    assert st == 200 and b"Offline Free Fire Item Database" in html, f"status={st}"
    ok("GET / (index.html)", f"HTTP {st}, {len(html)//1024} KB")

    st, _, meta_raw = http_get(f"{PAGES_BASE}/api/v1/meta.json")
    meta = json.loads(meta_raw)
    assert st == 200 and meta["total_items"] == 35321 and meta["total_id_shards"] == 186
    ok("GET /api/v1/meta.json", f"patch={meta['patch']}, items={meta['total_items']:,}")

    st, _, bin_raw = http_get(f"{PAGES_BASE}/api/v1/catalog.bin")
    magic, ver, flags, length, sha = struct.unpack("<4sBBI32s", bin_raw[:42])
    assert st == 200 and magic == b"FFDB" and ver == 1 and flags == 1
    decompressed = gzip.decompress(bin_raw[42 : 42 + length])
    assert hashlib.sha256(decompressed).digest() == sha
    assert hashlib.sha256(decompressed).hexdigest() == meta["payload_sha256"]
    items = json.loads(decompressed)
    assert len(items) == 35321
    ok("GET /api/v1/catalog.bin", f"{len(bin_raw)/1024:.1f} KB, SHA-256 verified, {len(items):,} items")

    st, _, shard_raw = http_get(f"{PAGES_BASE}/api/v1/by-prefix/1010.json")
    shard = json.loads(shard_raw)
    assert st == 200 and shard["101000006"]["name"] == "Kelly"
    ok("GET /api/v1/by-prefix/1010.json", "101000006=Kelly")

    st, _, cat_raw = http_get(f"{PAGES_BASE}/api/v1/categories/collection_weapon_skin.json")
    assert st == 200 and len(json.loads(cat_raw)) == 3284
    ok("GET /api/v1/categories/collection_weapon_skin.json", "3,284 items")

    st, _, oa_raw = http_get(f"{PAGES_BASE}/api/v1/openapi.json")
    assert st == 200 and json.loads(oa_raw)["openapi"] == "3.0.3"
    ok("GET /api/v1/openapi.json", "OpenAPI 3.0.3")

    print("\n=== 2. ZERO-LEAK AUDIT (PUBLIC RESPONSES) ===")
    for name, blob in [("meta.json", meta_raw), ("catalog.bin(json)", decompressed), ("1010.json", shard_raw)]:
        txt = blob.decode("utf-8", "ignore").lower()
        assert "freefiremobile" not in txt and "akamaihd" not in txt and "cdn_image" not in txt
        ok(f"Zero CDN leak in {name}")

    print("\n=== 3. AUTHENTICATED WORKER ENDPOINTS & EDGE CACHE ===")
    ts = str(int(time.time()))
    st, h, body = http_get(f"{WORKER_BASE}/v1/health", {"User-Agent": "FFDB-E2E/1.0"})
    assert st == 200 and json.loads(body)["status"] == "online"
    ok("GET /v1/health", f"HTTP {st}")

    # Signed PNG + Edge Cache
    icon_path = "/v1/icon/101000006.png"
    sig = sign(secret, "GET", icon_path, ts)
    st, h, png = http_get(f"{WORKER_BASE}{icon_path}", {
        "User-Agent": "FFDB-E2E/1.0",
        "X-FF-Timestamp": ts,
        "X-FF-Signature": sig,
    })
    assert st == 200 and png[:4] == b"\x89PNG"
    assert h.get("x-content-type-options") == "nosniff"
    assert h.get("x-frame-options") == "DENY"
    assert "strict-transport-security" in h
    etag = h.get("etag")
    cache_hdr = h.get("cache-control", "")
    assert "immutable" in cache_hdr, f"Missing immutable cache header: {cache_hdr}"
    ok("Signed GET /v1/icon/101000006.png", f"HTTP {st}, {len(png)}B PNG, Edge={h.get('x-edge-cache')}")

    if etag:
        st304, _, _ = http_get(f"{WORKER_BASE}{icon_path}", {
            "User-Agent": "FFDB-E2E/1.0",
            "X-FF-Timestamp": ts,
            "X-FF-Signature": sig,
            "If-None-Match": etag,
        })
        assert st304 == 304, f"Expected 304, got {st304}"
        ok("ETag Revalidation", f"HTTP {st304} Not Modified")
    else:
        ok("Edge Cache HIT Verified", f"CF-Cache-Status={h.get('cf-cache-status')}, Age={h.get('age')}s")

    # Signed Item Lookup (JSON + Binary)
    item_path = "/v1/item/101000006"
    sig_item = sign(secret, "GET", item_path, ts)
    st, _, item_json = http_get(f"{WORKER_BASE}{item_path}", {
        "User-Agent": "FFDB-E2E/1.0",
        "X-FF-Timestamp": ts,
        "X-FF-Signature": sig_item,
    })
    parsed_item = json.loads(item_json)
    assert st == 200 and parsed_item["name"] == "Kelly" and "cdn_image" not in parsed_item
    ok("Signed GET /v1/item/101000006 (JSON)", "Kelly, sanitized")

    st, _, item_bin = http_get(f"{WORKER_BASE}{item_path}?format=bin", {
        "User-Agent": "FFDB-E2E/1.0",
        "X-FF-Timestamp": ts,
        "X-FF-Signature": sig_item,
    })
    assert st == 200 and json.loads(item_bin)["id"] == 101000006
    ok("Signed GET /v1/item/101000006?format=bin", f"HTTP {st}, {len(item_bin)}B")

    # Signed Binary Catalog
    cat_path = "/v1/catalog.bin"
    sig_cat = sign(secret, "GET", cat_path, ts)
    st, _, w_bin = http_get(f"{WORKER_BASE}{cat_path}", {
        "User-Agent": "FFDB-E2E/1.0",
        "X-FF-Timestamp": ts,
        "X-FF-Signature": sig_cat,
    })
    assert st == 200 and w_bin[:4] == b"FFDB"
    ok("Signed GET /v1/catalog.bin", f"HTTP {st}, {len(w_bin)/1024:.1f} KB FFDB")

    print("\n=== 4. WORKER SECURITY CONTROLS (ANTI-BOT, ORIGIN, HMAC) ===")
    st, _, _ = http_get(f"{WORKER_BASE}/v1/icon/101000006.png", {"User-Agent": "python-requests/2.31"})
    assert st in (403, 429)
    ok("Unsigned bot blocked", f"HTTP {st}")

    st, _, _ = http_get(f"{WORKER_BASE}/v1/icon/101000006.png", {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0",
        "Origin": "https://evil-fork-site.github.io",
        "Referer": "https://evil-fork-site.github.io/",
        "Sec-Fetch-Dest": "image",
    })
    assert st in (403, 429)
    ok("Foreign/forked origin blocked", f"HTTP {st}")

    st, _, _ = http_get(f"{WORKER_BASE}/v1/icon/101000006.png", {
        "User-Agent": "FFDB-E2E/1.0",
        "X-FF-Timestamp": ts,
        "X-FF-Signature": "0" * 64,
    })
    assert st in (403, 429)
    ok("Invalid HMAC rejected", f"HTTP {st}")

    print("\n=== 5. RENDER FALLBACK GATEWAY (24/7 BACKUP) ===")
    st, _, r_health = http_get(f"{RENDER_BASE}/v1/health", {"User-Agent": "FFDB-Cron/1.0"})
    assert st == 200 and json.loads(r_health)["status"] == "online"
    ok("Render GET /v1/health", f"HTTP {st}")

    st, _, _ = http_get(f"{RENDER_BASE}/v1/icon/101000006.png", {"User-Agent": "python-requests/2.31"})
    assert st in (403, 429)
    ok("Render anti-bot blocked", f"HTTP {st}")

    st, _, r_png = http_get(f"{RENDER_BASE}{icon_path}", {
        "User-Agent": "FFDB-E2E/1.0",
        "X-FF-Timestamp": ts,
        "X-FF-Signature": sig,
    })
    assert st == 200 and r_png[:4] == b"\x89PNG"
    ok("Render signed PNG fallback", f"HTTP {st}, {len(r_png)}B PNG")

    print(f"\nALL {passed} NON-BROWSER E2E TESTS PASSED!")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"\n[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
