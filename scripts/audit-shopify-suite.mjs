import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PKG || 'playwright');

const execFileAsync = promisify(execFile);

const DEMO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const RANKX_DIR = process.env.RANKX_DIR || '';
const AXE_PATH = process.env.AXE_PATH || '';
const LIGHTHOUSE_CLI = process.env.LIGHTHOUSE_CLI || '';
const SHOPIFY_CLI_ENTRY = process.env.SHOPIFY_CLI_ENTRY || 'shopify';
const CHROME_PATH = process.env.CHROME_PATH || undefined;

function parseArgs(argv) {
  const out = {
    mode: 'baseline',
    origin: 'http://127.0.0.1:9292',
    storeUrl: 'https://quadvexa-demo-store.myshopify.com',
    skipLighthouse: false,
  };
  for (const a of argv.slice(2)) {
    if (a.startsWith('--mode=')) out.mode = a.split('=')[1];
    else if (a.startsWith('--origin=')) out.origin = a.split('=')[1].replace(/\/$/, '');
    else if (a.startsWith('--store-url=')) out.storeUrl = a.split('=')[1].replace(/\/$/, '');
    else if (a === '--skip-lighthouse') out.skipLighthouse = true;
  }
  if (!['baseline', 'post-fix'].includes(out.mode)) {
    throw new Error(`Invalid --mode=${out.mode}`);
  }
  return out;
}

function cleanNodeEnv({ dropProxy = false, noProxyLocal = true } = {}) {
  const env = { ...process.env };
  env.SHOPIFY_CLI_NO_ANALYTICS = '1';
  env.OPT_OUT_INSTRUMENTATION = 'true';
  env.DO_NOT_TRACK = '1';
  if (noProxyLocal) {
    const existing = env.NO_PROXY || env.no_proxy || '';
    const parts = new Set(existing.split(',').map((s) => s.trim()).filter(Boolean));
    parts.add('127.0.0.1');
    parts.add('localhost');
    const joined = [...parts].join(',');
    env.NO_PROXY = joined;
    env.no_proxy = joined;
  }
  if (dropProxy) {
    delete env.HTTP_PROXY;
    delete env.HTTPS_PROXY;
    delete env.http_proxy;
    delete env.https_proxy;
  }
  return env;
}

async function runPs(psCommand) {
  return execFileAsync(
    'powershell.exe',
    ['-NoLogo', '-NoProfile', '-Command', psCommand],
    { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
  );
}

async function verifyLoopbackListener(port = 9292) {
  const { stdout } = await runPs(
    `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,OwningProcess | ConvertTo-Json -Compress`
  );
  const raw = stdout.trim();
  if (!raw) throw new Error(`No listener on port ${port}`);
  const parsed = JSON.parse(raw);
  const listeners = Array.isArray(parsed) ? parsed : [parsed];
  const bad = listeners.filter((l) => l.LocalAddress !== '127.0.0.1' && l.LocalAddress !== '::1');
  if (bad.length > 0) {
    throw new Error(`Non-loopback listener detected on port ${port}: ${JSON.stringify(bad)}`);
  }
  return listeners;
}

async function fetchLocal(url, { redirect = 'follow', timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { redirect, signal: controller.signal });
    const body = await res.text();
    return {
      url,
      finalUrl: res.url,
      status: res.status,
      contentType: res.headers.get('content-type') || null,
      location: res.headers.get('location') || null,
      xRobotsTag: res.headers.get('x-robots-tag') || null,
      cacheControl: res.headers.get('cache-control') || null,
      body,
    };
  } finally {
    clearTimeout(timer);
  }
}

