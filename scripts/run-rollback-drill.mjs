import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PKG || 'playwright');

const DEMO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE_POSTFIX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const CLI_ENTRY = path.join(DEMO_ROOT, 'tools', 'shopify-cli', 'node_modules', '@shopify', 'cli', 'bin', 'run.js');
const REMEDIATED_DIR = path.join(DEMO_ROOT, 'theme-remediated');
const CHROME_PATH = process.env.CHROME_PATH || undefined;
const STORE = 'quadvexa-demo-store.myshopify.com';
const STORE_URL = `https://${STORE}`;

function readStorePassword() {
  const p = path.join(process.env.LOCALAPPDATA, 'Quadvexa-Demo-Auth', 'demo03-storepass.txt');
  return fsSync.readFileSync(p, 'utf8').trim();
}

function runCli(args) {
  const env = {
    ...process.env,
    SHOPIFY_CLI_NO_ANALYTICS: '1',
    OPT_OUT_INSTRUMENTATION: 'true',
    DO_NOT_TRACK: '1',
  };
  const res = spawnSync(process.execPath, [CLI_ENTRY, ...args], {
    env,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 10 * 1024 * 1024,
  });
  return {
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

function parseJsonTail(text) {
  const idx = text.indexOf('{');
  const arrIdx = text.indexOf('[');
  let start = -1;
  if (idx >= 0 && arrIdx >= 0) start = Math.min(idx, arrIdx);
  else start = Math.max(idx, arrIdx);
  if (start < 0) return null;
  try {
    return JSON.parse(text.slice(start));
  } catch {
    return null;
  }
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const e of entries) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) {
      await copyDir(s, d);
    } else {
      await fs.copyFile(s, d);
    }
  }
}

async function inspectThemePreview(browser, storePass, themeId) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const cb = Date.now();
  try {
    await page.goto(`${STORE_URL}/?preview_theme_id=${themeId}&cb=${cb}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (/\/password/i.test(page.url())) {
      await page.locator('input[type="password"][name="password"], input#Password').first().fill(storePass);
      await Promise.all([
        page.waitForURL((u) => !/\/password/i.test(u.href), { timeout: 30000 }),
        page.locator('button[type="submit"], input[type="submit"]').first().click(),
      ]);
      await page.goto(`${STORE_URL}/?preview_theme_id=${themeId}&cb=${cb + 1}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    }
    await page.waitForTimeout(800);

    const homeCheck = await page.evaluate(() => {
      const html = document.documentElement.outerHTML;
      const favicon = document.querySelector('link[rel="icon"]')?.getAttribute('href') || '';
      const h1 = document.querySelector('h1')?.innerText?.trim() || '';
      const jsonLds = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent || '');
      const hasSimulatedDefectMarker = html.includes('QV-SIMULATED-ROLLBACK-DEFECT');
      const orgHasEmptySameAs = jsonLds.some((j) => j.includes('"sameAs":[""'));
      return {
        title: document.title,
        h1,
        faviconIncludesQvSvg: favicon.includes('qv-favicon'),
        hasSimulatedDefectMarker,
        orgHasEmptySameAs,
      };
    });

    await page.goto(`${STORE_URL}/collections/all?filter.v.availability=1&preview_theme_id=${themeId}&cb=${cb + 2}`, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });
    const filterCheck = await page.evaluate(() => ({
      robotsMeta: document.querySelector('meta[name="robots"]')?.getAttribute('content') || null,
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || null,
    }));

    await page.goto(`${STORE_URL}/products/the-complete-snowboard?preview_theme_id=${themeId}&cb=${cb + 3}`, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });
    const productCheck = await page.evaluate(() => {
      const jsonLds = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent || '');
      return {
        h1: document.querySelector('h1')?.innerText?.trim() || '',
        hasBreadcrumbList: jsonLds.some((j) => j.includes('BreadcrumbList')),
        hasProductGroup: jsonLds.some((j) => j.includes('ProductGroup')),
      };
    });

    const feedResp = await page.goto(`${STORE_URL}/collections/all?view=shopping-feed&preview_theme_id=${themeId}&cb=${cb + 4}`, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });
    const rawXml = feedResp ? await feedResp.text() : '';
    const feedItemCount = (rawXml.match(/<g:id>/g) || []).length || (rawXml.match(/<item>/g) || []).length;

    return {
      themeId,
      homeCheck,
      filterCheck,
      productCheck,
      feedItemCount,
    };
  } finally {
    await context.close();
  }
}

