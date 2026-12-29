#!/usr/bin/env python3
"""
Sync extracted Free Fire catalog JSON into:
  PUBLIC (GitHub Pages — zero upstream CDN URLs or raw icon filenames exposed):
    - public/api/v1/catalog.bin (FFDB v1 binary + SHA-256 + gzip)
    - public/api/v1/items.json
    - public/api/v1/categories/{bucket}.json
    - public/api/v1/by-prefix/{prefix4}.json
    - public/api/v1/meta.json & openapi.json

  PRIVATE (Cloudflare Worker only — gitignored, never pushed to GitHub):
    - worker/private_icon_map.json (compact {id: icon_name} map for backend CDN proxy + edge cache)

Usage:
    python scripts/sync_catalog.py --version OB56 --source ../all_items_ob56.json
"""

import argparse
import gzip
import hashlib
import json
import os
import shutil
import struct
import time
from collections import defaultdict

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
PUBLIC_DIR = os.path.join(ROOT_DIR, "public")
API_DIR = os.path.join(PUBLIC_DIR, "api", "v1")
CAT_DIR = os.path.join(API_DIR, "categories")
PREFIX_DIR = os.path.join(API_DIR, "by-prefix")
LEGACY_ICONS_DIR = os.path.join(PUBLIC_DIR, "icons_png")
WORKER_DIR = os.path.join(ROOT_DIR, "worker")

NICE_LABELS = {
    "bundles_and_crates": "Bundles & Crates",
    "tokens_and_currencies": "Tokens & Currencies",
    "collection_weapon_skin": "Weapon Skins",
    "dress_head_hair_hat": "Head, Hair & Hats",
    "dress_top_shirt": "Tops & Shirts",
    "dress_bottom_pants": "Bottoms & Pants",
    "dress_shoes": "Shoes",
    "collection_avatar_headpic": "Avatars",
    "collection_banner": "Banners",
    "collection_super_emote": "Super Emotes",
    "collection_emote": "Emotes",
    "collection_backpack": "Backpacks",
    "dress_mask_facepaint": "Masks & Facepaint",
    "collection_lootbox": "Loot Boxes",
    "collection_skyboard": "Skyboards",
    "pets_and_pet_skins": "Pets & Pet Skins",
    "collection_vehicle_skin": "Vehicle Skins",
    "collection_parachute": "Parachutes",
    "collection_transformer_evo": "Evo & Transformers",
    "collection_motion_medkit": "Medkit Motions",
    "other_ep_badge_frame": "EP Badge Frames",
    "characters": "Characters",
    "collection_group_anim": "Group Animations",
    "spark_pet_items": "Spark Pet Items",
    "collection_pin": "Pins",
    "vfx_and_skill_effects": "Skill VFX",
    "collection_flight_arrival": "Flight Arrivals",
    "other_loadout": "Loadout",
    "collection_finish_move": "Finish Moves",
    "collection_title": "Titles",
    "other_roomcard": "Room Cards",
    "hyperbooks": "Hyperbooks",
}


def format_label(bucket: str) -> str:
    if bucket in NICE_LABELS:
        return NICE_LABELS[bucket]
    return bucket.replace("_", " ").title()


def pack_ffdb_binary(json_bytes: bytes) -> tuple[bytes, str]:
    sha256_digest = hashlib.sha256(json_bytes).digest()
    compressed = gzip.compress(json_bytes, compresslevel=9, mtime=0)
    header = struct.pack("<4sBBI32s", b"FFDB", 1, 1, len(compressed), sha256_digest)
    return header + compressed, sha256_digest.hex()