function extractHtmlSignals(html) {
  const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)
    || html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  const robotsMatch = html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']robots["']/i);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const ogImgMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']*)["']/i);
  const faviconMatch = html.match(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']+)["']/i);
  const ldBlocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1].trim());
  const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

  const schemaTypes = [];
  for (const raw of ldBlocks) {
    try {
      const obj = JSON.parse(raw);
      const collect = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(collect); return; }
        if (node['@type']) {
          if (Array.isArray(node['@type'])) schemaTypes.push(...node['@type']);
          else schemaTypes.push(node['@type']);
        }
        if (node['@graph']) collect(node['@graph']);
      };
      collect(obj);
    } catch {}
  }

  return {
    title: titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null,
    metaDescription: descMatch ? descMatch[1] : null,
    canonical: canonicalMatch ? canonicalMatch[1] : null,
    robotsMeta: robotsMatch ? robotsMatch[1] : null,
    ogImage: ogImgMatch ? ogImgMatch[1] : null,
    favicon: faviconMatch ? faviconMatch[1] : null,
    h1Count: h1Matches.length,
    h1Texts: h1Matches,
    jsonLdCount: ldBlocks.length,
    schemaTypes,
    hasBreadcrumbSchema: schemaTypes.includes('BreadcrumbList'),
  };
}

async function runNodeScript(scriptPath, args, env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      env,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', (code) => {
      let parsed = null;
      try {
        parsed = JSON.parse(stdout);
      } catch {}
      resolve({ exitCode: code, parsed, stdout, stderr });
    });
  });
}

async function runThemeCheck(themePath, outJsonPath) {
  const env = cleanNodeEnv();
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [SHOPIFY_CLI_ENTRY, 'theme', 'check', '--path', themePath, '-o', 'json'],
      { env, windowsHide: true }
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('close', async (code) => {
      let parsed = {};
      let jsonText = stdout.trim();
      const firstBrace = jsonText.indexOf('{');
      if (firstBrace > 0) jsonText = jsonText.slice(firstBrace);
      try {
        parsed = JSON.parse(jsonText);
      } catch {}
      const issues = Array.isArray(parsed.issues) ? parsed.issues : [];
      const errors = parsed.errorCount ?? issues.filter((i) => i.severity === 'error').length;
      const warnings = parsed.warningCount ?? issues.filter((i) => i.severity === 'warning').length;
      const infos = parsed.infoCount ?? issues.filter((i) => i.severity === 'info').length;
      const payload = {
        exitCode: code,
        valid: errors === 0,
        errorCount: errors,
        warningCount: warnings,
        infoCount: infos,
        issues,
        stderr: stderr.trim().slice(0, 500),
      };
      await fs.writeFile(outJsonPath, JSON.stringify(payload, null, 2));
      resolve({ valid: payload.valid, errorCount: errors, warningCount: warnings, infoCount: infos });
    });
  });
}