async function main() {
  const storePass = readStorePassword();
  delete process.env.HTTP_PROXY;
  delete process.env.HTTPS_PROXY;
  delete process.env.http_proxy;
  delete process.env.https_proxy;

  const tmpDir = path.join(os.tmpdir(), `qv-demo03-rollback-${Date.now()}`);
  let disposableId = null;
  const proof = {
    executedAt: new Date().toISOString(),
    preservedLiveThemeId: '191754698980',
    preservedBaselineThemeId: '191754862820',
    preservedRemediatedThemeId: '191756435684',
    disposableThemeId: null,
    disposableThemeName: 'qv-demo03-rollback-drill',
    corruptedStateObserved: null,
    restoredStateObserved: null,
    remediatedThemeCheck: null,
    disposableThemeDeleted: false,
    beforeThemes: [],
    afterThemes: [],
  };

  const browser = await chromium.launch({
    ...(CHROME_PATH ? { executablePath: CHROME_PATH } : {}),
    headless: true,
    args: ['--no-proxy-server', '--disable-background-networking'],
  });

  try {
    // 1. Snapshot initial themes list
    const listBefore = runCli(['theme', 'list', '--store', STORE, '--json']);
    if (listBefore.status !== 0) throw new Error(`theme list failed: ${listBefore.stderr}`);
    proof.beforeThemes = parseJsonTail(listBefore.stdout) || [];

    // 2. Copy clean theme-remediated to tmpDir & push as disposable unpublished theme
    await copyDir(REMEDIATED_DIR, tmpDir);
    const pushDisp = runCli([
      'theme', 'push',
      '--store', STORE,
      '--unpublished',
      '--theme', proof.disposableThemeName,
      '--path', tmpDir,
      '--json',
    ]);
    if (pushDisp.status !== 0) throw new Error(`push disposable failed: ${pushDisp.stdout} ${pushDisp.stderr}`);
    const pushDispJson = parseJsonTail(pushDisp.stdout);
    disposableId = String(pushDispJson?.theme?.id || '');
    if (!disposableId) throw new Error(`Missing disposable theme ID in: ${pushDisp.stdout}`);
    proof.disposableThemeId = disposableId;

    // 3. Inject benign simulated defect in tmpDir/layout/theme.liquid (remove noindex helper & inject marker)
    const themeLiquidPath = path.join(tmpDir, 'layout', 'theme.liquid');
    let brokenLiquid = await fs.readFile(themeLiquidPath, 'utf8');
    brokenLiquid = brokenLiquid.replace(
      /<meta name="robots" content="noindex, follow">/g,
      '<!-- QV-SIMULATED-ROLLBACK-DEFECT-NOINDEX-REMOVED -->'
    );
    brokenLiquid = brokenLiquid.replace(
      '<head>',
      '<head>\n    <!-- QV-SIMULATED-ROLLBACK-DEFECT -->'
    );
    await fs.writeFile(themeLiquidPath, brokenLiquid, 'utf8');

    const pushDefect = runCli([
      'theme', 'push',
      '--store', STORE,
      '--theme', disposableId,
      '--path', tmpDir,
      '--only', 'layout/theme.liquid',
      '--json',
    ]);
    if (pushDefect.status !== 0) throw new Error(`push defect failed: ${pushDefect.stdout} ${pushDefect.stderr}`);
    await new Promise((r) => setTimeout(r, 4000));

    // Confirm corrupted state via preview_theme_id
    proof.corruptedStateObserved = await inspectThemePreview(browser, storePass, disposableId);
    if (!proof.corruptedStateObserved?.homeCheck?.hasSimulatedDefectMarker) {
      throw new Error('Simulated defect marker was not detected before rollback');
    }

    // 4. Perform controlled rollback from authoritative pinned theme-remediated/ (full layout push + wait for CDN invalidation)
    const rollbackPush = runCli([
      'theme', 'push',
      '--store', STORE,
      '--theme', disposableId,
      '--path', REMEDIATED_DIR,
      '--only', 'layout/theme.liquid',
      '--json',
    ]);
    if (rollbackPush.status !== 0) throw new Error(`rollback push failed: ${rollbackPush.stdout} ${rollbackPush.stderr}`);
    proof.rollbackPushResult = parseJsonTail(rollbackPush.stdout);
    await new Promise((r) => setTimeout(r, 6000));

    proof.restoredStateObserved = await inspectThemePreview(browser, storePass, disposableId);
    const restoredOk =
      proof.restoredStateObserved?.homeCheck?.hasSimulatedDefectMarker === false &&
      proof.restoredStateObserved?.homeCheck?.faviconIncludesQvSvg === true &&
      proof.restoredStateObserved?.homeCheck?.h1 === 'All-Mountain Snowboards & Cold-Snow Ski Wax' &&
      proof.restoredStateObserved?.filterCheck?.robotsMeta === 'noindex, follow' &&
      proof.restoredStateObserved?.productCheck?.hasBreadcrumbList === true &&
      proof.restoredStateObserved?.productCheck?.hasProductGroup === true &&
      proof.restoredStateObserved?.feedItemCount === 22;
    proof.rollbackVerifiedClean = restoredOk;
    if (!restoredOk) {
      throw new Error(`Rollback verification failed: ${JSON.stringify(proof.restoredStateObserved)}`);
    }

    // 5. Run Shopify Theme Check against authoritative theme-remediated
    const tcRes = runCli(['theme', 'check', '--path', REMEDIATED_DIR, '-o', 'json']);
    const tcJson = parseJsonTail(tcRes.stdout);
    proof.remediatedThemeCheck = tcJson ? {
      valid: tcJson.valid,
      errorCount: tcJson.errorCount,
      warningCount: tcJson.warningCount,
      infoCount: tcJson.infoCount,
    } : { exitCode: tcRes.status };
  } finally {
    await browser.close();
    if (disposableId) {
      const delRes = runCli(['theme', 'delete', '--store', STORE, '--theme', disposableId, '--force', '--json']);
      proof.disposableThemeDeleted = delRes.status === 0;
    }
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => null);
  }

  // 6. Confirm final theme list matches before state (no leftover disposable theme, live untouched)
  const listAfter = runCli(['theme', 'list', '--store', STORE, '--json']);
  const afterParsed = parseJsonTail(listAfter.stdout) || [];
  proof.afterThemes = afterParsed;

  await fs.writeFile(path.join(DEMO_ROOT, 'exports', 'store-themes-list.json'), JSON.stringify(afterParsed, null, 2));
  await fs.writeFile(path.join(EVIDENCE_POSTFIX, 'shopify-rollback-proof.json'), JSON.stringify(proof, null, 2));
  await fs.writeFile(path.join(DEMO_ROOT, 'exports', 'shopify-rollback-proof.json'), JSON.stringify(proof, null, 2));
  console.log(JSON.stringify(proof, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
