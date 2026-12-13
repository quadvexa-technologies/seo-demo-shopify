import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PKG || 'playwright');

const DEMO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const CHROME_PATH = process.env.CHROME_PATH || undefined;

function readStorePassword() {
  const p = path.join(process.env.LOCALAPPDATA, 'Quadvexa-Demo-Auth', 'demo03-storepass.txt');
  return fsSync.readFileSync(p, 'utf8').trim();
}

async function getRemediatedThemeId() {
  const raw = await fs.readFile(path.join(DEMO_ROOT, 'exports', 'store-themes-list.json'), 'utf8');
  const data = JSON.parse(raw);
  const themes = Array.isArray(data) ? data : (data.themes || []);
  const target = themes.find((t) => t.name === 'qv-demo03-dawn-remediated-v1');
  if (!target) throw new Error('Could not find qv-demo03-dawn-remediated-v1 in store-themes-list.json');
  return String(target.id);
}

async function main() {
  const argTheme = process.argv.find((a) => a.startsWith('--theme-id='))?.split('=')[1];
  const themeId = argTheme || await getRemediatedThemeId();
  const storePass = readStorePassword();
  const storeUrl = 'https://quadvexa-demo-store.myshopify.com';
  const shotDir = path.join(EVIDENCE_ROOT, 'screenshots');
  const outDir = path.join(EVIDENCE_ROOT, 'post-fix');
  await fs.mkdir(shotDir, { recursive: true });
  await fs.mkdir(outDir, { recursive: true });

  delete process.env.HTTP_PROXY;
  delete process.env.HTTPS_PROXY;
  delete process.env.http_proxy;
  delete process.env.https_proxy;

  const browser = await chromium.launch({
    ...(CHROME_PATH ? { executablePath: CHROME_PATH } : {}),
    headless: true,
    args: ['--no-proxy-server', '--disable-background-networking'],
  });

  const evidence = {
    executedAt: new Date().toISOString(),
    previewThemeId: themeId,
    storeUrl,
    passwordUnlockConfirmed: false,
    privacyBannerAccepted: false,
    variantSelectedUrl: null,
    cartVerified: false,
    checkoutUrlReached: null,
    bogusPaymentSubmitted: false,
    orderConfirmationUrl: null,
    orderNumberText: null,
    notes: [],
  };

  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await context.newPage();

    // 1. Unlock password-protected storefront with preview_theme_id
    await page.goto(`${storeUrl}/?preview_theme_id=${themeId}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    if (/\/password/i.test(page.url())) {
      const passInput = page.locator('input[type="password"][name="password"], input#Password').first();
      await passInput.fill(storePass);
      const enterBtn = page.locator('button[type="submit"], input[type="submit"]').first();
      await Promise.all([
        page.waitForURL((u) => !/\/password/i.test(u.href), { timeout: 30000 }),
        enterBtn.click(),
      ]);
      // Ensure preview_theme_id cookie applies cleanly
      await page.goto(`${storeUrl}/?preview_theme_id=${themeId}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    }
    evidence.passwordUnlockConfirmed = !/\/password/i.test(page.url());
    await page.waitForTimeout(1500);

    // 1b. Verify live HTTPS preview tags (proving proxy stripping only happened under http://127.0.0.1:9292)
    evidence.livePreviewTagCheck = {};
    for (const [key, route] of [
      ['home', '/'],
      ['productComplete', '/products/the-complete-snowboard'],
      ['buyingGuide', '/pages/alpine-buying-guide'],
    ]) {
      await page.goto(`${storeUrl}${route}${route.includes('?') ? '&' : '?'}preview_theme_id=${themeId}`, {
        waitUntil: 'domcontentloaded',
        timeout: 45000,
      });
      await page.waitForTimeout(600);
      evidence.livePreviewTagCheck[key] = await page.evaluate(() => {
        const can = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || null;
        const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || null;
        const ogUrl = document.querySelector('meta[property="og:url"]')?.getAttribute('content') || null;
        const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || null;
        const h1 = document.querySelector('h1')?.innerText?.trim() || null;
        return {
          title: document.title,
          canonical: can,
          ogUrl,
          ogImage: ogImg,
          ogImageIsHttps: Boolean(ogImg && ogImg.startsWith('https://')),
          descriptionLength: desc ? desc.length : 0,
          h1,
        };
      });
    }

    // Accept cookie banner if present
    const acceptBtn = page.locator('#shopify-pc__banner__btn-accept, button:has-text("Accept")').first();
    if (await acceptBtn.isVisible().catch(() => false)) {
      await acceptBtn.click();
      evidence.privacyBannerAccepted = true;
      await page.waitForTimeout(600);
    }

    // 2. Navigate to The Complete Snowboard -> select Dawn variant -> add to cart
    await page.goto(`${storeUrl}/products/the-complete-snowboard?preview_theme_id=${themeId}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1000);
    const dawnInput = page.locator('input[type="radio"][value="Dawn"]').first();
    if (await dawnInput.count()) {
      const inputId = await dawnInput.getAttribute('id');
      if (inputId) {
        await page.locator(`label[for="${inputId}"]`).first().click();
        await page.waitForTimeout(1600);
      }
    }
    evidence.variantSelectedUrl = page.url();

    const addBtn = page.locator('button[name="add"], button.product-form__submit').first();
    await addBtn.click();
    await page.waitForTimeout(2200);

    await page.goto(`${storeUrl}/cart`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(1000);
    const cartData = await page.evaluate(async () => (await fetch('/cart.js')).json());
    evidence.cartVerified = (cartData?.item_count ?? 0) > 0;
    evidence.cartItems = (cartData?.items || []).map((i) => ({
      title: i.title,
      variantTitle: i.variant_title,
      quantity: i.quantity,
      linePrice: i.final_line_price,
    }));

    // 3. Proceed to Checkout using visible cart page button (skipping hidden drawer #CartDrawer-Checkout)
    const checkoutBtn = page.locator('#main-cart-footer button[name="checkout"], #checkout:visible, button[name="checkout"]:visible').first();
    await checkoutBtn.scrollIntoViewIfNeeded();
    await Promise.all([
      page.waitForURL(/checkouts|\/cn\//i, { timeout: 45000 }),
      checkoutBtn.click(),
    ]);
    await page.waitForTimeout(3500);
    evidence.checkoutUrlReached = page.url().split('?')[0];

    // Fill synthetic checkout details
    const emailInput = page.locator('input[name="email"], input#email').first();
    await emailInput.waitFor({ state: 'visible', timeout: 25000 });
    await emailInput.fill('demo-test-buyer@example.invalid');

    const fillIfVisible = async (selector, val) => {
      const loc = page.locator(selector).first();
      if (await loc.isVisible().catch(() => false)) {
        await loc.fill(val);
      }
    };

    const selectIfVisible = async (selector, val) => {
      const loc = page.locator(selector).first();
      if (await loc.isVisible().catch(() => false)) {
        await loc.selectOption(val).catch(() => null);
      }
    };

    await fillIfVisible('input[name="firstName"]', 'Aarav');
    await fillIfVisible('input[name="lastName"]', 'DemoTest');
    await fillIfVisible('input[name="address1"]', '100 Sample Alpine Test Road');
    await fillIfVisible('input[name="city"]', 'Bengaluru');
    await selectIfVisible('select[name="zone"]', 'KA');
    await fillIfVisible('input[name="postalCode"]', '560001');
    await fillIfVisible('input[name="phone"]', '9876543210');
    await page.waitForTimeout(2000);

    await page.screenshot({ path: path.join(shotDir, 'post-fix-checkout-desktop.png'), fullPage: false });

    // Fill Bogus Test Gateway card iframe fields (`number=1`, `expiry=12/30`, `verification_value=123`) using parent iframe id/title
    const fillCardIframe = async (pattern, value) => {
      for (const fr of page.frames()) {
        const frameEl = await fr.frameElement().catch(() => null);
        if (!frameEl) continue;
        const meta = `${(await frameEl.getAttribute('id').catch(() => '')) || ''} ${(await frameEl.getAttribute('title').catch(() => '')) || ''} ${(await frameEl.getAttribute('name').catch(() => '')) || ''}`;
        if (pattern.test(meta)) {
          const inp = fr.locator('input:not([type="hidden"]):not([data-honeypot-field]):not(.visually-hidden):not([aria-hidden="true"]):not([tabindex="-1"])').first();
          await inp.waitFor({ state: 'visible', timeout: 10000 });
          await inp.click();
          await inp.fill('');
          await inp.pressSequentially(value, { delay: 45 });
          return { matched: true, meta: meta.trim() };
        }
      }
      return { matched: false };
    };

    const cardResults = {
      number: await fillCardIframe(/card-fields-number|Card number/i, '1'),
      expiry: await fillCardIframe(/card-fields-expiry|Expiration date/i, '1230'),
      cvv: await fillCardIframe(/card-fields-verification_value|Security code/i, '123'),
    };
    const nameInput = page.locator('input[name="name"][placeholder*="Name" i], input[aria-label*="Name on card" i]').first();
    if (await nameInput.isVisible().catch(() => false)) {
      await nameInput.fill('Bogus Gateway');
    } else {
      cardResults.name = await fillCardIframe(/card-fields-name|Name on card/i, 'Bogus Gateway');
    }
    evidence.cardFrameResults = cardResults;
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(shotDir, 'post-fix-checkout-desktop.png'), fullPage: false });

    // Click Pay now
    const payBtn = page.locator('button#checkout-pay-button, button:has-text("Pay now")').first();
    await payBtn.click();
    evidence.bogusPaymentSubmitted = true;

    await page.waitForURL(/thank[_-]you|orders\//i, { timeout: 60000 }).catch(() => null);
    await page.waitForTimeout(3000);
    evidence.orderConfirmationUrl = page.url().split('?')[0];
    const bodyText = await page.locator('body').innerText().catch(() => '');
    const confMatch = bodyText.match(/Confirmation\s*#[A-Z0-9-]+|Order\s*#\d+/i);
    evidence.orderNumberText = confMatch ? confMatch[0] : (bodyText.includes('Thank you') ? 'Thank you confirmation rendered' : null);
    evidence.thankYouConfirmed = /thank[_-]you/i.test(page.url()) || /Your order is confirmed|Thank you,/i.test(bodyText);

    await page.screenshot({ path: path.join(shotDir, 'post-fix-order-confirmation-desktop.png'), fullPage: false });
  } finally {
    await browser.close();
  }

  await fs.writeFile(path.join(outDir, 'live-checkout-e2e.json'), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
