# PeakDrift Alpine Co. — Shopify Dawn v16.2.0 Technical SEO, Liquid & AEO Demo (`DEMO-03`)

> **Portfolio Disclosure & Restricted Dev Store Scope:** **PeakDrift Alpine Co.** (`https://quadvexa-demo-store.myshopify.com`, password-protected free Shopify Partner Dev Store, `₹0` spend) extends official [`Shopify/dawn@v16.2.0`](https://github.com/Shopify/dawn) and `--demo-data` winter-sports sample products (`17` handles). Independently reviewed and accepted within **restricted development-store scope** (`11` explicit platform/dev-store boundaries preserved in [`evidence/KNOWN-LIMITATIONS.md`](./evidence/KNOWN-LIMITATIONS.md)).

- **Customer-Readable Walkthrough:** [`CASE-STUDY.md`](./CASE-STUDY.md)
- **Live Services Reference:** [`https://quadvexa.com/contact`](https://quadvexa.com/contact)
- **License Preservation Rule:** Shopify Dawn base files in `theme/` remain governed by Shopify's **Modified MIT License** ([`LICENSE.md`](./LICENSE.md) — **Shopify-only use**); see [`LICENSE`](./LICENSE) & [`THIRD-PARTY-NOTICES.md`](./THIRD-PARTY-NOTICES.md).

---

## 1. Headline Verification (`Baseline Dawn v16.2.0` -> `Remediated Theme #191756435684`)

| Dimension | Baseline (`Dawn v16.2.0` Raw) | Remediated (`qv-demo03-dawn-remediated-v1`) | Evidence |
|---|---|---|---|
| **Theme Check (`@shopify/cli@5.2.3`)** | `0` err (`27` upstream warn) | **`0` err (`27` upstream warn — `0` added)** | [`evidence/remediated-theme-check.json`](./evidence/remediated-theme-check.json) |
| **`axe-core` WCAG (`8` templates × `2` viewports)** | Critical `label` (`#Quantity`) + contrast `1.01:1` (`scroll-trigger`) | **`0` violations across `16 / 16` checks (`0 px` overflow)** | [`evidence/post-fix-summary.json`](./evidence/post-fix-summary.json) |
| **Schema, Catalog & Crawler Governance** | `9` empty strings in `Organization`; `15/17` sparse SEO | **`0` empty JSON-LD strings; `100%` Catalog desc; AI search/train split in `robots.txt.liquid`** | [`evidence/post-fix-summary.json`](./evidence/post-fix-summary.json) |
| **Lighthouse Home Mobile / Desktop (`127.0.0.1:9292`)** | Mobile `62 / 96 / 57 / 92`; Desktop `93 / 96 / 56 / 92` | Mobile **`74 / 100 / 75 / 100`** (`CLS 0`); Desktop **`94 / 100 / 74 / 100`** | [`evidence/post-fix-summary.json`](./evidence/post-fix-summary.json) |
| **Lighthouse Product Mobile** | Perf `53`, A11y `93`, SEO `100`, LCP `9,317 ms` | Perf **`53`**, A11y **`100`**, SEO **`100`**, LCP **`8,317 ms`** (`CLS 0`) | [`evidence/post-fix-summary.json`](./evidence/post-fix-summary.json) |
| **Variant, Cart, Bogus Order & Rollback** | Unverified | **Order `#RP801K85Y` / `#1001` (`50 -> 49`); disposable theme rollback PASS** | [`evidence/live-checkout-e2e.json`](./evidence/live-checkout-e2e.json) |

---

## 2. Repository Contents & Local Hygiene Check

- `theme/` — Clean sanitized Liquid, JSON templates/settings, custom `qv-breadcrumbs.liquid` / `qv-product-specs.liquid` / `robots.txt.liquid` / `collection.shopping-feed.liquid`, CSS & local WebP/SVG/PNG assets
- `exports/` — Before/remediated/final catalog CSVs + CLI verification snapshots
- `scripts/` & `evidence/` — Portable verification scripts, curated screenshots (`10` PNGs), compact JSON proofs, & explicit limitations

Verify repo hygiene, CSV integrity & Dawn license preservation:
```bash
python scripts/verify_clean_repo.py
```