async function runHttpProbes(origin, storeUrl, outPath) {
  const robotsTxt = await fetchLocal(`${origin}/robots.txt`);
  const sitemapXml = await fetchLocal(`${origin}/sitemap.xml`);
  const sitemapProducts = await fetchLocal(`${origin}/sitemap_products_1.xml`);
  const agentsMd = await fetchLocal(`${origin}/agents.md`);
  const wellKnownUcp = await fetchLocal(`${origin}/.well-known/ucp`);
  const faviconIco = await fetchLocal(`${origin}/favicon.ico`);
  const filterSingle = await fetchLocal(`${origin}/collections/all?filter.v.availability=1`);
  const sortPrice = await fetchLocal(`${origin}/collections/all?sort_by=price-ascending`);
  const collectionPagination = await fetchLocal(`${origin}/collections/all?page=2`);
  const searchPage = await fetchLocal(`${origin}/search?q=snowboard`);
  const duplicateCollectionProduct = await fetchLocal(`${origin}/collections/hydrogen/products/the-collection-snowboard-liquid`);
  const productCompleteJs = await fetchLocal(`${origin}/products/the-complete-snowboard.js`);
  let firstVariantId = null;
  try {
    const pj = JSON.parse(productCompleteJs.body);
    firstVariantId = pj?.variants?.[0]?.id ?? null;
  } catch {}
  const variantUrl = firstVariantId
    ? await fetchLocal(`${origin}/products/the-complete-snowboard?variant=${firstVariantId}`)
    : null;
  const legacyRedirect = await fetchLocal(`${origin}/old-snowboard-catalog`, { redirect: 'manual' });
  let legacyFollow = null;
  if (legacyRedirect.status >= 300 && legacyRedirect.status < 400 && legacyRedirect.location) {
    const targetUrl = legacyRedirect.location.startsWith('http')
      ? legacyRedirect.location
      : `${origin}${legacyRedirect.location}`;
    legacyFollow = await fetchLocal(targetUrl);
  }
  const true404 = await fetchLocal(`${origin}/products/does-not-exist-qv`);
  const shoppingFeedView = await fetchLocal(`${origin}/collections/all?view=shopping-feed`);
  const llmsTxt = await fetchLocal(`${origin}/llms.txt`);
  const productsJson = await fetchLocal(`${origin}/products.json?limit=50`);
  let productsJsonCount = 0;
  try {
    productsJsonCount = JSON.parse(productsJson.body)?.products?.length ?? 0;
  } catch {}

  let livePasswordWall = { checked: false };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${storeUrl}/`, { redirect: 'manual', signal: controller.signal });
    clearTimeout(timer);
    livePasswordWall = {
      checked: true,
      url: `${storeUrl}/`,
      status: res.status,
      location: res.headers.get('location') || null,
      passwordProtectedConfirmed: res.status === 302 && /\/password/i.test(res.headers.get('location') || ''),
    };
  } catch (e) {
    livePasswordWall = { checked: false, error: e.message };
  }

  const sitemapLocs = [...sitemapXml.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const feedItems = [...shoppingFeedView.body.matchAll(/<item>/g)].length;

  const probes = {
    robotsTxt: {
      status: robotsTxt.status,
      bytes: robotsTxt.body.length,
      blocksSingleFilter: /^Disallow:\s*\/collections\/\*filter\*\s*$/m.test(robotsTxt.body) || /^Disallow:\s*\/\*filter\*\s*$/m.test(robotsTxt.body),
      blocksMultiFilter: /\/collections\/\*filter\*&\*filter\*/i.test(robotsTxt.body),
      blocksSearch: /^Disallow:\s*\/search/m.test(robotsTxt.body),
      allowsOaiSearchBot: /User-agent:\s*OAI-SearchBot[\s\S]*?Allow:\s*\//i.test(robotsTxt.body),
      disallowsGptBot: /User-agent:\s*GPTBot[\s\S]*?Disallow:\s*\//i.test(robotsTxt.body),
      hasAgentInstructions: /agents\.md/i.test(robotsTxt.body),
      preview: robotsTxt.body.slice(0, 2500),
    },
    sitemapXml: {
      status: sitemapXml.status,
      childSitemaps: sitemapLocs,
      preview: sitemapXml.body.slice(0, 1200),
    },
    sitemapProductsAttempt: {
      status: sitemapProducts.status,
      note: sitemapProducts.status >= 400 ? 'Blocked in Private dev password mode' : 'Accessible',
    },
    agentsMd: {
      status: agentsMd.status,
      bytes: agentsMd.body.length,
    },
    wellKnownUcp: {
      status: wellKnownUcp.status,
    },
    llmsTxt: {
      status: llmsTxt.status,
      bytes: llmsTxt.body.length,
    },
    faviconIco: {
      status: faviconIco.status,
    },
    filterSingle: {
      status: filterSingle.status,
      ...extractHtmlSignals(filterSingle.body),
    },
    sortPrice: {
      status: sortPrice.status,
      ...extractHtmlSignals(sortPrice.body),
    },
    collectionPagination: {
      status: collectionPagination.status,
      ...extractHtmlSignals(collectionPagination.body),
    },
    searchPage: {
      status: searchPage.status,
      ...extractHtmlSignals(searchPage.body),
    },
    duplicateCollectionProduct: {
      status: duplicateCollectionProduct.status,
      ...extractHtmlSignals(duplicateCollectionProduct.body),
    },
    variantUrl: variantUrl
      ? { status: variantUrl.status, variantId: firstVariantId, ...extractHtmlSignals(variantUrl.body) }
      : null,
    legacyRedirect: {
      initialStatus: legacyRedirect.status,
      location: legacyRedirect.location,
      finalStatus: legacyFollow ? legacyFollow.status : legacyRedirect.status,
    },
    true404: {
      status: true404.status,
      ...extractHtmlSignals(true404.body),
    },
    shoppingFeedView: {
      status: shoppingFeedView.status,
      contentType: shoppingFeedView.contentType,
      isRssXml: /<rss/i.test(shoppingFeedView.body) && /xmlns:g=/i.test(shoppingFeedView.body),
      itemCount: feedItems,
    },
    productsJson: {
      status: productsJson.status,
      productCount: productsJsonCount,
    },
    livePasswordWall,
  };

  await fs.writeFile(outPath, JSON.stringify(probes, null, 2));
  return probes;
}

async function runLighthouseSingle(url, preset, outJsonPath) {
  const args = [
    LIGHTHOUSE_CLI,
    url,
    '--output=json',
    `--output-path=${outJsonPath}`,
    '--quiet',
    '--no-enable-error-reporting',
    '--max-wait-for-load=25000',
    `--chrome-path=${CHROME_PATH}`,
    '--chrome-flags=--headless=new --no-proxy-server --disable-gpu --disable-background-networking',
  ];
  if (preset === 'desktop') args.push('--preset=desktop');

  const env = cleanNodeEnv({ dropProxy: true, noProxyLocal: true });
  const { stderr } = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { env, windowsHide: true });
    let errBuf = '';
    child.stderr.on('data', (d) => { errBuf += d.toString(); });
    child.on('close', (code) => {
      if (code === 0 || fsSync.existsSync(outJsonPath)) {
        resolve({ stderr: errBuf, code });
      } else {
        reject(new Error(`Lighthouse failed (${code}): ${errBuf}`));
      }
    });
  });

  const lhr = JSON.parse(await fs.readFile(outJsonPath, 'utf8'));
  const pct = (k) => Math.round((lhr.categories?.[k]?.score ?? 0) * 100);
  return {
    preset,
    url,
    scores: {
      performance: pct('performance'),
      accessibility: pct('accessibility'),
      bestPractices: pct('best-practices'),
      seo: pct('seo'),
    },
    metrics: {
      fcpMs: Math.round(lhr.audits?.['first-contentful-paint']?.numericValue ?? 0),
      lcpMs: Math.round(lhr.audits?.['largest-contentful-paint']?.numericValue ?? 0),
      cls: Number((lhr.audits?.['cumulative-layout-shift']?.numericValue ?? 0).toFixed(4)),
      tbtMs: Math.round(lhr.audits?.['total-blocking-time']?.numericValue ?? 0),
      speedIndexMs: Math.round(lhr.audits?.['speed-index']?.numericValue ?? 0),
      ttfbMs: Math.round(lhr.audits?.['server-response-time']?.numericValue ?? 0),
    },
    runWarnings: lhr.runWarnings ?? [],
    robotsTxtAuditScore: lhr.audits?.['robots-txt']?.score ?? null,
    stderrSnippet: stderr.trim().slice(0, 200),
  };
}

function medianOf(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function runPlaywrightSuite(mode, origin, outModeDir, screenshotDir) {
  const axeSource = await fs.readFile(AXE_PATH, 'utf8');
  const pwEnv = cleanNodeEnv({ dropProxy: true, noProxyLocal: true });
  const origEnv = { ...process.env };
  Object.assign(process.env, pwEnv);
  delete process.env.HTTP_PROXY;
  delete process.env.HTTPS_PROXY;
  delete process.env.http_proxy;
  delete process.env.https_proxy;

  const browser = await chromium.launch({
    ...(CHROME_PATH ? { executablePath: CHROME_PATH } : {}),
    headless: true,
    args: ['--no-proxy-server', '--disable-background-networking'],
  });
  Object.assign(process.env, origEnv);

  const result = {
    pages: {},
    preConsentCheck: {},
    variantAndCartFlow: {},
    outOfStockCheck: {},
    externalNetworkHosts: [],
  };

  try {
    const viewTargets = [
      { key: 'home', url: `${origin}/`, shot: `${mode}-home` },
      { key: 'catalog', url: `${origin}/collections/all`, shot: `${mode}-catalog` },
      { key: 'collectionHydrogen', url: `${origin}/collections/hydrogen`, shot: null },
      { key: 'productComplete', url: `${origin}/products/the-complete-snowboard`, shot: `${mode}-product-variable` },
      { key: 'productOos', url: `${origin}/products/the-out-of-stock-snowboard`, shot: `${mode}-product-oos` },
      { key: 'contact', url: `${origin}/pages/contact`, shot: mode === 'post-fix' ? `${mode}-contact` : null },
    ];
    if (mode === 'post-fix') {
      viewTargets.push({ key: 'buyingGuide', url: `${origin}/pages/alpine-buying-guide`, shot: `${mode}-buying-guide` });
      viewTargets.push({ key: 'about', url: `${origin}/pages/about`, shot: null });
    }

    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await ctx.newPage();
    const externalHosts = new Set();
    page.on('request', (r) => {
      try {
        const u = new URL(r.url());
        if ((u.protocol === 'http:' || u.protocol === 'https:') && u.host !== new URL(origin).host) {
          externalHosts.add(u.host);
        }
      } catch {}
    });

    await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1500);
    const preCookies = await ctx.cookies();
    const consentBannerVisible = await page.locator('#qv-consent-banner, #shopify-pc__banner').first().isVisible().catch(() => false);
    result.preConsentCheck = {
      cookieNamesBeforeAction: preCookies.map((c) => c.name),
      shopifyTrackingCookiesPresent: preCookies.filter((c) => /^_shopify|^_cmp_a|^localization/.test(c.name)).map((c) => c.name),
      consentBannerVisible,
    };

    for (const vp of [
      { name: 'desktop', width: 1366, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      result.pages[vp.name] = {};
      for (const t of viewTargets) {
        await page.goto(t.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.waitForTimeout(800);
        await page.addScriptTag({ content: axeSource });
        const domCheck = await page.evaluate(async () => {
          const overflowPx = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const brokenImgs = [...document.querySelectorAll('img')]
            .filter((img) => img.complete && img.naturalWidth === 0 && img.src)
            .map((img) => img.src);
          const h1s = [...document.querySelectorAll('h1')].map((h) => h.innerText.trim()).filter(Boolean);
          const breadcrumbEl = document.querySelector('nav[aria-label*="Breadcrumb" i], .qv-breadcrumbs');
          const axe = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
          return {
            title: document.title,
            overflowPx,
            brokenImagesCount: brokenImgs.length,
            h1Count: h1s.length,
            h1Texts: h1s,
            hasVisualBreadcrumbs: Boolean(breadcrumbEl),
            violationCount: axe.violations.length,
            violations: axe.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              nodes: v.nodes.length,
              help: v.help,
            })),
          };
        });
        result.pages[vp.name][t.key] = domCheck;
        if (t.shot) {
          await page.screenshot({ path: path.join(screenshotDir, `${t.shot}-${vp.name}.png`), fullPage: false });
        }
      }
    }

    // Variant selection + Add to Cart + Cart Drawer / /cart test on Desktop
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.goto(`${origin}/products/the-complete-snowboard`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1000);
    const dawnInput = page.locator('input[type="radio"][value="Dawn"]').first();
    if (await dawnInput.count()) {
      const inputId = await dawnInput.getAttribute('id');
      if (inputId) {
        await page.locator(`label[for="${inputId}"]`).first().click();
        await page.waitForTimeout(1800);
      }
    }
    const urlAfterVariantSelect = page.url();
    const addBtn = page.locator('button[name="add"], button.product-form__submit').first();
    await addBtn.waitFor({ state: 'visible', timeout: 15000 });
    await addBtn.click();
    await page.waitForTimeout(2200);
    await page.goto(`${origin}/cart`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1000);
    const cartState = await page.evaluate(async () => {
      const r = await fetch('/cart.js');
      return await r.json();
    });
    const cartHeadingText = await page.locator('h1').first().innerText().catch(() => '');
    await page.screenshot({ path: path.join(screenshotDir, `${mode}-cart-desktop.png`), fullPage: false });

    result.variantAndCartFlow = {
      urlAfterVariantSelect,
      variantQueryApplied: /\?variant=\d+/.test(urlAfterVariantSelect),
      cartItemCount: cartState?.item_count ?? 0,
      firstItemTitle: cartState?.items?.[0]?.title ?? null,
      firstItemVariantTitle: cartState?.items?.[0]?.variant_title ?? null,
      firstItemPriceCents: cartState?.items?.[0]?.final_line_price ?? null,
      cartHeadingText: cartHeadingText.trim(),
    };

    // Out-of-stock button check
    await page.goto(`${origin}/products/the-out-of-stock-snowboard`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(800);
    const oosBtn = page.locator('button[name="add"], button.product-form__submit').first();
    const oosDisabled = await oosBtn.isDisabled().catch(() => null);
    const oosBtnText = (await oosBtn.innerText().catch(() => '')).trim();
    result.outOfStockCheck = { disabled: oosDisabled, buttonText: oosBtnText };

    result.externalNetworkHosts = [...externalHosts];
    await fs.writeFile(path.join(outModeDir, 'playwright-e2e-a11y.json'), JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
  }
  return result;
}

function buildSyntheticGscCsv() {
  return [
    'query,page,clicks,impressions,ctr,position',
    'all mountain snowboard india,/products/the-complete-snowboard,14,420,3.33%,6.8',
    'freeride snowboard snowboards,/collections/all,18,610,2.95%,5.4',
    'hydrogen collection snowboard liquid,/products/the-collection-snowboard-liquid,9,260,3.46%,7.1',
    'snowboard wax cold weather,/products/selling-plans-ski-wax,6,195,3.08%,8.2',
    'how to choose snowboard length,/pages/alpine-buying-guide,12,510,2.35%,9.4',
    'compare at price snowboard sale,/products/the-compare-at-price-snowboard,5,175,2.86%,11.2',
  ].join('\n');
}

async function main() {
  const args = parseArgs(process.argv);
  const outModeDir = path.join(EVIDENCE_ROOT, args.mode);
  const screenshotDir = path.join(EVIDENCE_ROOT, 'screenshots');
  await fs.mkdir(outModeDir, { recursive: true });
  await fs.mkdir(screenshotDir, { recursive: true });

  const listeners = await verifyLoopbackListener(9292);
  console.error(`[verify] Port 9292 strict loopback OK:`, JSON.stringify(listeners));

  const themeDir = path.join(DEMO_ROOT, args.mode === 'baseline' ? 'theme-baseline' : 'theme-remediated');
  const themeCheckSummary = await runThemeCheck(themeDir, path.join(outModeDir, 'theme-check.json'));
  console.error(`[theme-check]`, JSON.stringify(themeCheckSummary));

  const httpProbes = await runHttpProbes(args.origin, args.storeUrl, path.join(outModeDir, 'http-probes.json'));
  console.error(`[http-probes] completed`);

  const rankxEnv = cleanNodeEnv({ dropProxy: false, noProxyLocal: true });
  const pageTargets = [
    { key: 'home', path: '/' },
    { key: 'collection-all', path: '/collections/all' },
    { key: 'collection-automated', path: '/collections/automated-collection' },
    { key: 'collection-hydrogen', path: '/collections/hydrogen' },
    { key: 'product-complete', path: '/products/the-complete-snowboard' },
    { key: 'product-liquid', path: '/products/the-collection-snowboard-liquid' },
    { key: 'product-ski-wax', path: '/products/selling-plans-ski-wax' },
    { key: 'product-oos', path: '/products/the-out-of-stock-snowboard' },
    { key: 'contact', path: '/pages/contact' },
  ];
  if (args.mode === 'post-fix') {
    pageTargets.push({ key: 'buying-guide', path: '/pages/alpine-buying-guide' });
    pageTargets.push({ key: 'about', path: '/pages/about' });
    pageTargets.push({ key: 'shipping-returns', path: '/pages/shipping-and-returns' });
  }

  const pageReports = {};
  for (const pt of pageTargets) {
    const res = await runNodeScript(
      path.join(RANKX_DIR, 'audit-page.mjs'),
      [`${args.origin}${pt.path}`, '--json'],
      rankxEnv
    );
    await fs.writeFile(
      path.join(outModeDir, `rankx-page-${pt.key}.json`),
      res.stdout || JSON.stringify({ error: res.stderr, exitCode: res.exitCode }, null, 2)
    );
    pageReports[pt.key] = {
      exitCode: res.exitCode,
      summary: res.parsed?.summary ?? null,
      title: res.parsed?.facts?.title ?? null,
      descriptionLen: res.parsed?.facts?.description?.length ?? 0,
      words: res.parsed?.facts?.words ?? 0,
      h1Count: res.parsed?.facts?.h1Count ?? 0,
      types: res.parsed?.facts?.types ?? [],
      findings: res.parsed?.findings ?? [],
    };
  }

  const crawlRes = await runNodeScript(
    path.join(RANKX_DIR, 'crawl-site.mjs'),
    [`${args.origin}/`, '--max', '50', '--json'],
    rankxEnv
  );
  await fs.writeFile(path.join(outModeDir, 'rankx-crawl.json'), crawlRes.stdout || JSON.stringify(crawlRes, null, 2));

  const sitemapRes = await runNodeScript(
    path.join(RANKX_DIR, 'check-sitemap.mjs'),
    [`${args.origin}/sitemap.xml`, '--json'],
    rankxEnv
  );
  await fs.writeFile(path.join(outModeDir, 'rankx-sitemap.json'), sitemapRes.stdout || JSON.stringify(sitemapRes, null, 2));

  const crawlersRes = await runNodeScript(
    path.join(RANKX_DIR, 'check-crawlers.mjs'),
    [`${args.origin}/`, '--live', '--json'],
    rankxEnv
  );
  await fs.writeFile(path.join(outModeDir, 'rankx-crawlers.json'), crawlersRes.stdout || JSON.stringify(crawlersRes, null, 2));

  const gscCsvPath = path.join(outModeDir, 'gsc-shopify-simulated.csv');
  await fs.writeFile(gscCsvPath, buildSyntheticGscCsv());
  const gscRes = await runNodeScript(
    path.join(RANKX_DIR, 'analyze-gsc.mjs'),
    [gscCsvPath, '--json'],
    rankxEnv
  );
  await fs.writeFile(path.join(outModeDir, 'rankx-gsc.json'), gscRes.stdout || JSON.stringify(gscRes, null, 2));

  const pw = await runPlaywrightSuite(args.mode, args.origin, outModeDir, screenshotDir);
  console.error(`[playwright] completed`);

  const lighthouse = {};
  if (!args.skipLighthouse) {
    const lhTargets = [
      { key: 'home', url: `${args.origin}/` },
      { key: 'product', url: `${args.origin}/products/the-complete-snowboard` },
    ];
    for (const target of lhTargets) {
      await fetchLocal(target.url).catch(() => null);
      const mobileRuns = [];
      const desktopRuns = [];
      for (const i of [1, 2, 3]) {
        mobileRuns.push(
          await runLighthouseSingle(target.url, 'mobile', path.join(outModeDir, `lh-${target.key}-mobile-${i}.json`))
        );
      }
      for (const i of [1, 2, 3]) {
        desktopRuns.push(
          await runLighthouseSingle(target.url, 'desktop', path.join(outModeDir, `lh-${target.key}-desktop-${i}.json`))
        );
      }
      const summarizeRuns = (runs) => ({
        runs,
        medianScores: {
          performance: Math.round(medianOf(runs.map((r) => r.scores.performance))),
          accessibility: Math.round(medianOf(runs.map((r) => r.scores.accessibility))),
          bestPractices: Math.round(medianOf(runs.map((r) => r.scores.bestPractices))),
          seo: Math.round(medianOf(runs.map((r) => r.scores.seo))),
        },
        medianMetrics: {
          fcpMs: Math.round(medianOf(runs.map((r) => r.metrics.fcpMs))),
          lcpMs: Math.round(medianOf(runs.map((r) => r.metrics.lcpMs))),
          cls: Number(medianOf(runs.map((r) => r.metrics.cls)).toFixed(4)),
          tbtMs: Math.round(medianOf(runs.map((r) => r.metrics.tbtMs))),
          speedIndexMs: Math.round(medianOf(runs.map((r) => r.metrics.speedIndexMs))),
          ttfbMs: Math.round(medianOf(runs.map((r) => r.metrics.ttfbMs))),
        },
      });
      lighthouse[target.key] = {
        mobile: summarizeRuns(mobileRuns),
        desktop: summarizeRuns(desktopRuns),
      };
    }
  }

  const finalListeners = await verifyLoopbackListener(9292);
  const summary = {
    auditedAt: new Date().toISOString(),
    mode: args.mode,
    origin: args.origin,
    storeUrl: args.storeUrl,
    strictLoopbackListeners: finalListeners,
    themeCheckSummary,
    httpProbesSummary: {
      robotsStatus: httpProbes.robotsTxt.status,
      blocksSingleFilter: httpProbes.robotsTxt.blocksSingleFilter,
      blocksMultiFilter: httpProbes.robotsTxt.blocksMultiFilter,
      blocksSearch: httpProbes.robotsTxt.blocksSearch,
      allowsOaiSearchBot: httpProbes.robotsTxt.allowsOaiSearchBot,
      disallowsGptBot: httpProbes.robotsTxt.disallowsGptBot,
      sitemapChildren: httpProbes.sitemapXml.childSitemaps,
      sitemapProductsAttemptStatus: httpProbes.sitemapProductsAttempt.status,
      agentsMdStatus: httpProbes.agentsMd.status,
      wellKnownUcpStatus: httpProbes.wellKnownUcp.status,
      faviconIcoStatus: httpProbes.faviconIco.status,
      filterSingleRobots: httpProbes.filterSingle.robotsMeta,
      sortPriceRobots: httpProbes.sortPrice.robotsMeta,
      duplicateCollectionProductCanonical: httpProbes.duplicateCollectionProduct.canonical,
      duplicateCollectionProductBreadcrumb: httpProbes.duplicateCollectionProduct.hasBreadcrumbSchema,
      legacyRedirectInitialStatus: httpProbes.legacyRedirect.initialStatus,
      legacyRedirectLocation: httpProbes.legacyRedirect.location,
      true404Status: httpProbes.true404.status,
      shoppingFeedStatus: httpProbes.shoppingFeedView.status,
      shoppingFeedIsRssXml: httpProbes.shoppingFeedView.isRssXml,
      shoppingFeedItemCount: httpProbes.shoppingFeedView.itemCount,
      productsJsonCount: httpProbes.productsJson.productCount,
      livePasswordWallConfirmed: httpProbes.livePasswordWall.passwordProtectedConfirmed ?? null,
    },
    rankxSummary: {
      pageReports,
      crawlFindings: crawlRes.parsed?.findings ?? [],
      crawlFacts: crawlRes.parsed?.facts ?? null,
      sitemapFindings: sitemapRes.parsed?.findings ?? [],
      sitemapExitCode: sitemapRes.exitCode,
      crawlersFindings: crawlersRes.parsed?.findings ?? [],
      crawlersExitCode: crawlersRes.exitCode,
      gscExitCode: gscRes.exitCode,
    },
    playwrightSummary: {
      preConsentCheck: pw.preConsentCheck,
      variantAndCartFlow: pw.variantAndCartFlow,
      outOfStockCheck: pw.outOfStockCheck,
      pageChecks: pw.pages,
      externalNetworkHosts: pw.externalNetworkHosts,
    },
    lighthouse,
  };

  await fs.writeFile(path.join(outModeDir, `${args.mode}-summary.json`), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
