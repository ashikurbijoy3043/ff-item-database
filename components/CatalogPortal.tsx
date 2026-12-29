/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUp,
  ArrowUpDown,
  Binary,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileJson,
  Filter,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import {
  fetchAndDecodeFFDB,
  fetchAndDecryptFFSE,
  signHmacSha256,
} from "@/lib/ffdb";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const WORKER_API =
  process.env.NEXT_PUBLIC_PRIMARY_GATEWAY ||
  "https://ff-item-database-api.hackfff1283.workers.dev";
const FALLBACK_API =
  process.env.NEXT_PUBLIC_FALLBACK_GATEWAY ||
  "https://ff-edge-fallback.onrender.com";
const GITHUB_REPO = "https://github.com/ashikurbijoy3043/ff-item-database";

export interface CatalogItem {
  id: number;
  name: string;
  description: string;
  bucket: string;
  type: number;
  type_name: string;
  collection_type: number;
  rare: number;
  rare_name: string;
  has_icon: boolean;
}

export interface CategoryMeta {
  key: string;
  label: string;
  count: number;
  endpoint: string;
  bytes: number;
}

export interface CatalogMeta {
  title: string;
  patch: string;
  updated_at: string;
  total_items: number;
  total_with_icons?: number;
  total_categories: number;
  total_id_shards?: number;
  binary_format?: string;
  binary_bytes?: number;
  json_bytes?: number;
  payload_sha256?: string;
  endpoints: {
    meta: string;
    binary_catalog?: string;
    all_items: string;
    category_template: string;
    id_prefix_template?: string;
    openapi: string;
  };
  categories: CategoryMeta[];
}

const RARITY_STYLES: Record<
  number,
  { border: string; topBar: string; badge: string; dot: string; glow: string }
> = {
  0: {
    border: "border-slate-800/90 hover:border-slate-600",
    topBar: "from-slate-700/60 to-transparent",
    badge: "bg-slate-800/90 text-slate-300 border-slate-700",
    dot: "bg-slate-400",
    glow: "",
  },
  1: {
    border: "border-slate-800/90 hover:border-slate-600",
    topBar: "from-slate-700/60 to-transparent",
    badge: "bg-slate-800/90 text-slate-300 border-slate-700",
    dot: "bg-slate-400",
    glow: "",
  },
  2: {
    border: "border-emerald-500/30 hover:border-emerald-400/80",
    topBar: "from-emerald-400/70 to-transparent",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
    glow: "hover:shadow-[0_0_28px_-8px_rgba(16,185,129,0.5)]",
  },
  3: {
    border: "border-sky-500/35 hover:border-sky-400/85",
    topBar: "from-sky-400/80 to-transparent",
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/35",
    dot: "bg-sky-400",
    glow: "hover:shadow-[0_0_28px_-8px_rgba(56,189,248,0.55)]",
  },
  4: {
    border: "border-purple-500/40 hover:border-purple-400/90",
    topBar: "from-purple-400/80 to-transparent",
    badge: "bg-purple-500/15 text-purple-300 border-purple-500/40",
    dot: "bg-purple-400",
    glow: "hover:shadow-[0_0_28px_-8px_rgba(168,85,247,0.6)]",
  },
  5: {
    border: "border-amber-400/45 hover:border-amber-300",
    topBar: "from-amber-400/90 to-transparent",
    badge: "bg-amber-500/15 text-amber-300 border-amber-400/45",
    dot: "bg-amber-400",
    glow: "hover:shadow-[0_0_30px_-8px_rgba(251,191,36,0.6)]",
  },
  6: {
    border: "border-amber-400/55 hover:border-amber-300",
    topBar: "from-amber-300 to-transparent",
    badge: "bg-amber-500/20 text-amber-200 border-amber-400/55",
    dot: "bg-amber-300",
    glow: "hover:shadow-[0_0_32px_-8px_rgba(251,191,36,0.7)]",
  },
  7: {
    border: "border-rose-500/50 hover:border-rose-400",
    topBar: "from-rose-500/90 to-transparent",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/50",
    dot: "bg-rose-400",
    glow: "hover:shadow-[0_0_32px_-8px_rgba(244,63,94,0.65)]",
  },
  8: {
    border: "border-rose-500/60 hover:border-rose-400",
    topBar: "from-rose-400 to-amber-400/40",
    badge: "bg-rose-500/20 text-rose-200 border-rose-500/55",
    dot: "bg-rose-400",
    glow: "hover:shadow-[0_0_34px_-8px_rgba(244,63,94,0.75)]",
  },
  9: {
    border: "border-cyan-400/45 hover:border-cyan-300",
    topBar: "from-cyan-400/90 to-transparent",
    badge: "bg-cyan-500/15 text-cyan-200 border-cyan-400/45",
    dot: "bg-cyan-300",
    glow: "hover:shadow-[0_0_30px_-8px_rgba(34,211,238,0.6)]",
  },
};

