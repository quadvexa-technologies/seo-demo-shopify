# Known Limitations & Restricted Dev-Store Boundaries (`DEMO-03` Shopify)

Accepted by independent review strictly within **restricted free Shopify Partner Dev Store scope** (`quadvexa-demo-store.myshopify.com`) with these **`11` explicit limitations** kept intact:

1. **Product Mobile Lighthouse Performance (`53`):** Local proxied mobile run stayed at `53` on complex variable snowboard product pages (`storefront + Bogus/variant scripts` under CLI proxy).
2. **Product Mobile LCP (`~8.32 s` via CLI Tunnel):** CLI proxy (`127.0.0.1:9292`) adds local tunneling latency (`8,317 ms` Product / `4,309 ms` Home) absent from live Shopify Fastly CDN edges.
3. **`27` Inherited Dawn Theme Check Warnings:** Theme validation passes with `0` errors and `27` untouched upstream Dawn `v16.2.0` warnings (`0` new Quadvexa warnings).
4. **Password-Protected Dev Store & Sitemap Limits:** Dev store remains strictly password-locked (`storefront_digest`); `/sitemap_products_1.xml` returns `400` in dev mode and `/sitemap.xml` exposes `/sitemap_agentic_discovery.xml` (`404` under password mode).
5. **Shopping Feed `.liquid` MIME Header (`text/html`):** `?view=shopping-feed` emits valid 22-variant RSS 2.0 XML payload, while Shopify forces `Content-Type: text/html` headers on `.liquid` views (Admin CSV/Storefront API required for `application/xml` headers).
6. **Platform-Controlled `/llms.txt` & `/agents.md`:** Shopify serves global platform `/agents.md` (`5,597 B`) and `/llms.txt` (`5,640 B`), outside merchant Liquid theme override.
7. **Regional Privacy Banner & Localhost Proxy Session Limit:** `_shopify_essential` cookie-banner POST clobbered localhost CLI tunnel sessions when Asia/India forced pre-consent banner calls, keeping non-EEA pre-consent banner settings controlled by Shopify automated rules.
8. **Partner `idv_live` Identity Verification Gate:** Partner Dev Dashboard Collaborations & Catalog API provisioning remain blocked behind Stripe/Partner identity verification (`/challenges/idv_live`), deliberately skipped at `₹0` demo stage.
9. **`Shopify Catalog: Ineligible`:** Password-protected development stores cannot enroll in public Shopify Agentic Catalog discovery (`Agentic` Admin panel).
10. **Zero External Search / Channel Proof (`Layer D` N/A):** No live public search ranking, Google Merchant Center approval, real organic traffic, or third-party AI citation exists.
11. **Theme Rollback != Full Store Disaster Recovery:** Pushing theme files (`#191757615332` drill `PASS`) restores Liquid/JSON templates and settings, whereas Admin products CSVs, collection metadata, pages, menus, and redirects require Admin exports/API backups.