def main():
    parser = argparse.ArgumentParser(description="Build public sanitized catalog & private Worker icon map")
    parser.add_argument("--version", default="OB56", help="Game patch version label (e.g. OB56, OB57)")
    parser.add_argument(
        "--source",
        default=os.path.join(ROOT_DIR, "..", "all_items_ob56.json"),
        help="Path to extracted all_items_*.json",
    )
    args = parser.parse_args()

    src_path = os.path.abspath(args.source)
    with open(src_path, "r", encoding="utf-8") as f:
        raw_items = json.load(f)

    os.makedirs(CAT_DIR, exist_ok=True)
    os.makedirs(PREFIX_DIR, exist_ok=True)
    os.makedirs(WORKER_DIR, exist_ok=True)

    # Remove legacy public/icons_png so frontend stores zero PNGs
    if os.path.isdir(LEGACY_ICONS_DIR):
        shutil.rmtree(LEGACY_ICONS_DIR)

    public_items = []
    private_icon_map = {}
    by_bucket = defaultdict(list)
    by_prefix = defaultdict(dict)
    with_icons = 0

    for it in raw_items:
        iid = int(it["id"])
        icon = (it.get("icon") or "").strip()
        has_icon = bool(icon)
        if has_icon:
            with_icons += 1
            private_icon_map[str(iid)] = icon

        # Sanitized public record — NO upstream CDN URLs and NO raw internal icon filenames
        rec = {
            "id": iid,
            "name": it.get("name") or f"Item #{iid}",
            "description": it.get("description") or "",
            "bucket": it.get("bucket") or "other",
            "type": int(it.get("type", 0)),
            "type_name": it.get("type_name") or "",
            "collection_type": int(it.get("collection_type", 0)),
            "rare": int(it.get("rare", 0)),
            "rare_name": it.get("rare_name") or "Common",
            "has_icon": has_icon,
        }
        public_items.append(rec)
        by_bucket[rec["bucket"]].append(rec)
        prefix4 = str(iid)[:4]
        by_prefix[prefix4][str(iid)] = rec

    # 1. Write private Worker icon map (gitignored, bundled only when deploying Worker)
    priv_path = os.path.join(WORKER_DIR, "private_icon_map.json")
    with open(priv_path, "w", encoding="utf-8") as f:
        json.dump(private_icon_map, f, ensure_ascii=False, separators=(",", ":"))

    # 2. Write sanitized public items.json & FFDB binary container (catalog.bin)
    items_json_bytes = json.dumps(public_items, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(os.path.join(API_DIR, "items.json"), "wb") as f:
        f.write(items_json_bytes)

    bin_blob, sha256_hex = pack_ffdb_binary(items_json_bytes)
    with open(os.path.join(API_DIR, "catalog.bin"), "wb") as f:
        f.write(bin_blob)

    # 3. Write per-category JSON shards
    categories_meta = []
    for bucket, rows in sorted(by_bucket.items(), key=lambda kv: -len(kv[1])):
        cat_file = os.path.join(CAT_DIR, f"{bucket}.json")
        with open(cat_file, "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
        categories_meta.append(
            {
                "key": bucket,
                "label": format_label(bucket),
                "count": len(rows),
                "endpoint": f"/api/v1/categories/{bucket}.json",
                "bytes": os.path.getsize(cat_file),
            }
        )

    # 4. Write O(1) Item-ID prefix lookup shards
    for prefix4, mapping in by_prefix.items():
        with open(os.path.join(PREFIX_DIR, f"{prefix4}.json"), "w", encoding="utf-8") as f:
            json.dump(mapping, f, ensure_ascii=False, separators=(",", ":"))

    # 5. Write sanitized meta.json (zero upstream CDN URLs!)
    meta = {
        "title": "Offline Free Fire Item Database & Developer API",
        "patch": args.version.upper(),
        "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total_items": len(public_items),
        "total_with_icons": with_icons,
        "total_categories": len(categories_meta),
        "total_id_shards": len(by_prefix),
        "binary_format": "FFDB-v1 (42B header + SHA-256 + gzip payload)",
        "binary_bytes": len(bin_blob),
        "json_bytes": len(items_json_bytes),
        "payload_sha256": sha256_hex,
        "endpoints": {
            "meta": "/api/v1/meta.json",
            "binary_catalog": "/api/v1/catalog.bin",
            "all_items": "/api/v1/items.json",
            "category_template": "/api/v1/categories/{bucket}.json",
            "id_prefix_template": "/api/v1/by-prefix/{first4digits}.json",
            "openapi": "/api/v1/openapi.json",
        },
        "categories": categories_meta,
    }
    with open(os.path.join(API_DIR, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    # 6. Write OpenAPI 3.0 spec
    openapi = {
        "openapi": "3.0.3",
        "info": {
            "title": "Offline Free Fire Item Database API",
            "version": args.version.upper(),
            "description": "Sanitized FFDB binary & JSON catalog backed by a private Cloudflare Edge Icon & Security Gateway.",
        },
        "paths": {
            "/v1/icon/{id}.png": {
                "get": {
                    "summary": "Edge-cached binary PNG icon stream by Item ID (upstream CDN hidden server-side)",
                    "responses": {
                        "200": {"description": "Binary PNG stream", "content": {"image/png": {}}}
                    },
                }
            },
            "/v1/item/{id}": {
                "get": {
                    "summary": "Item metadata (JSON or binary) with HMAC-SHA256 & rate limiting",
                    "responses": {"200": {"description": "Item payload"}},
                }
            },
            "/v1/catalog.bin": {
                "get": {
                    "summary": "FFDB v1 binary catalog stream with SHA-256 integrity header",
                    "responses": {
                        "200": {"description": "Binary FFDB stream", "content": {"application/octet-stream": {}}}
                    },
                }
            },
        },
    }
    with open(os.path.join(API_DIR, "openapi.json"), "w", encoding="utf-8") as f:
        json.dump(openapi, f, ensure_ascii=False, indent=2)

    print(
        f"[SYNC] Patch={meta['patch']} | Items={meta['total_items']:,} | "
        f"Public Binary={len(bin_blob)/1024:.1f} KB | "
        f"Private Icon Map={os.path.getsize(priv_path)/1024:.1f} KB ({len(private_icon_map):,} icons) | "
        f"Legacy icons_png removed."
    )


if __name__ == "__main__":
    main()