const QUICK_CATEGORIES = [
  { key: "", label: "All" },
  { key: "bundles_and_crates", label: "Bundles" },
  { key: "dress_top_shirt", label: "Shirts / Tops" },
  { key: "dress_bottom_pants", label: "Pants" },
  { key: "dress_shoes", label: "Shoes" },
  { key: "dress_head_hair_hat", label: "Head & Hair" },
  { key: "dress_mask_facepaint", label: "Masks" },
  { key: "collection_weapon_skin", label: "Weapons" },
  { key: "collection_emote", label: "Emotes" },
  { key: "characters", label: "Characters" },
  { key: "pets_and_pet_skins", label: "Pets" },
  { key: "collection_backpack", label: "Backpacks" },
  { key: "collection_vehicle_skin", label: "Vehicles" },
  { key: "collection_skyboard", label: "Skyboards" },
  { key: "collection_parachute", label: "Parachutes" },
];

const RARITY_FILTERS = [
  { value: "", label: "All Rarities", dot: "bg-slate-400" },
  { value: "7", label: "Artifact / Evo", dot: "bg-rose-400" },
  { value: "5", label: "Mythic", dot: "bg-amber-400" },
  { value: "4", label: "Epic", dot: "bg-purple-400" },
  { value: "3", label: "Rare", dot: "bg-sky-400" },
];

const PER_PAGE = 48;
const decryptedBlobCache = new Map<number, string>();

