# Case Study: Managed Shopify Dawn v16.2.0 Technical SEO, Liquid Facet Hygiene, AEO & Accessibility Remediation (`DEMO-03`)

> **Disclosure:** **PeakDrift Alpine Co.** (`DEMO-03`) was built and audited on a free, password-protected Shopify Partner Development Store (`₹0` spend) and accepted within restricted dev-store scope ([`evidence/KNOWN-LIMITATIONS.md`](./evidence/KNOWN-LIMITATIONS.md)). Metrics do not reflect live merchant store traffic, Google Merchant approvals, or AI citations.

---

## 1. Executive Summary
- **Platform:** Shopify Dawn `v16.2.0` · `@shopify/cli@5.2.3` (`--demo-data` winter-sports catalog, `17` product handles)
- **Key Achievement:** Resolved `#Quantity` critical WCAG A label defect and scroll-reveal WCAG AA contrast failure (`0` `axe-core` errors across `16/16` scans), eliminated `9` empty JSON-LD strings in `Organization` schema, added `BreadcrumbList` & metafield specs without duplicate `Product` schema, implemented Liquid `noindex` facet protection + `robots.txt.liquid` AI crawler split, raised Mobile/Desktop Home SEO `92 -> 100` and A11y `93–96 -> 100`, verified live Bogus Order `#1001` (`50 -> 49`) & disposable rollback (`#191757615332`), with `0` Theme Check errors.

---

