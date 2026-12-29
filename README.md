# Offline Free Fire Item Database & Developer API

Modern Next.js static web catalog and `FFDB v1` binary dataset for **35,321+** extracted Free Fire items.

## Live Links

- **Web Catalog:** https://ashikurbijoy3043.github.io/ff-item-database/
- **Direct Item View (Full ID):** `https://ashikurbijoy3043.github.io/ff-item-database/?id={item_id}` (e.g. `?id=101000006`)
- **OpenAPI 3.0 Spec:** https://ashikurbijoy3043.github.io/ff-item-database/api/v1/openapi.json

## Public API Endpoints (`github.io`)

- `GET /api/v1/meta.json` — Patch version, item counts, SHA-256 payload hash, and category registry
- `GET /api/v1/catalog.bin` — `FFDB v1` binary catalog (`422.5 KB`, 42-byte header + SHA-256 + gzip stream)
- `GET /api/v1/categories/{bucket}.json` — Category-specific JSON shard (59 categories)
- `GET /api/v1/items.json` — Full sanitized JSON array

## Updating for Future Patches (OB57+)

1. Extract the new patch catalog (`all_items_ob57.json`).
2. Run `python scripts/sync_catalog.py --version OB57 --source path/to/all_items_ob57.json`.
3. Rebuild (`NEXT_PUBLIC_BASE_PATH=/ff-item-database npm run build`) and deploy to `gh-pages`.