function ItemThumb({
  item,
  className = "w-14 h-14",
}: {
  item: CatalogItem;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string>(
    () => decryptedBlobCache.get(item.id) || ""
  );
  const [failed, setFailed] = useState(!item.has_icon);

  useEffect(() => {
    if (!item.has_icon) {
      setFailed(true);
      setBlobUrl("");
      return;
    }
    const existing = decryptedBlobCache.get(item.id);
    if (existing) {
      setBlobUrl(existing);
      setFailed(false);
      return;
    }

    let cancelled = false;
    setFailed(false);
    setBlobUrl("");

    async function loadEncrypted() {
      try {
        let plainBytes: Uint8Array;
        try {
          plainBytes = await fetchAndDecryptFFSE(
            `${WORKER_API}/v2/secure/icon`,
            item.id
          );
        } catch {
          if (!FALLBACK_API) throw new Error("No fallback");
          plainBytes = await fetchAndDecryptFFSE(
            `${FALLBACK_API}/v2/secure/icon`,
            item.id
          );
        }
        const ab = plainBytes.buffer.slice(
          plainBytes.byteOffset,
          plainBytes.byteOffset + plainBytes.byteLength
        ) as ArrayBuffer;
        const url = URL.createObjectURL(new Blob([ab], { type: "image/png" }));
        decryptedBlobCache.set(item.id, url);
        if (!cancelled) setBlobUrl(url);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    loadEncrypted();

    return () => {
      cancelled = true;
    };
  }, [item.id, item.has_icon]);

  return (
    <div
      className={`${className} rounded-xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800/90 flex items-center justify-center overflow-hidden shrink-0 shadow-inner`}
    >
      {item.has_icon && !failed && blobUrl ? (
        <img
          src={blobUrl}
          alt={item.name}
          className="w-full h-full object-contain p-1.5"
        />
      ) : (
        <ImageIcon className="w-5 h-5 text-slate-600" />
      )}
    </div>
  );
}

export default function CatalogPortal() {
  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [binaryStats, setBinaryStats] = useState<{
    kb: number;
    verified: boolean;
    decodeMs: number;
    shaShort: string;
  } | null>(null);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [rarity, setRarity] = useState("");
  const [iconsOnly, setIconsOnly] = useState(false);
  const [sortMode, setSortMode] = useState<
    "featured" | "rarity_desc" | "id_asc" | "id_desc"
  >("featured");
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);

  // API & Security Playground state
  const [origin, setOrigin] = useState(
    "https://ashikurbijoy3043.github.io/ff-item-database"
  );
  const [codeLang, setCodeLang] = useState<"curl" | "binary" | "fetch" | "python">(
    "curl"
  );
  const [lookupId, setLookupId] = useState("101000006");
  const [lookupItem, setLookupItem] = useState<CatalogItem | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [hmacSecret, setHmacSecret] = useState("your_hmac_secret_here");
  const [hmacSample, setHmacSample] = useState<{
    ts: number;
    sig: string;
    path: string;
  } | null>(null);

  useEffect(() => {
    const currentOrigin = `${window.location.origin}${BASE}`;
    setOrigin(currentOrigin);

    let cancelled = false;
    async function loadData() {
      try {
        const metaRes = await fetch(`${BASE}/api/v1/meta.json`);
        const metaJson: CatalogMeta = await metaRes.json();
        if (!cancelled) setMeta(metaJson);

        let loadedItems: CatalogItem[] = [];
        try {
          const decoded = await fetchAndDecodeFFDB<CatalogItem[]>(
            `${BASE}/api/v1/catalog.bin`
          );
          loadedItems = decoded.data;
          if (!cancelled) {
            setBinaryStats({
              kb: Math.round(decoded.compressedBytes / 1024),
              verified: decoded.verified,
              decodeMs: decoded.decodeMs,
              shaShort: decoded.sha256.slice(0, 12),
            });
          }
        } catch {
          const fallbackRes = await fetch(`${BASE}/api/v1/items.json`);
          loadedItems = await fallbackRes.json();
        }

        if (!cancelled) {
          setItems(loadedItems);

          const urlId = new URLSearchParams(window.location.search).get("id");
          if (urlId) {
            const match = loadedItems.find((x) => String(x.id) === urlId.trim());
            if (match) {
              setSelectedItem(match);
              setLookupId(String(match.id));
              setLookupItem(match);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load catalog data:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((it) => {
      if (category && it.bucket !== category) return false;
      if (rarity) {
        const r = Number(rarity);
        if (r === 5) {
          if (it.rare !== 5 && it.rare !== 6) return false;
        } else if (r === 7) {
          if (it.rare !== 7 && it.rare !== 8) return false;
        } else if (it.rare !== r) {
          return false;
        }
      }
      if (iconsOnly && !it.has_icon) return false;
      if (!q) return true;
      return (
        String(it.id).includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q)
      );
    });

    if (sortMode === "featured") {
      return [...list].sort((a, b) => {
        const aScore = (a.has_icon ? 100 : 0) + a.rare * 10;
        const bScore = (b.has_icon ? 100 : 0) + b.rare * 10;
        if (bScore !== aScore) return bScore - aScore;
        return b.id - a.id;
      });
    }
    if (sortMode === "rarity_desc") {
      return [...list].sort((a, b) => b.rare - a.rare || b.id - a.id);
    }
    if (sortMode === "id_desc") {
      return [...list].sort((a, b) => b.id - a.id);
    }
    return [...list].sort((a, b) => a.id - b.id);
  }, [items, query, category, rarity, iconsOnly, sortMode]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE),
    [filtered, safePage]
  );

  useEffect(() => {
    setPageInput(String(safePage));
  }, [safePage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedItem(null);
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        document.getElementById("catalog-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const onScroll = () => setShowScrollTop(window.scrollY > 500);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const activeEndpoint = category
    ? `/api/v1/categories/${category}.json`
    : "/api/v1/catalog.bin";

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1600);
  };

  const resolveItemById = async (targetId: string) => {
    const clean = targetId.trim();
    if (!/^\d{4,12}$/.test(clean)) {
      setLookupError("Enter a valid numeric Item ID (e.g., 101000006 or 907105552)");
      setLookupItem(null);
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      // Zero-JSON-leak: resolve directly from in-memory FFDB binary dataset
      let sourceList = items;
      if (sourceList.length === 0) {
        const decoded = await fetchAndDecodeFFDB<CatalogItem[]>(
          `${BASE}/api/v1/catalog.bin`
        );
        sourceList = decoded.data;
      }
      const found = sourceList.find((x) => String(x.id) === clean);
      if (!found) {
        setLookupError(`Item ID ${clean} not found in patch ${meta?.patch || "OB56"}`);
        setLookupItem(null);
      } else {
        setLookupItem(found);
        const ts = Math.floor(Date.now() / 1000);
        const path = `/v1/icon/${clean}.png`;
        const sig = await signHmacSha256(hmacSecret || "secret", "GET", path, ts);
        setHmacSample({ ts, sig, path });
      }
    } catch (e) {
      setLookupError(String(e));
      setLookupItem(null);
    } finally {
      setLookupLoading(false);
    }
  };

  const snippet = useMemo(() => {
    const binUrl = `${origin}/api/v1/catalog.bin`;
    const shardUrl = `${origin}/api/v1/by-prefix/${lookupId.slice(0, 4) || "1010"}.json`;
    const ts = hmacSample?.ts || Math.floor(Date.now() / 1000);
    const sig = hmacSample?.sig || "<hmac_sha256_hex>";
    if (codeLang === "curl") {
      return `# Signed Cloudflare Edge Gateway Request (HMAC-SHA256 + Rate-Limit + Edge-Cached PNG)\ncurl -i "${WORKER_API}/v1/icon/${lookupId}.png" \\\n  -H "X-FF-Timestamp: ${ts}" \\\n  -H "X-FF-Signature: ${sig}" \\\n  --output ${lookupId}.png`;
    }
    if (codeLang === "binary") {
      return `// Fetch 422 KB FFDB v1 Binary Stream (29x smaller than raw JSON)\nconst buf = await (await fetch("${binUrl}")).arrayBuffer();\nconst bytes = new Uint8Array(buf);\nconst payload = bytes.slice(42); // skip 42B FFDB + SHA-256 header\nconst ds = new DecompressionStream("gzip");\nconst json = await new Response(new Blob([payload]).stream().pipeThrough(ds)).json();\nconsole.log("Loaded items:", json.length);`;
    }
    if (codeLang === "fetch") {
      return `// O(1) Sanitized Item-ID Lookup (~10 KB shard, zero upstream CDN exposed)\nconst shard = await (await fetch("${shardUrl}")).json();\nconst item = shard["${lookupId}"];\nconsole.log(item.name, "${WORKER_API}/v1/icon/" + item.id + ".png");`;
    }
    return `import hashlib, hmac, time, requests\n\nSECRET = "${hmacSecret}"\nPATH = "/v1/icon/${lookupId}.png"\nTS = str(int(time.time()))\nSIG = hmac.new(SECRET.encode(), f"GET:{PATH}:{TS}".encode(), hashlib.sha256).hexdigest()\n\nr = requests.get(f"${WORKER_API}{PATH}", headers={"X-FF-Timestamp": TS, "X-FF-Signature": SIG})\nopen("${lookupId}.png", "wb").write(r.content)\nprint("Saved PNG:", r.status_code, len(r.content), "bytes", r.headers.get("X-Edge-Cache"))`;
  }, [origin, codeLang, lookupId, hmacSample, hmacSecret]);

  return (
    <div className="min-h-screen flex flex-col bg-[#060912] text-slate-100">
      {/* Top Glassy Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060912]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-cyan-400 p-[1px] shadow-lg shadow-amber-500/15">
              <div className="w-full h-full rounded-[11px] bg-[#0b1120] flex items-center justify-center">
                <Database className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
              </div>
            </div>
            <div className="leading-tight">
              <div className="font-bold text-sm sm:text-base tracking-tight text-white">
                OFFLINE FREE FIRE{" "}
                <span className="text-amber-400">ITEM DATABASE</span>
              </div>
              <div className="text-[11px] text-cyan-400/90 font-mono tracking-wider">
                CLOUDFLARE EDGE PROXY • ZERO CDN LEAK
              </div>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#catalog" className="hover:text-amber-400 transition-colors">
              Catalog
            </a>
            <a href="#id-resolver" className="hover:text-amber-400 transition-colors">
              ID → PNG API
            </a>
            <a href="#api-docs" className="hover:text-amber-400 transition-colors">
              Security &amp; Edge
            </a>
            <a
              href={GITHUB_REPO}
              target="_blank"
              rel="noreferrer"
              className="hover:text-amber-400 transition-colors inline-flex items-center gap-1"
            >
              GitHub <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {binaryStats && (
              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-mono text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {binaryStats.verified ? "SHA-256 OK" : "FFDB"} • {binaryStats.kb} KB
                </span>
              </div>
            )}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-xs font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-200">
                {meta ? `${meta.total_items.toLocaleString()} Items` : "Loading..."}
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-amber-400 font-semibold">
                v{meta?.patch || "OB56"}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70 bg-holo-grid">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 right-0 w-[28rem] h-[28rem] bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-cyan-500/5 via-transparent to-[#060912] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 relative z-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-300 text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Patch {meta?.patch || "OB56"} • FFDB Binary ({binaryStats?.kb || 423} KB)
                • Edge-Cached PNG Proxy
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-white">
              <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
                OFFLINE FREE FIRE
              </span>{" "}
              ITEM DATABASE &amp; DEVELOPER API
            </h1>

            <p className="text-slate-300 text-base sm:text-lg max-w-xl leading-relaxed">
              Browse{" "}
              <span className="text-white font-semibold">
                {meta ? meta.total_items.toLocaleString() : "35,321"}+
              </span>{" "}
              items powered by a 29x compressed{" "}
              <span className="text-cyan-300 font-mono text-sm">FFDB</span>{" "}
              binary stream and a private{" "}
              <span className="text-amber-300 font-semibold">
                Cloudflare Edge Gateway
              </span>{" "}
              — zero upstream CDN URLs exposed in the frontend, with HMAC-SHA256,
              anti-bot protection &amp; edge PNG caching.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <a
                href="#catalog"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/25 transition-all"
              >
                Explore Catalog <ChevronRight className="w-4 h-4" />
              </a>
              <a
                href="#id-resolver"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-sm backdrop-blur transition-all"
              >
                <Zap className="w-4 h-4 text-cyan-400" />
                ID → PNG Tester
              </a>
              <a
                href="#api-docs"
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-900/60 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold text-sm transition-all"
              >
                <Code2 className="w-4 h-4 text-amber-400" />
                Security Docs
              </a>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 max-w-md">
              <div className="rounded-xl bg-slate-900/60 border border-slate-800/90 px-3 py-2.5">
                <div className="text-[11px] text-slate-400 font-mono">BINARY SIZE</div>
                <div className="text-sm sm:text-base font-bold text-cyan-300 font-mono">
                  {binaryStats?.kb || 423} KB
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/60 border border-slate-800/90 px-3 py-2.5">
                <div className="text-[11px] text-slate-400 font-mono">CDN EXPOSURE</div>
                <div className="text-sm sm:text-base font-bold text-emerald-300 font-mono">
                  0% (Hidden)
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/60 border border-slate-800/90 px-3 py-2.5">
                <div className="text-[11px] text-slate-400 font-mono">DECODE TIME</div>
                <div className="text-sm sm:text-base font-bold text-amber-300 font-mono">
                  {binaryStats ? `${binaryStats.decodeMs}ms` : "~60ms"}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="relative rounded-2xl overflow-hidden border border-slate-800/90 bg-slate-950/70 shadow-2xl shadow-cyan-500/10">
              <img
                src={`${BASE}/images/hero-banner.jpg`}
                alt="Offline Free Fire Item Database Hero Visual"
                className="w-full h-64 sm:h-80 object-cover object-right opacity-95"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#060912] via-[#060912]/25 to-transparent pointer-events-none" />
              <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:w-84 rounded-xl bg-slate-950/90 backdrop-blur-md border border-cyan-500/35 p-3 font-mono text-[11px] text-slate-300 shadow-2xl">
                <div className="flex items-center justify-between text-cyan-400 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Binary className="w-3.5 h-3.5" /> EDGE GATEWAY LIVE
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                    HMAC + CACHE
                  </span>
                </div>
                <pre className="overflow-hidden text-slate-300 leading-relaxed">
{`Icons  : /v1/icon/{id}.png (7d Edge Cache)
Stream : FFDB v1 (${binaryStats?.kb || 423} KB • SHA-256)
Guard  : Origin-Lock + Anti-Bot + 240 RPM
Origin : Private Cloudflare Secrets`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Search, Filter & Live Endpoint Bar */}
      <section
        id="catalog"
        className="sticky top-16 z-30 border-b border-slate-800/80 bg-[#0a0f1d]/95 backdrop-blur-xl"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 space-y-2.5 sm:space-y-3">
          <div className="flex items-center gap-2 lg:justify-between">
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="catalog-search"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, Name... (press /)"
                className="w-full pl-9 pr-8 py-2 sm:py-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 focus:border-amber-400/80 focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
              {query && (
                <button
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Mobile Filter Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`lg:hidden px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                mobileFiltersOpen || category || rarity || iconsOnly
                  ? "bg-amber-400/15 border-amber-400/60 text-amber-300"
                  : "bg-slate-900/90 border-slate-700/80 text-slate-200"
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filters</span>
              {(category || rarity || iconsOnly) && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              )}
            </button>

            {/* Desktop Controls */}
            <div className="hidden lg:flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="bg-transparent text-xs sm:text-sm text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-slate-900">
                    All Categories ({meta?.total_items.toLocaleString() || "35,321"})
                  </option>
                  {meta?.categories.map((c) => (
                    <option key={c.key} value={c.key} className="bg-slate-900">
                      {c.label} ({c.count.toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700/80 rounded-xl px-3 py-2">
                <ArrowUpDown className="w-3.5 h-3.5 text-amber-400" />
                <select
                  value={sortMode}
                  onChange={(e) => {
                    setSortMode(
                      e.target.value as
                        | "featured"
                        | "rarity_desc"
                        | "id_asc"
                        | "id_desc"
                    );
                    setPage(1);
                  }}
                  className="bg-transparent text-xs sm:text-sm text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="featured" className="bg-slate-900">
                    Featured (Icons &amp; Rarity)
                  </option>
                  <option value="rarity_desc" className="bg-slate-900">
                    Rarity: High → Low
                  </option>
                  <option value="id_desc" className="bg-slate-900">
                    Newest ID First
                  </option>
                  <option value="id_asc" className="bg-slate-900">
                    Classic ID Order
                  </option>
                </select>
              </div>

              <button
                onClick={() => {
                  setIconsOnly((v) => !v);
                  setPage(1);
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors inline-flex items-center gap-1.5 ${
                  iconsOnly
                    ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-200"
                    : "bg-slate-900/90 border-slate-700/80 text-slate-300 hover:border-slate-600"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                With Icons
              </button>

              <button
                onClick={() => copyText(`${origin}${activeEndpoint}`, "ep-bar")}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700/80 hover:border-cyan-400/60 text-xs font-mono text-cyan-300 inline-flex items-center gap-2 transition-colors"
                title="Copy Active API Endpoint URL"
              >
                <span className="text-emerald-400 font-bold">GET</span>
                <span className="truncate max-w-[180px]">
                  {activeEndpoint}
                </span>
                {copiedId === "ep-bar" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Collapsible Filter Panel */}
          {mobileFiltersOpen && (
            <div className="lg:hidden grid grid-cols-1 gap-2 pt-1 pb-1 border-t border-slate-800/80">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="bg-slate-900 border border-slate-700/80 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="" className="bg-slate-900">
                    All Categories
                  </option>
                  {meta?.categories.map((c) => (
                    <option key={c.key} value={c.key} className="bg-slate-900">
                      {c.label} ({c.count.toLocaleString()})
                    </option>
                  ))}
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => {
                    setSortMode(
                      e.target.value as
                        | "featured"
                        | "rarity_desc"
                        | "id_asc"
                        | "id_desc"
                    );
                    setPage(1);
                  }}
                  className="bg-slate-900 border border-slate-700/80 rounded-xl px-2.5 py-2 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="featured" className="bg-slate-900">
                    Featured
                  </option>
                  <option value="rarity_desc" className="bg-slate-900">
                    Rarity: High → Low
                  </option>
                  <option value="id_desc" className="bg-slate-900">
                    Newest ID
                  </option>
                  <option value="id_asc" className="bg-slate-900">
                    Classic ID
                  </option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setIconsOnly((v) => !v);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                    iconsOnly
                      ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-200"
                      : "bg-slate-900 border-slate-700/80 text-slate-300"
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  With Icons
                </button>
                <button
                  onClick={() => copyText(`${origin}${activeEndpoint}`, "ep-bar")}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700/80 text-[11px] font-mono text-cyan-300 inline-flex items-center justify-between gap-1.5"
                >
                  <span className="truncate">GET {activeEndpoint}</span>
                  {copiedId === "ep-bar" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>
              </div>

              {/* Mobile Rarity Pills inside drawer */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {RARITY_FILTERS.map((rf) => {
                  const active = rarity === rf.value;
                  return (
                    <button
                      key={rf.value || "all-r-m"}
                      onClick={() => {
                        setRarity(rf.value);
                        setPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 border ${
                        active
                          ? "bg-slate-800 text-white border-cyan-400/60"
                          : "bg-slate-900/60 text-slate-400 border-slate-800"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${rf.dot}`} />
                      {rf.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Clean single-row horizontal category pills (no scrollbar) + Desktop Rarity pills */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_CATEGORIES.map((c) => {
                const active = category === c.key;
                return (
                  <button
                    key={c.key || "all"}
                    onClick={() => {
                      setCategory(c.key);
                      setPage(1);
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all border ${
                      active
                        ? "bg-amber-400 text-slate-950 border-amber-300 font-bold shadow-sm shadow-amber-400/30"
                        : "bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-600"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:flex items-center gap-1.5 shrink-0">
              {RARITY_FILTERS.map((rf) => {
                const active = rarity === rf.value;
                return (
                  <button
                    key={rf.value || "all-r"}
                    onClick={() => {
                      setRarity(rf.value);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 border transition-all ${
                      active
                        ? "bg-slate-800 text-white border-cyan-400/60"
                        : "bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200"
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${rf.dot}`} />
                    {rf.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5 text-xs sm:text-sm text-slate-400">
          <div>
            Showing{" "}
            <span className="text-white font-semibold">{pageItems.length}</span>{" "}
            of{" "}
            <span className="text-amber-400 font-semibold">
              {filtered.length.toLocaleString()}
            </span>{" "}
            matching items
          </div>
          <div className="font-mono text-xs">
            Page {safePage} / {totalPages}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="h-36 rounded-2xl bg-slate-900/60 border border-slate-800 animate-pulse p-4"
              />
            ))}
          </div>
        ) : pageItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-12 text-center">
            <p className="text-slate-300 font-medium">
              No items matched your current filters.
            </p>
            <button
              onClick={() => {
                setQuery("");
                setCategory("");
                setRarity("");
                setIconsOnly(false);
                setPage(1);
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-semibold text-xs"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {pageItems.map((item) => {
              const rs = RARITY_STYLES[item.rare] || RARITY_STYLES[0];
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className={`relative overflow-hidden group cursor-pointer rounded-2xl bg-[#0c1322]/90 backdrop-blur-md border p-4 flex flex-col gap-3 transition-all duration-200 hover:-translate-y-0.5 ${rs.border} ${rs.glow}`}
                >
                  <div
                    className={`absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r ${rs.topBar}`}
                  />
                  <div className="flex items-start gap-3">
                    <ItemThumb item={item} />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-sm text-slate-100 group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
                        {item.name}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyText(String(item.id), `id-${item.id}`);
                        }}
                        className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-sky-400 hover:text-sky-300"
                        title="Copy Item ID"
                      >
                        <span>{item.id}</span>
                        {copiedId === `id-${item.id}` ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mt-auto">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${rs.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${rs.dot}`} />
                      {item.rare_name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] bg-slate-800/80 text-slate-300 border border-slate-700/70 truncate max-w-[130px]">
                      {item.bucket
                        .replace("collection_", "")
                        .replace("dress_", "")}
                    </span>
                    {item.has_icon && (
                      <span className="ml-auto px-1.5 py-0.5 rounded text-[10px] font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        EDGE PNG
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-10">
            <button
              disabled={safePage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                document
                  .getElementById("catalog")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-medium text-slate-200 disabled:opacity-40 hover:border-amber-400/60 inline-flex items-center gap-1.5"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const n = Number(pageInput);
                if (Number.isFinite(n) && n >= 1) {
                  setPage(Math.min(totalPages, Math.max(1, Math.floor(n))));
                  document
                    .getElementById("catalog")
                    ?.scrollIntoView({ behavior: "smooth" });
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 font-mono text-xs text-slate-300"
            >
              <span>Page</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                className="w-14 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-center text-white focus:border-amber-400 focus:outline-none"
                aria-label="Jump to page"
              />
              <span className="text-slate-500">/ {totalPages}</span>
            </form>
            <button
              disabled={safePage >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                document
                  .getElementById("catalog")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-medium text-slate-200 disabled:opacity-40 hover:border-amber-400/60 inline-flex items-center gap-1.5"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>

      {/* Instant Item-ID -> Edge PNG & HMAC Security Tester */}
      <section
        id="id-resolver"
        className="border-t border-slate-800/80 bg-[#080d19] py-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono text-amber-400 mb-2">
              <KeyRound className="w-4 h-4" /> LIVE CLOUDFLARE EDGE PNG +
              HMAC-SHA256 SIGNER
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Direct Item-ID &amp; Edge PNG Resolver
            </h2>
            <p className="text-slate-400 text-sm mt-1 max-w-2xl">
              Icons are resolved privately on Cloudflare Edge and cached for 7
              days — upstream CDN hosts are never exposed to browsers. External
              API/CLI requests require HMAC-SHA256 signatures.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl bg-slate-900/75 border border-slate-800 p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-slate-400">
                  ITEM ID (e.g. 101000006, 907105552, 909000002)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={lookupId}
                    onChange={(e) => setLookupId(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm font-mono text-white focus:border-amber-400 focus:outline-none"
                    placeholder="Enter Item ID..."
                  />
                  <button
                    onClick={() => resolveItemById(lookupId)}
                    disabled={lookupLoading}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {lookupLoading ? "Loading..." : "Resolve"}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-500">Quick Try:</span>
                  {[
                    ["101000006", "Kelly"],
                    ["1300000126", "Pug"],
                    ["720029029", "Swordmaster"],
                    ["907105552", "Melon Blast"],
                  ].map(([sid, sname]) => (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => {
                        setLookupId(sid);
                        resolveItemById(sid);
                      }}
                      className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 hover:border-amber-400/50 text-[11px] font-mono text-slate-300 hover:text-amber-300 transition-colors"
                    >
                      {sname}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono text-slate-400 inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-cyan-400" /> DEMO HMAC SECRET
                  (replace with your private HMAC_SECRET for CLI)
                </label>
                <input
                  type="text"
                  value={hmacSecret}
                  onChange={(e) => setHmacSecret(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-300 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {lookupError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                  {lookupError}
                </div>
              )}

              {lookupItem && (
                <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center gap-3.5">
                    <ItemThumb item={lookupItem} className="w-16 h-16" />
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {lookupItem.name}
                      </div>
                      <div className="text-xs font-mono text-sky-400">
                        ID: {lookupItem.id} • {lookupItem.rare_name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {lookupItem.bucket}
                      </div>
                    </div>
                  </div>

                  {hmacSample && (
                    <div className="pt-2 border-t border-slate-800 space-y-1 font-mono text-[11px]">
                      <div className="text-emerald-400">
                        X-FF-Timestamp: {hmacSample.ts}
                      </div>
                      <div className="text-cyan-300 break-all">
                        X-FF-Signature: {hmacSample.sig}
                      </div>
                      <div className="text-slate-400 break-all">
                        Live Edge PNG: {WORKER_API}
                        {hmacSample.path}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-slate-900/70">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      ["curl", "HMAC + PNG (cURL)"],
                      ["python", "HMAC + PNG (Python)"],
                      ["binary", "FFDB Binary (JS)"],
                      ["fetch", "ID Shard (JS)"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setCodeLang(key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-mono whitespace-nowrap transition-colors ${
                        codeLang === key
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => copyText(snippet, "code-snippet")}
                  className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 shrink-0 ml-2"
                >
                  {copiedId === "code-snippet" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed flex-1">
                {snippet}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* Security Architecture Section */}
      <section
        id="api-docs"
        className="border-t border-slate-800/80 bg-[#060912] py-14"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono text-cyan-400 mb-2">
                <Terminal className="w-4 h-4" /> PRIVATE BACKEND &amp; EDGE
                SECURITY
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Zero-Leak Architecture &amp; Protection
              </h2>
            </div>
            <a
              href={`${BASE}/api/v1/openapi.json`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-400/60 text-xs font-mono text-cyan-300"
            >
              <FileJson className="w-4 h-4" /> OpenAPI 3.0 Spec
            </a>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                step: "01",
                title: "Static Binary Catalog (GitHub Pages)",
                desc: "All 35,321+ items are packed into a 422 KB FFDB v1 binary stream with SHA-256 verification. Zero backend load for browsing & searching.",
              },
              {
                step: "02",
                title: "Private Edge PNG Proxy (Cloudflare)",
                desc: "Images are requested by Item ID (/v1/icon/{id}.png). Upstream CDN hosts & icon filenames stay locked in private Cloudflare Secrets.",
              },
              {
                step: "03",
                title: "HMAC-SHA256 & Anti-Abuse Shield",
                desc: "Official web traffic is verified via Origin + Sec-Fetch-Dest. External scripts/bots must sign with HMAC-SHA256 or get 403 / 10m penalty.",
              },
            ].map((g) => (
              <div
                key={g.step}
                className="rounded-2xl bg-gradient-to-br from-slate-900/90 to-slate-950/90 border border-slate-800 p-4 space-y-1.5"
              >
                <div className="text-xs font-mono text-amber-400">
                  STEP {g.step}
                </div>
                <div className="text-sm font-bold text-white">{g.title}</div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {g.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                title: "Zero CDN Exposure",
                ep: "Cloudflare Worker Secrets",
                desc: "Upstream CDN domains and internal icon filenames never appear in frontend code or GitHub.",
              },
              {
                title: "7-Day Edge PNG Cache",
                ep: "GET /v1/icon/{id}.png",
                desc: "No PNGs stored in GitHub. Cloudflare caches icons globally at the edge on first request.",
              },
              {
                title: "Bot & Hotlink Shield",
                ep: "Origin-Lock + UA Filter",
                desc: "Blocks unauthorized domains, scrapers, and bots (HTTP 403/401) unless HMAC-SHA256 signed.",
              },
              {
                title: "Per-IP Rate Limiting",
                ep: "240 RPM Icons / 60 RPM API",
                desc: "Sliding-window IP quotas with Retry-After, HSTS, nosniff, and ±60s replay protection.",
              },
            ].map((card) => (
              <div
                key={card.title}
                className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 space-y-2"
              >
                <div className="text-sm font-bold text-white">{card.title}</div>
                <div className="font-mono text-[11px] text-cyan-300 break-all">
                  {card.ep}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#05070e] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400" />
            <span>
              Offline Free Fire Item Database • Patch {meta?.patch || "OB56"}
            </span>
          </div>
          <div>
            Update future patches:{" "}
            <code className="text-slate-300 font-mono">
              sync_catalog.py --version OB57 &amp;&amp; wrangler deploy
            </code>
          </div>
        </div>
      </footer>

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
          className="fixed bottom-5 right-5 z-40 w-10 h-10 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg shadow-amber-500/25 flex items-center justify-center transition-all"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      {/* Item Detail & JSON Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#0c1322] border border-slate-700 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-800">
              <div className="flex items-center gap-4">
                <ItemThumb item={selectedItem} className="w-16 h-16" />
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {selectedItem.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <button
                      onClick={() =>
                        copyText(String(selectedItem.id), "modal-id")
                      }
                      className="font-mono text-xs text-sky-400 inline-flex items-center gap-1"
                    >
                      ID: {selectedItem.id}
                      {copiedId === "modal-id" ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    <span className="text-slate-600">•</span>
                    <span className="text-xs text-amber-300">
                      {selectedItem.rare_name}
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="text-xs text-slate-400">
                      {selectedItem.bucket}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedItem(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto scrollbar-thin">
              {selectedItem.description && (
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-400 mb-1">
                    Description
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {selectedItem.description}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    copyText(
                      `${origin}/?id=${selectedItem.id}`,
                      "modal-deeplink"
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 inline-flex items-center gap-1.5"
                >
                  {copiedId === "modal-deeplink" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  Copy Share Link
                </button>
                <button
                  onClick={() =>
                    copyText(
                      `${WORKER_API}/v1/icon/${selectedItem.id}.png`,
                      "modal-edge-png"
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-xs text-cyan-300 inline-flex items-center gap-1.5"
                >
                  {copiedId === "modal-edge-png" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Edge PNG Endpoint
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs uppercase tracking-wider text-slate-400">
                    Sanitized Item JSON (Zero CDN Exposed)
                  </span>
                  <button
                    onClick={() =>
                      copyText(
                        JSON.stringify(selectedItem, null, 2),
                        "modal-json"
                      )
                    }
                    className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
                  >
                    {copiedId === "modal-json" ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy JSON
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto">
                  {JSON.stringify(selectedItem, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