## 2. Fictional Client / Project Background
Many merchants install Dawn (`Shopify`'s official reference theme) assuming out-of-the-box readiness guarantees strong SEO and WCAG accessibility. Directly auditing an untouched `--demo-data` store exposed placeholder JSON-LD arrays, broken heading structure in headers, unindexed filter parameters, missing editorial guides, sparse product descriptions (`15/17`), and native accessibility violations—providing a reproducible baseline for real Shopify client engagements without installing costly apps.

---

## 3. Initial Technical, SEO, GEO, AEO, Performance & Accessibility Baseline
Under raw Baseline `#191754862820` (`Dawn v16.2.0`):
- **Schema & Headings:** `sections/header.liquid` placed an `<h1>` around the header brand logo and emitted `9` blank `sameAs` strings inside `Organization` JSON-LD; `BreadcrumbList` and metafield spec blocks were absent; `/cart` rendered duplicate `<h1>` headings.
- **Crawler & Filter Noise:** Faceted `?filter.*` and `?sort_by=` collection URLs lacked `noindex` and `robots.txt` rules; stock catalog contained thin/missing meta descriptions on `15/17` products.
- **Accessibility & Runtime Bugs:** `main-product.liquid` triggered critical WCAG 2.1 Level A `#Quantity` missing label errors; `animations_reveal_on_scroll: true` caused `1.01:1` contrast failures on offscreen elements; Home Mobile scored `Perf 62 / A11y 96 / SEO 92`.

---

## 4. Key Fixes & Engineering Changes Implemented
1. **Crawler & Filter Controls (`templates/robots.txt.liquid`, `layout/theme.liquid`):** Extended `robots.default_groups` to disallow `/*filter*`, `/*?sort_by=*`, and `/search` while welcoming AI Search bots (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`) and blocking AI model trainers (`GPTBot`, `ClaudeBot`, `CCBot`); added SSR `noindex, follow` on active filter/sort/search/cart/404 views and Admin `301` redirect `/old-snowboard-catalog -> /collections/all`.
2. **Clean Schema, Heading Hierarchy & Zero-App AEO:** Moved homepage `<h1>` into `image-banner.liquid` over crisp `.webp` hero, scrubbed empty strings in `header.liquid`, created `snippets/qv-breadcrumbs.liquid` & `snippets/qv-product-specs.liquid`, enriched all `17` products + `4` pages (`/pages/alpine-buying-guide` etc.), and added a 22-variant RSS 2.0 XML alternate view (`collection.shopping-feed.liquid`).
3. **WCAG 2.1 AA, Privacy & Recovery Drills:** Fixed `#Quantity` `aria-labelledby`, removed `/cart` duplicate `<h1>`, disabled opacity scroll-reveal blocking (`0/16` `axe-core` errors), added Contact consent check, confirmed live `https://` `og:image`/canonical URLs, completed variant selection + Bogus Order `#1001`, and proved theme restoration on `#191757615332`.

---

## 5. Structured Data, Crawling & Indexing Architecture
Clean `@graph` Entities (`Organization`, `WebSite`, `BreadcrumbList`, plus native Dawn `Product` / `ProductGroup` with `0` duplication) paired with verified `robots.txt.liquid` rules and canonical preservation across `?variant=` & `/collections/.../products/...`.

---

## 6. Before-and-After Comparison Table

| Verification Metric | Baseline (`Dawn v16.2.0`) | Remediated (`#191756435684`) |
|---|---|---|
| Theme Check (`@shopify/cli@5.2.3`) | `0` err / `27` Dawn warnings | **`0` err / `27` Dawn warnings (`0` added)** |
| `axe-core` WCAG (`8` templates D+M) | Critical `label` + contrast failures | **`0` violations across `16/16` scans (`0 px` overflow)** |
| Organization Schema Placeholders | `9` empty `sameAs` strings/page | **`0` empty strings (`100%` Catalog desc)** |
| Lighthouse Home Mobile (`127.0.0.1:9292`) | `62 / 96 / 57 / 92` (`5,179 ms` LCP) | **`74 / 100 / 75 / 100` (`4,309 ms` LCP, `CLS 0`)** |
| Lighthouse Home Desktop | `93 / 96 / 56 / 92` | **`94 / 100 / 74 / 100` (`CLS 0`)** |
| Lighthouse Product Mobile | `53 / 93 / 57 / 100` (`9,317 ms` LCP) | **`53 / 100 / 75 / 100` (`8,317 ms` LCP, `CLS 0`)** |
| Checkout & Rollback Drill | Unverified | **Order `#RP801K85Y` / `#1001` (`50 -> 49`); rollback PASS** |

---

## 7. Visual Evidence & Screenshots

| Baseline (`Dawn Stock Hero`) | Remediated (`PeakDrift Alpine Co.`) |
|---|---|
| ![Baseline Home](evidence/screenshots/baseline-home-desktop.png) | ![Final Home](evidence/screenshots/post-fix-home-desktop.png) |
| ![Baseline Variable Product](evidence/screenshots/baseline-product-variable-desktop.png) | ![Final Variable Product](evidence/screenshots/post-fix-product-variable-desktop.png) |

---

## 8. How to Reproduce / Inspect Locally
Inspect Liquid files under `theme/`, catalog data under `exports/`, and run `python scripts/verify_clean_repo.py` plus Node syntax checks. Deploying to an authorized Shopify store uses `shopify theme push --theme <UNPUBLISHED_ID>` followed by visual + `RankX`/`axe-core` checks. Preserve [`LICENSE.md`](./LICENSE.md) verbatim on any Shopify Dawn derivative.

---

## 9. Known Limitations & Unproven External Outcomes
All **`11` accepted dev-store limitations** remain explicit—most notably Product Mobile Perf `53` / LCP `~8.32s` via CLI tunnel, `27` inherited Dawn warnings, password-walled sitemap `/sitemap_products_1.xml` (`400`), RSS feed `text/html` header constraint, Shopify-controlled `/llms.txt`, Partner `idv_live` IDV gate, `Shopify Catalog: Ineligible`, and theme restore vs full store DR. See [`evidence/KNOWN-LIMITATIONS.md`](./evidence/KNOWN-LIMITATIONS.md).

---

## 10. Related Demonstrations & Contact
- Central Portfolio Overview (`DEMO-00`–`DEMO-06`): [`@quadvexa-technologies/seo-geo-aeo-portfolio`](https://github.com/quadvexa-technologies/seo-geo-aeo-portfolio)
- Hosted Builders Matrix (`DEMO-05`): [`@quadvexa-technologies/seo-demo-hosted-builders`](https://github.com/quadvexa-technologies/seo-demo-hosted-builders)
- **Discuss a Shopify Technical SEO Audit:** [`https://quadvexa.com/contact`](https://quadvexa.com/contact)
