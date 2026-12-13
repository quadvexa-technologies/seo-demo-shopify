# Source Provenance & Publication Redactions — `seo-demo-shopify` (`DEMO-03`)

- **Internal Source Provenance:** Exported cleanly from remediated theme `theme-remediated/` (`qv-demo03-dawn-remediated-v1` `#191756435684`, forked cleanly from upstream `Shopify/dawn@v16.2.0` commit `5b0862a30e0f4dd4663d685815b02192263d2efe`) and verified review archive (`SHA-256 ef584f0e0c1dd4e67e55dfea1d31e1bec4d0ec831d80443e317fef9d1f514b66`, `1830/1830` file hashes).
- **License Preservation:** Shopify Dawn's original **`LICENSE.md`** (Modified MIT permitting use solely in themes integrated/interoperable with Shopify software or services) is preserved verbatim at root and inside `theme/`.
- **Sanitizations & Redactions Applied:**
  1. Excluded `.shopify/` runtime session metadata (`theme-dev-*.json`), upstream Dawn `.github/` workflows, untouched duplicate `store-live-test-data-theme/`, `tools/shopify-cli/node_modules/`, and verbose standalone Lighthouse/RankX per-page JSONs.
  2. Stripped absolute Windows paths and user profile paths from `scripts/*.mjs`, `scripts/prepare-assets-and-csv.py`, and JSON summaries (`exports/` normalized from UTF-16LE -> UTF-8).
  3. Replaced one synthetic checkout test email (`@example.com` -> `@example.invalid`) in `scripts/checkout-and-rollback-drill.mjs`.
