import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '..');
const SHOTS_DIR = path.join(ROOT, 'review-screenshots');
const CONFIG_PATH = path.join(ROOT, 'data', 'config.json');
const PORT = 8799;
const BASE = `http://127.0.0.1:${PORT}`;

fs.mkdirSync(SHOTS_DIR, { recursive: true });
const originalConfig = fs.existsSync(CONFIG_PATH) ? fs.readFileSync(CONFIG_PATH, 'utf8') : null;

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return true;
    } catch { /* wait */ }
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('Server did not become healthy in time');
}

function findChrome() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return candidates.find(p => fs.existsSync(p));
}

async function auditPage(page, label) {
  const res = await page.evaluate(async () => {
    await document.fonts.ready;
    const neveraLoaded = document.fonts.check('16px Nevera');
    const wp = document.getElementById('wpImg');
    const wpOk = wp ? (wp.complete && wp.naturalWidth > 0) : false;
    const card = document.querySelector('.glass-card');
    const cs = card ? getComputedStyle(card) : null;
    const blur = cs ? (cs.backdropFilter || cs.webkitBackdropFilter || '') : '';
    const horizOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const text = document.body.innerText || '';
    const hasEmoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text);
    return { neveraLoaded, wpOk, blur, horizOverflow, hasEmoji };
  });
  console.log(`[audit:${label}]`, JSON.stringify(res));
  if (!res.neveraLoaded) throw new Error(`[${label}] Nevera font not loaded!`);
  if (!res.wpOk) throw new Error(`[${label}] Wallpaper failed to load!`);
  if (!res.blur.includes('blur(')) throw new Error(`[${label}] Glass backdrop-filter blur missing: ${res.blur}`);
  if (res.horizOverflow) throw new Error(`[${label}] Horizontal overflow detected!`);
  if (res.hasEmoji) throw new Error(`[${label}] Emoji character found in UI text!`);
}

async function main() {
  const serverProc = spawn(process.execPath, ['src/server/index.mjs'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const errors = [];
  let browser;
  try {
    await waitForHealth();
    console.log('[api] Health OK');

    // Verify API catalog counts
    const cat = await (await fetch(`${BASE}/api/catalog`)).json();
    console.log(`[api] Catalog: ${cat.themes.length} themes, ${cat.wallpapers.length} wallpapers, ${cat.templates.length} templates, ${cat.widgets.length} widgets, ${cat.languages.length} languages`);
    if (cat.themes.length !== 10) throw new Error(`Expected 10 themes, got ${cat.themes.length}`);
    if (cat.wallpapers.length < 10) throw new Error(`Expected >=10 wallpapers, got ${cat.wallpapers.length}`);
    if (cat.templates.length !== 30) throw new Error(`Expected 30 templates, got ${cat.templates.length}`);
    if (cat.widgets.length !== 148) throw new Error(`Expected 148 widgets, got ${cat.widgets.length}`);
    if (cat.languages.length !== 13) throw new Error(`Expected 13 languages, got ${cat.languages.length}`);

    const chromePath = findChrome();
    if (!chromePath) throw new Error('Chrome/Edge executable not found');
    browser = await chromium.launch({ executablePath: chromePath, headless: true });

    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`); });
    page.on('response', res => { if (res.status() >= 400) errors.push(`HTTP ${res.status()} ${res.url()}`); });

    // 1. Landscape Home (Cosmic Violet + Astronaut Purple)
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.w-slot');
    await page.waitForTimeout(600);
    await auditPage(page, 'landscape-cosmic');
    await page.screenshot({ path: path.join(SHOTS_DIR, '01-panel-landscape-cosmic.png') });

    // 2. System Page & Touch Deck Page
    await page.click('[data-go-page="1"]');
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS_DIR, '05-panel-system-page.png') });

    await page.click('[data-go-page="3"]');
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS_DIR, '06-panel-deck-page.png') });

    // Back to Home & open Theme Modal
    await page.click('[data-go-page="0"]');
    await page.waitForTimeout(800);
    await page.click('#openThemeBtn');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, '07-panel-theme-modal.png') });

    // 3. Switch to Kyoto Sunset Glass (Japanese Theme Wallpaper)
    await page.click('[data-theme-id="kyoto-sunset"]');
    await page.waitForTimeout(400);
    await page.click('#themeModal [data-close-modal]');
    await page.waitForTimeout(1600);
    await auditPage(page, 'landscape-kyoto');
    await page.screenshot({ path: path.join(SHOTS_DIR, '03-panel-landscape-kyoto.png') });

    // 4. Switch to Arctic Frost Light Glass
    await page.click('#openThemeBtn');
    await page.waitForTimeout(250);
    await page.click('[data-theme-id="arctic-frost"]');
    await page.waitForTimeout(400);
    await page.click('#themeModal [data-close-modal]');
    await page.waitForTimeout(1600);
    await auditPage(page, 'landscape-arctic-light');
    await page.screenshot({ path: path.join(SHOTS_DIR, '04-panel-landscape-arctic-light.png') });

    // 4b. Verify all 4 custom uploaded wallpaper themes
    for (const [id, file] of [
      ['spider-crimson', '10-theme-spider-crimson.png'],
      ['bleach-crimson', '11-theme-bleach-crimson.png'],
      ['kame-island', '12-theme-kame-island.png'],
      ['vice-neon', '13-theme-vice-neon.png']
    ]) {
      await page.click('#openThemeBtn');
      await page.waitForTimeout(200);
      await page.click(`[data-theme-id="${id}"]`);
      await page.waitForTimeout(400);
      await page.click('#themeModal [data-close-modal]');
      await page.waitForTimeout(1600);
      await auditPage(page, `landscape-${id}`);
      await page.screenshot({ path: path.join(SHOTS_DIR, file) });
    }

    // 5. Switch back to Cosmic Violet & test Portrait Phone (390x844)
    await page.click('#openThemeBtn');
    await page.waitForTimeout(200);
    await page.click('[data-theme-id="cosmic-violet"]');
    await page.waitForTimeout(400);
    await page.click('#themeModal [data-close-modal]');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1600);
    await auditPage(page, 'portrait-cosmic');
    await page.screenshot({ path: path.join(SHOTS_DIR, '02-panel-portrait-cosmic.png') });

    // 6. Desktop Studio (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/studio`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await auditPage(page, 'studio-desktop');
    await page.screenshot({ path: path.join(SHOTS_DIR, '08-studio-desktop.png') });

    // Studio Connect Tab (Wi-Fi QR + USB ADB)
    await page.click('[data-tab="connect"]');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS_DIR, '09-studio-connect-qr.png') });

    if (errors.length) {
      throw new Error(`Browser errors encountered:\n${errors.join('\n')}`);
    }
    console.log('[verify] ALL AUTOMATED CHECKS PASSED!');
  } finally {
    if (browser) await browser.close();
    serverProc.kill();
    if (originalConfig !== null) {
      fs.writeFileSync(CONFIG_PATH, originalConfig, 'utf8');
    }
  }
}

main().catch(err => {
  console.error('[verify FAILED]', err);
  process.exit(1);
});
