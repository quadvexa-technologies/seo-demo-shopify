# DEMO-03 Shopify — Upstream Attribution, Pinning & License Notices

**Project:** Quadvexa `DEMO-03` Simulated Shopify Storefront (**PeakDrift Alpine Co.** / *Quadvexa Demo Store*)  
**Strategy Policy:** Open-Source-First / Reuse-First (upstream Shopify CLI & Dawn reference source pinned unmodified; baseline preserved separately from remediated theme).

---

## 1. Upstream Software, Themes & Generated Datasets Used

| Component | Upstream Repository / Source | Exact Pinned Version & Ref | License & Key Conditions | Local Storage / Pin Integrity |
|---|---|---|---|---|
| **Shopify CLI** | `https://github.com/Shopify/cli` (`@shopify/cli`) | **`5.2.3`** (`npm` published `2026-12-08T17:44:07Z`, `SLSA provenance/v1`, `50` platform deps audited, **`0` audit vulnerabilities**) | **`MIT`** | Project-local in `internal-workspace (sanitized path)` (`package.json` + `package-lock.json`) |
| **Dawn Reference Theme** | `https://github.com/Shopify/dawn` | **`v16.2.0`** (commit **`5b0862a30e0f4dd4663d685815b02192263d2efe`**, tag `v16.2.0`, `2026-11-16`) | **Modified MIT (`Shopify-only use`)** — Permitted strictly for themes integrating/interoperating with Shopify software or services (`upstream-dawn-v16.2.0/LICENSE.md`). | Untouched copy preserved at `internal-workspace (sanitized path)` (`upstream-dawn-theme-check.json`) |
| **Shopify Dev Store `--demo-data`** | Official Shopify Dev Dashboard store generator (`quadvexa-demo-store.myshopify.com`) | Provisioned `2026-12-09` (`Free Dev Basic Plan`, Bogus Test Gateway enabled) | Shopify Partner / Developer Terms (non-transferable test data; password-protected storefront) | Initial catalog exported cleanly to `exports/products-baseline.csv`; live `[live] test-data` `#191754698980` untouched |
| **Local Synthetic Graphics Tooling** | `Python Pillow` (`12.0.0`, `F:` environment) | Used strictly for synthetic banner, logo, favicon SVG/PNG, & OG share card | **`HPND`** *(Historical Permission Notice and Disclaimer)* | Generated assets saved in `theme-remediated/assets/` (`qv-favicon.svg`, `qv-favicon-96.png`, `qv-peakdrift-logo.png`, `qv-social-share.png`, `hero-alpine-snowboard.webp`) |

---

## 2. Clear Separation of Upstream Work vs. Quadvexa Modifications

- **Unmodified Live & Baseline References Kept Intact:**
  - `#191754698980` (`test-data`, role: `live`) — untouched native store theme.
  - `#191754862820` (`qv-demo03-dawn-baseline-v16-2-0`, role: `unpublished`) — exact `Dawn v16.2.0` baseline clone in `demo-03-shopify/theme-baseline/`.
  - `demo-03-shopify/upstream-dawn-v16.2.0/` — untouched upstream Git tag checkout.
- **Quadvexa Remediated Theme (`theme-remediated/` -> `#191756435684` `qv-demo03-dawn-remediated-v1`):**
  1. **New Quadvexa Files:** `templates/robots.txt.liquid`, `snippets/qv-breadcrumbs.liquid`, `snippets/qv-product-specs.liquid`, `templates/collection.shopping-feed.liquid`, `assets/qv-seo-enhancements.css`, plus 5 local brand/hero/favicon/OG files.
  2. **Modified Dawn Files:** `layout/theme.liquid` (favicons, dynamic SSR `noindex, follow` on filters/sorts/search/cart/404, Home meta fallback), `snippets/meta-tags.liquid` (`og:image` fallback & HTTPS normalization), `sections/header.liquid` (`div.header__heading`, clean `Organization` + `WebSite` schema eliminating 9 empty `sameAs`/JSON-LD strings), `sections/image-banner.liquid` + `templates/index.json` (single topical `<h1>`, `fetchpriority="high"` LCP `.webp` hero, answer-first copy), `sections/main-product.liquid` (breadcrumbs, specs/FAQ snippet without duplicate `Product` schema, WCAG `aria-labelledby` on `#Quantity`, modal popup `<h2>`), `sections/main-collection-banner.liquid` & `sections/main-page.liquid` (breadcrumbs), `sections/main-cart-items.liquid` (removed duplicate empty cart `<h1>`), `sections/contact-form.liquid` (demo no-PII consent checkbox), `config/settings_data.json` (`animations_reveal_on_scroll: false`, `logo_width: 180`), `sections/header-group.json`, and `sections/footer-group.json`.
  3. **Admin Store Configuration & Catalog CSV (`exports/products-remediated.csv` -> `exports/products-final.csv`):** Custom homepage title & meta description, `4` published editorial/policy pages (`/pages/alpine-buying-guide`, `/pages/about`, `/pages/shipping-and-returns`, `/pages/contact`), `2` enriched collection descriptions, updated navigation menus, `301` legacy redirect (`/old-snowboard-catalog -> /collections/all`), `Shopify Network Intelligence` disabled, and full SEO/HTML copy enrichment across all `17` product handles.
