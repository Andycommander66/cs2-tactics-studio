import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

function resolveChromeExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(localAppData, 'ms-playwright', 'chromium-1259', 'chrome-win64', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  const pwExec = chromium.executablePath();
  if (pwExec && fs.existsSync(pwExec)) return pwExec;
  return undefined;
}

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8000';
const APP_URL = `${BASE_URL}/apps/cs2-tactics/index.html`;
const QA_DIR = process.env.QA_DIR || path.resolve(process.cwd(), 'tmp-qa');

fs.mkdirSync(QA_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function waitForCanvasReady(page, timeoutMs = 15000) {
  await page.waitForFunction(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return false;
    const r = canvas.getBoundingClientRect();
    return r.width > 300 && r.height > 300;
  }, { timeout: timeoutMs });
  await page.waitForTimeout(450);
}

async function inspectBottomHalfHasPixels(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: 'no 2d ctx' };
    const w = canvas.width;
    const h = canvas.height;
    const startY = Math.floor(h * 0.58);
    const sampleH = Math.max(10, Math.floor(h * 0.35));
    const data = ctx.getImageData(0, startY, w, sampleH).data;
    let nonUniform = 0;
    let maxLuma = 0;
    let minLuma = 255;
    for (let i = 0; i < data.length; i += 64) {
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (luma > maxLuma) maxLuma = luma;
      if (luma < minLuma) minLuma = luma;
      if (luma > 18) nonUniform++;
    }
    return {
      ok: maxLuma - minLuma > 15 && nonUniform > 20,
      w,
      h,
      nonUniform,
      lumaRange: Math.round(maxLuma - minLuma),
    };
  });
}

async function selectBySubstr(page, selectLocator, substr) {
  const value = await selectLocator.evaluate((el, target) => {
    const opts = Array.from(el.options);
    const match = opts.find(
      (o) =>
        o.value.toLowerCase().includes(target.toLowerCase()) ||
        o.textContent.toLowerCase().includes(target.toLowerCase())
    );
    return match ? match.value : null;
  }, substr);
  assert(value !== null, `Could not find <option> matching "${substr}" in select`);
  await selectLocator.selectOption(value);
  await page.waitForTimeout(450);
  return value;
}

async function ensureMapStyle(page, desiredStyle) {
  const btn = page.getByTestId('map-style-btn');
  await btn.waitFor({ state: 'visible', timeout: 10000 });
  const getStyle = async () => {
    const txt = (await btn.innerText()).toLowerCase();
    const title = ((await btn.getAttribute('title')) || '').toLowerCase();
    const dataStyle = ((await btn.getAttribute('data-style')) || '').toLowerCase();
    if (dataStyle === 'vector' || txt.includes('矢量') || title.includes('vector')) return 'vector';
    if (dataStyle === 'official' || txt.includes('官方') || txt.includes('拟真') || title.includes('official')) return 'official';
    return txt;
  };
  const current = await getStyle();
  // Note: button text might show current style OR next toggle label; track via data attribute or inspect canvas / click once if mismatched.
  const ariaPressed = await btn.getAttribute('aria-pressed');
  if (desiredStyle === 'vector') {
    if (ariaPressed === 'false' || (ariaPressed === null && current !== 'vector')) {
      await btn.click();
      await page.waitForTimeout(350);
    }
  } else {
    if (ariaPressed === 'true' || (ariaPressed === null && current !== 'official')) {
      await btn.click();
      await page.waitForTimeout(350);
    }
  }
}

async function run() {
  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];
  const externalForbiddenRequests = [];
  const studioGzRequests = [];

  const attachErrorGuards = (page, label) => {
    page.on('request', (req) => {
      const url = req.url();
      if (/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net/i.test(url)) {
        externalForbiddenRequests.push(`[${label}] external request: ${url}`);
      }
      if (label === 'Studio' && /\.cstec\.json\.gz(\?|$)/i.test(url)) {
        studioGzRequests.push(url);
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        const locUrl = msg.location()?.url || '';
        if (locUrl.startsWith('https://api.github.com/')) return;
        if (text.includes('127.0.0.1:8000') || !text.includes('ERR_BLOCKED_BY_ORB')) {
          consoleErrors.push(`[${label}] console.error: ${text} ${locUrl}`);
        }
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(`[${label}] pageerror: ${err.message}`);
    });
    page.on('response', (res) => {
      const url = res.url();
      if (url.startsWith(BASE_URL) && res.status() >= 400) {
        httpErrors.push(`[${label}] HTTP ${res.status()} ${url}`);
      }
    });
  };

  const execPath = resolveChromeExecutable();
  const browser = await chromium.launch({
    ...(execPath ? { executablePath: execPath } : { channel: 'msedge' }),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  });

  try {
    // =========================================================================
    // PART 1: Direct CS2 Tactical Studio App (Replay + Vector + Strat Board)
    // =========================================================================
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    attachErrorGuards(page, 'Studio');

    await page.goto(APP_URL, { waitUntil: 'load' });
    await waitForCanvasReady(page);
    await page.waitForTimeout(300);
    console.log('Initial Studio .cstec.json.gz requests:', studioGzRequests.length);
    assert(
      studioGzRequests.length <= 1,
      `Expected on-demand lazy demo catalog (<=1 .gz fetch on boot), got ${studioGzRequests.length}: ${studioGzRequests.join(', ')}`
    );

    // Discover UI selects & testids
    const domInfo = await page.evaluate(() => {
      const selects = Array.from(document.querySelectorAll('select')).map((s, idx) => ({
        idx,
        testId: s.getAttribute('data-testid') || '',
        ariaLabel: s.getAttribute('aria-label') || '',
        options: Array.from(s.options).map((o) => ({ value: o.value, text: o.textContent.trim() })),
      }));
      const testIds = Array.from(document.querySelectorAll('[data-testid]')).map((el) =>
        el.getAttribute('data-testid')
      );
      const btns = Array.from(document.querySelectorAll('button')).map((b) => ({
        text: b.textContent.trim(),
        testId: b.getAttribute('data-testid') || '',
      }));
      return { selects, testIds, btns };
    });
    console.log('DOM selects:', JSON.stringify(domInfo.selects, null, 2));

    // Helper to find select matching a known option substring
    const findSelectByOption = async (substr) => {
      const selects = page.locator('select');
      const count = await selects.count();
      for (let i = 0; i < count; i++) {
        const s = selects.nth(i);
        const hit = await s.evaluate(
          (el, t) => Array.from(el.options).some((o) => o.value.toLowerCase().includes(t) || o.textContent.toLowerCase().includes(t)),
          substr.toLowerCase()
        );
        if (hit) return s;
      }
      throw new Error(`No <select> contains option matching "${substr}"`);
    };

    // 1.1 Inferno Official Radar & bottom-half pixel check
    const gzCountBeforeSelect = studioGzRequests.length;
    const demoSelect = await findSelectByOption('inferno');
    await selectBySubstr(page, demoSelect, 'inferno');
    await page.waitForFunction(() => !document.querySelector('[data-testid="demo-loading-spinner"]'), { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(600);
    await waitForCanvasReady(page);
    assert(
      studioGzRequests.length > gzCountBeforeSelect,
      `Expected selecting Inferno in catalog to trigger on-demand .cstec.json.gz fetch`
    );
    const infernoPixels = await inspectBottomHalfHasPixels(page);
    console.log('Inferno bottom-half canvas check:', infernoPixels);
    assert(infernoPixels.ok, `Inferno canvas bottom half appears empty/truncated: ${JSON.stringify(infernoPixels)}`);
    await page.screenshot({ path: path.join(QA_DIR, '01_inferno_official.png') });
    console.log('Saved 01_inferno_official.png');

    // 1.2 Inferno Vector
    await page.getByTestId('map-style-btn').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(QA_DIR, '02_inferno_vector.png') });
    console.log('Saved 02_inferno_vector.png');

    // 1.3 Anubis Pro Match clean load in Vector mode
    await selectBySubstr(page, demoSelect, 'anubis');
    await waitForCanvasReady(page);
    const anubisPixels = await inspectBottomHalfHasPixels(page);
    console.log('Anubis canvas check:', anubisPixels);
    assert(anubisPixels.ok, `Anubis canvas render invalid: ${JSON.stringify(anubisPixels)}`);
    await page.screenshot({ path: path.join(QA_DIR, '22_anubis_vector.png') });
    console.log('Saved 22_anubis_vector.png');

    // Switch to Strat Board (still in Vector style so we capture Mirage / Dust2 / Vertigo vectors cleanly)
    const stratModeBtn = page.locator('button').filter({ hasText: /战术沙盘|战术板|Strat/ }).first();
    await stratModeBtn.click();
    await page.waitForTimeout(450);

    // Ensure map selector in Strat mode works for Mirage, Dust2, Vertigo vector screenshots
    const mapSelect = await findSelectByOption('mirage');
    await selectBySubstr(page, mapSelect, 'mirage');
    await waitForCanvasReady(page);
    await page.screenshot({ path: path.join(QA_DIR, '03_mirage_vector.png') });
    console.log('Saved 03_mirage_vector.png');

    await selectBySubstr(page, mapSelect, 'dust2');
    await waitForCanvasReady(page);
    await page.screenshot({ path: path.join(QA_DIR, '04_dust2_vector.png') });
    console.log('Saved 04_dust2_vector.png');

    await selectBySubstr(page, mapSelect, 'vertigo');
    await waitForCanvasReady(page);
    await page.screenshot({ path: path.join(QA_DIR, '05_vertigo_vector.png') });
    console.log('Saved 05_vertigo_vector.png');

    // Toggle back to Official radar for clear Strat Board corridor visuals
    await page.getByTestId('map-style-btn').click();
    await page.waitForTimeout(400);

    // 1.4 Hover tooltips on Strat Board & TopBar
    const smokeTool = page.getByTestId('tool-util-smoke');
    await smokeTool.hover();
    await page.waitForTimeout(200);
    const tooltip = page.getByTestId('tactical-tooltip');
    await tooltip.waitFor({ state: 'visible', timeout: 3000 });
    const smokeTipText = await tooltip.innerText();
    console.log('Smoke tool tooltip:', smokeTipText.replace(/\n+/g, ' | '));
    assert(smokeTipText.length > 4, 'Smoke tool tooltip should have descriptive text');
    await page.screenshot({ path: path.join(QA_DIR, '06_strat_tooltip.png') });
    console.log('Saved 06_strat_tooltip.png');

    // Also hover map-style-btn and verify shortcut M appears
    await page.getByTestId('map-style-btn').hover();
    await page.waitForTimeout(200);
    await tooltip.waitFor({ state: 'visible', timeout: 3000 });
    const styleTipText = await tooltip.innerText();
    console.log('Map style tooltip:', styleTipText.replace(/\n+/g, ' | '));
    assert(styleTipText.includes('M'), `Expected shortcut M in map-style-btn tooltip, got: ${styleTipText}`);
    // Move mouse away to dismiss tooltip before next screenshots
    await page.mouse.move(10, 10);
    await page.waitForTimeout(150);

    // 1.5 Load dust2-b-rush-exec, scrub to t=3.0s, verify corridors
    const stratSelect = await findSelectByOption('dust2-b-rush-exec');
    await selectBySubstr(page, stratSelect, 'dust2-b-rush-exec');
    await waitForCanvasReady(page);

    // Scrub strat timeline to ~3.0s by advancing real-time playback at 2x
    const timeline = page.getByTestId('strat-timeline');
    await timeline.waitFor({ state: 'visible', timeout: 5000 });
    const speed2x = timeline.locator('button', { hasText: '2x' }).first();
    if ((await speed2x.count()) > 0) await speed2x.click();
    await page.keyboard.press('Space');
    await page.waitForTimeout(1650);
    await page.keyboard.press('Space');
    const speed1x = timeline.locator('button', { hasText: '1x' }).first();
    if ((await speed1x.count()) > 0) await speed1x.click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(QA_DIR, '07_strat_dust2_corridors.png') });
    console.log('Saved 07_strat_dust2_corridors.png');

    // 1.6 Load vertigo-a-ramp-exec
    await selectBySubstr(page, stratSelect, 'vertigo-a-ramp-exec');
    await waitForCanvasReady(page);

    // 1.7 Waypoint tool (W) + live corridor preview across walls
    await page.getByTestId('tool-waypoint').click();
    await page.waitForTimeout(250);
    const pill = page.getByTestId('active-tool-pill');
    await pill.waitFor({ state: 'visible', timeout: 3000 });
    console.log('Active tool pill:', await pill.innerText());

    // Select first actor if not already active via right-side inspector/actor chip or click canvas
    const actorBtns = page.locator('[data-testid^="actor-"], button').filter({ hasText: /1号位|Entry|T1|P1/ });
    if ((await actorBtns.count()) > 0) {
      await actorBtns.first().click();
      await page.waitForTimeout(200);
    }
    const canvas = page.locator('canvas').first();
    const cBox = await canvas.boundingBox();
    assert(cBox !== null, 'Canvas bounding box missing');
    // Hover target on Upper panel around A Ramp / Heaven
    await page.mouse.move(cBox.x + cBox.width * 0.34, cBox.y + cBox.height * 0.56);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(QA_DIR, '08_strat_waypoint_preview.png') });
    console.log('Saved 08_strat_waypoint_preview.png');

    // Reset back to Select tool
    await page.getByTestId('tool-select').click();
    await page.waitForTimeout(200);

    // 1.8 Inspector controls: toggle-autonav, recalibrate-timings-btn, add-actor-t
    const autoNavBtn = page.getByTestId('toggle-autonav');
    await autoNavBtn.waitFor({ state: 'visible', timeout: 5000 });
    await autoNavBtn.click();
    await page.waitForTimeout(200);
    await autoNavBtn.click(); // restore ON
    await page.waitForTimeout(200);

    const recalBtn = page.getByTestId('recalibrate-timings-btn');
    await recalBtn.waitFor({ state: 'visible', timeout: 5000 });
    await recalBtn.click();
    await page.waitForTimeout(250);

    const addTBtn = page.getByTestId('add-actor-t');
    await addTBtn.waitFor({ state: 'visible', timeout: 5000 });
    assert(await addTBtn.isDisabled(), 'A full five-player team must not reuse the first T slot');
    await page.getByTestId('add-actor-ct').click();
    await page.getByTestId('new-strat-btn').click();
    await page.getByTestId('setup-empty').click();
    await page.getByTestId('create-board').click();
    await addTBtn.click();
    assert(await page.locator('.review-controls button').count() === 0, 'First addition exits empty-board mode');
    await page.waitForTimeout(250);

    // =========================================================================
    // PART 1B: Round 12 Upgrades — CS2 Icons, Broadcast TeamHud, Fire Spread, HE Smoke-Break, Real Trajectories
    // =========================================================================
    const replayModeBtn = page.locator('button').filter({ hasText: /2D 复盘|Replay/ }).first();
    await replayModeBtn.click();
    await page.waitForTimeout(450);

    await selectBySubstr(page, demoSelect, 'mirage-pro-showcase');
    await waitForCanvasReady(page);

    const ctHud = page.getByTestId('team-hud-ct');
    const tHud = page.getByTestId('team-hud-t');
    await ctHud.waitFor({ state: 'visible', timeout: 5000 });
    await tHud.waitFor({ state: 'visible', timeout: 5000 });
    const hudIconCount = (await ctHud.locator('[role="img"]').count()) + (await tHud.locator('[role="img"]').count());
    console.log('Rendered official CS2 SVG mask icons in CT+T TeamHud:', hudIconCount);
    assert(hudIconCount >= 15, `Expected >= 15 CS2 SVG icons across CT/T side panels, got ${hudIconCount}`);

    const scrubber = page.getByTestId('replay-scrubber');
    await scrubber.waitFor({ state: 'visible', timeout: 5000 });
    const scBox = await scrubber.boundingBox();
    assert(scBox !== null, 'Replay scrubber bounding box missing');

    // 12: Mirage R1 t ≈ 8.4s -> Incendiary corridor spread + multi-bounce smokes in flight
    await page.mouse.click(scBox.x + scBox.width * 0.233, scBox.y + scBox.height * 0.5);
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(QA_DIR, '12_mirage_fire_spread_flight.png') });
    console.log('Saved 12_mirage_fire_spread_flight.png');

    // 13: Mirage R1 t ≈ 15.5s -> HE Smoke-Break ("炸烟") hole in Stairs smoke + Under-palace molotov + inSmoke badges
    await page.mouse.click(scBox.x + scBox.width * 0.378, scBox.y + scBox.height * 0.5);
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(QA_DIR, '13_mirage_he_smoke_break.png') });
    console.log('Saved 13_mirage_he_smoke_break.png');

    // 14: Mirage R1 t ≈ 18.0s -> Killfeed official deathnotice SVGs (through-smoke, flash-assist, headshot) + TeamHud
    await page.mouse.click(scBox.x + scBox.width * 0.429, scBox.y + scBox.height * 0.5);
    await page.waitForTimeout(550);
    const kfList = page.getByTestId('killfeed-list');
    await kfList.waitFor({ state: 'visible', timeout: 5000 });
    await page.screenshot({ path: path.join(QA_DIR, '14_mirage_killfeed_hud.png') });
    console.log('Saved 14_mirage_killfeed_hud.png');

    // 15: Dust2 Real Match R3 mid-round -> Real .dem multi-bounce trajectories & real loadout/equip HUD
    await selectBySubstr(page, demoSelect, 'dust2-real-match');
    await waitForCanvasReady(page);
    const r3Btn = page.locator('footer button', { hasText: 'R3' }).first();
    if ((await r3Btn.count()) > 0) {
      await r3Btn.click();
      await page.waitForTimeout(350);
    }
    const scBox2 = await scrubber.boundingBox();
    assert(scBox2 !== null, 'Scrubber box missing on Dust2');
    await page.mouse.click(scBox2.x + scBox2.width * 0.44, scBox2.y + scBox2.height * 0.5);
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(QA_DIR, '15_dust2_real_hud.png') });
    console.log('Saved 15_dust2_real_hud.png');

    // 16: 1366x768 Studio viewport overflow check with expanded TeamHud side panels
    await page.setViewportSize({ width: 1366, height: 768 });
    await selectBySubstr(page, demoSelect, 'mirage-pro-showcase');
    await waitForCanvasReady(page);
    const scBox3 = await scrubber.boundingBox();
    if (scBox3) {
      await page.mouse.click(scBox3.x + scBox3.width * 0.378, scBox3.y + scBox3.height * 0.5);
      await page.waitForTimeout(450);
    }
    const studio1366 = await page.evaluate(() => {
      const hdr = document.querySelector('header');
      const ctHud = document.querySelector('[data-testid="team-hud-ct"]');
      const tHud = document.querySelector('[data-testid="team-hud-t"]');
      const canvas = document.querySelector('canvas');
      return {
        docScrollW: document.documentElement.scrollWidth,
        docClientW: document.documentElement.clientWidth,
        hdrScrollW: hdr ? hdr.scrollWidth : 0,
        hdrClientW: hdr ? hdr.clientWidth : 0,
        ctHudW: ctHud ? Math.round(ctHud.getBoundingClientRect().width) : 0,
        tHudW: tHud ? Math.round(tHud.getBoundingClientRect().width) : 0,
        canvasW: canvas ? Math.round(canvas.getBoundingClientRect().width) : 0,
      };
    });
    console.log('1366x768 Studio layout:', studio1366);
    assert(studio1366.docScrollW <= 1366, `Studio horizontal overflow at 1366x768: ${JSON.stringify(studio1366)}`);
    assert(studio1366.hdrScrollW <= studio1366.hdrClientW + 1, `Studio header overflow at 1366x768: ${JSON.stringify(studio1366)}`);
    assert(
      studio1366.ctHudW <= 212 && studio1366.tHudW <= 212 && studio1366.canvasW >= 900,
      `Expected slim side panels (<=212px) and prominent center map (>=900px) at 1366x768: ${JSON.stringify(studio1366)}`
    );
    await page.screenshot({ path: path.join(QA_DIR, '16_studio_1366_hud.png') });
    await page.screenshot({ path: path.join(QA_DIR, '23_studio_1366_nonfs.png') });
    console.log('Saved 16_studio_1366_hud.png & 23_studio_1366_nonfs.png');

    // 17: 1920x1080 Direct Studio Fullscreen Ergonomics (simulated fullscreen state check)
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.evaluate(() => document.documentElement.setAttribute('data-fullscreen', '1'));
    await page.waitForTimeout(350);
    const fsMetrics = await page.evaluate(() => {
      const hdr = document.querySelector('header');
      const playBtn = document.querySelector('[data-testid="replay-play-btn"]');
      const mapBtn = document.querySelector('[data-testid="map-style-btn"]');
      return {
        hdrH: hdr ? Math.round(hdr.getBoundingClientRect().height) : 0,
        playW: playBtn ? Math.round(playBtn.getBoundingClientRect().width) : 0,
        mapBtnH: mapBtn ? Math.round(mapBtn.getBoundingClientRect().height) : 0,
        hdrScrollW: hdr ? hdr.scrollWidth : 0,
        hdrClientW: hdr ? hdr.clientWidth : 0,
      };
    });
    console.log('1920x1080 Fullscreen ergonomic metrics:', fsMetrics);
    assert(fsMetrics.hdrH >= 52, `Expected fullscreen TopBar >= 52px, got ${fsMetrics.hdrH}`);
    assert(fsMetrics.playW >= 38, `Expected fullscreen Play button >= 38px, got ${fsMetrics.playW}`);
    assert(fsMetrics.mapBtnH >= 36, `Expected fullscreen TopBar buttons >= 36px, got ${fsMetrics.mapBtnH}`);
    assert(fsMetrics.hdrScrollW <= fsMetrics.hdrClientW + 1, `Fullscreen header overflow: ${JSON.stringify(fsMetrics)}`);
    await page.screenshot({ path: path.join(QA_DIR, '17_fullscreen_1920_ergonomics.png') });
    console.log('Saved 17_fullscreen_1920_ergonomics.png');

    await context.close();

    // =========================================================================
    // PART 2: MkDocs CS2 Tab, Sidebar, Chapter Switcher & 1366x768 Checks
    // =========================================================================
    const mkContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const mkPage = await mkContext.newPage();
    attachErrorGuards(mkPage, 'MkDocs');

    await mkPage.goto(`${BASE_URL}/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(500);

    // 19: Redesigned Minimalist Home Light Warm Stone + 3D Hero + Usage Steps + 9-Map Rail
    await mkPage.waitForTimeout(450);
    const homeStats = await mkPage.evaluate(() => ({
      scheme: document.body.getAttribute('data-md-color-scheme'),
      brokenImgs: Array.from(document.querySelectorAll('img')).filter((img) => {
        const s = getComputedStyle(img);
        if (s.display === 'none') return false;
        return !img.complete || img.naturalWidth === 0;
      }).map((img) => img.src),
      hasScrollProg: Boolean(document.getElementById('cs2-scroll-progress')),
      hasGuide: Boolean(document.querySelector('.studio-landing a[href*="tool=guide"]')),
      stepCards: document.querySelectorAll('.launch-item').length,
      hCards: document.querySelectorAll('.cs2-hcard').length,
    }));
    console.log('MkDocs Home DOM & motion check:', homeStats);
    assert(homeStats.brokenImgs.length === 0, `Broken images on MkDocs home: ${homeStats.brokenImgs.join(', ')}`);
    assert(homeStats.hasScrollProg && homeStats.hasGuide, `Missing guided entry: ${JSON.stringify(homeStats)}`);
    assert(homeStats.stepCards === 6 && homeStats.hCards === 9, `Unexpected usage/gallery counts: ${JSON.stringify(homeStats)}`);
    await mkPage.screenshot({ path: path.join(QA_DIR, '19_mkdocs_home_light.png') });
    console.log('Saved 19_mkdocs_home_light.png');

    // 25: Hover Tactical Preview Menu on CS2 Tab
    const cs2TabHover = mkPage.locator('.md-tabs__link', { hasText: 'CS2' }).first();
    await cs2TabHover.hover();
    await mkPage.waitForTimeout(300);
    const hoverMenuOpen = await mkPage.locator('#cs2-hover-menu.is-open').isVisible();
    console.log('Hover Preview Menu open:', hoverMenuOpen);
    assert(hoverMenuOpen, 'Expected #cs2-hover-menu to open on CS2 tab hover');
    await mkPage.screenshot({ path: path.join(QA_DIR, '25_mkdocs_hover_menu.png') });
    console.log('Saved 25_mkdocs_hover_menu.png');
    await mkPage.mouse.move(10, 420);
    await mkPage.waitForTimeout(260);

    // 27: Horizontal Scroll 9-Map Rail & Sticky Condensing Nav
    await mkPage.evaluate(() => {
      const wrap = document.querySelector('.cs2-hscroll-wrap');
      if (wrap) wrap.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await mkPage.waitForTimeout(450);
    const scrolledDown = await mkPage.evaluate(() => document.body.classList.contains('cs2-scrolled'));
    assert(scrolledDown, 'Expected body.cs2-scrolled active after scrolling down');
    await mkPage.locator('[data-hscroll="next"]').click();
    await mkPage.waitForFunction(
      () => (document.querySelector('.cs2-hscroll-track')?.scrollLeft || 0) > 50,
      { timeout: 3000 }
    ).catch(() => {});
    await mkPage.waitForTimeout(200);
    const hScrollLeft = await mkPage.evaluate(() => {
      const tr = document.querySelector('.cs2-hscroll-track');
      return tr ? Math.round(tr.scrollLeft) : 0;
    });
    console.log('Horizontal rail scrollLeft after next click:', hScrollLeft);
    assert(hScrollLeft > 50, `Expected horizontal showcase rail to scroll right, got ${hScrollLeft}`);
    await mkPage.screenshot({ path: path.join(QA_DIR, '27_mkdocs_hscroll_gallery.png') });
    console.log('Saved 27_mkdocs_hscroll_gallery.png');

    // Scroll back to top and toggle to Warm Matte Obsidian Dark Mode
    await mkPage.evaluate(() => window.scrollTo(0, 0));
    await mkPage.waitForTimeout(350);

    // 18: Toggle Home to Dark Obsidian mode and screenshot
    const homeScheme0 = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(450);
    const homeScheme1 = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
    console.log('Home palette switched:', homeScheme0, '->', homeScheme1);
    assert(homeScheme1 !== homeScheme0, 'Expected home palette toggle');
    await mkPage.screenshot({ path: path.join(QA_DIR, '18_mkdocs_home_dark.png') });
    console.log('Saved 18_mkdocs_home_dark.png');
    // Keep toggling cleanly back to Warm Stone Light or Dark Obsidian as needed
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(350);

    const cs2Tab = mkPage.locator('.md-tabs__link', { hasText: 'CS2' }).first();
    await cs2Tab.waitFor({ state: 'visible', timeout: 10000 });
    await cs2Tab.click();
    await mkPage.waitForURL(/\/cs2\/?$/, { timeout: 10000 });
    await mkPage.mouse.move(10, 420);
    await mkPage.waitForTimeout(550);

    const cs2BrokenImgs = await mkPage.evaluate(() =>
      Array.from(document.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src)
    );
    console.log('MkDocs /cs2/ broken images:', cs2BrokenImgs.length);
    assert(cs2BrokenImgs.length === 0, `Broken images on /cs2/: ${cs2BrokenImgs.join(', ')}`);

    const sidebarVisible = await mkPage.locator('.md-sidebar--primary').isVisible();
    console.log('/cs2/ primary sidebar visible:', sidebarVisible);
    assert(!sidebarVisible && await mkPage.locator('.cs2-library-tools').isVisible(), 'Library uses full width with a visible search toolbar');
    const search = mkPage.locator('.cs2-library-tools input');
    await search.fill('Dust');
    assert(await mkPage.locator('.cs2-map-grid .cs2-map-card:visible').count() === 1, 'Filter should narrow the list');
    await mkPage.locator('.library-view').click();
    await mkPage.locator('.library-list .cs2-map-card:visible').first().waitFor();
    await mkPage.locator('.library-view').click();
    await search.fill('');
    await mkPage.screenshot({ path: path.join(QA_DIR, '09_mkdocs_cs2_index.png') });
    await mkPage.screenshot({ path: path.join(QA_DIR, '20_mkdocs_cs2_hub_dark.png') });
    console.log('Saved 09_mkdocs_cs2_index.png & 20_mkdocs_cs2_hub_dark.png');

    // 24: Toggle /cs2/ Hub to Crisp Light mode and screenshot
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(450);
    await mkPage.screenshot({ path: path.join(QA_DIR, '24_mkdocs_cs2_hub_light.png') });
    console.log('Saved 24_mkdocs_cs2_hub_light.png');
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(350);

    // Click 全视口工作台 -> /cs2/tactics/
    const workbenchCardLink = mkPage.locator('.studio-task a', { hasText: '工作台' }).first();
    await workbenchCardLink.click();
    await mkPage.waitForURL(/\/cs2\/tactics\/?/, { timeout: 10000 });
    assert(await mkPage.locator('#cs2-workbench-nav').count() === 0, 'No duplicate navigation');
    const frame = mkPage.frameLocator('#cs2-tactics-workbench-frame');
    await frame.locator('canvas').first().waitFor({ state: 'visible', timeout: 15000 });
    await mkPage.waitForTimeout(600);
    await mkPage.screenshot({ path: path.join(QA_DIR, '10_mkdocs_tactics_nav.png') });
    console.log('Saved 10_mkdocs_tactics_nav.png');

    // 21: Immersive fullscreen at 1920x1080 triggers host->iframe fullscreen-state scaling
    await mkPage.setViewportSize({ width: 1920, height: 1080 });
    await frame.getByTestId('hub-link').waitFor();
    const immToggle = frame.getByTestId('fullscreen-btn');
    await immToggle.click();
    await mkPage.waitForFunction(() => Boolean(document.fullscreenElement));
    await mkPage.waitForTimeout(450);
    const iframeFsStats = await frame.locator('header').evaluate((hdr) => ({
      fsAttr: document.documentElement.getAttribute('data-fullscreen'),
      hdrH: Math.round(hdr.getBoundingClientRect().height),
    }));
    console.log('Iframe immersive fullscreen metrics:', iframeFsStats);
    assert(iframeFsStats.fsAttr === '1' && iframeFsStats.hdrH >= 52, `Expected iframe fullscreen scaling active, got ${JSON.stringify(iframeFsStats)}`);
    await mkPage.screenshot({ path: path.join(QA_DIR, '21_mkdocs_tactics_immersive_1920.png') });
    console.log('Saved 21_mkdocs_tactics_immersive_1920.png');
    await immToggle.click();
    await mkPage.setViewportSize({ width: 1440, height: 900 });
    await mkPage.waitForTimeout(300);

    // Toggle MkDocs palette (3-state: auto -> default -> slate) and verify data-md-color-scheme sync
    const initialScheme = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
    let nextScheme = initialScheme;
    for (let click = 0; click < 3 && nextScheme === initialScheme; click++) {
      const paletteBtn = mkPage.locator('form[data-md-component="palette"] label:visible').first();
      if ((await paletteBtn.count()) > 0) {
        await paletteBtn.click();
        await mkPage.waitForTimeout(350);
        nextScheme = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
      }
    }
    console.log('Palette toggled:', initialScheme, '->', nextScheme);
    assert(nextScheme !== initialScheme, `Expected Material palette scheme to toggle (stayed ${initialScheme})`);
    // Also inspect synced theme attribute on iframe documentElement
    const iframeTheme = await frame.locator(':root').evaluate(() => ({
      scheme: document.documentElement.getAttribute('data-md-color-scheme'),
      theme: document.documentElement.getAttribute('data-theme'),
    })).catch(() => null);
    console.log('Iframe theme state:', iframeTheme);
    // Cycle back to initial scheme cleanly
    for (let click = 0; click < 3; click++) {
      const cur = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
      if (cur === initialScheme) break;
      await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
      await mkPage.waitForTimeout(300);
    }

    await frame.getByTestId('hub-link').click();
    await mkPage.waitForURL(/\/cs2\/$/);
    await mkPage.goto(BASE_URL + '/cs2/inferno/');
    await mkPage.waitForURL(/\/cs2\/inferno\/?/, { timeout: 10000 });
    await mkPage.waitForTimeout(900);
    const embedIframe = mkPage.locator('iframe[src*="cs2-tactics"]').first();
    await embedIframe.waitFor({ state: 'visible', timeout: 10000 });
    await mkPage.frameLocator('iframe[src*="cs2-tactics"]').first().locator('canvas').first().waitFor({ state: 'visible', timeout: 15000 });
    await mkPage.waitForTimeout(700);
    await mkPage.screenshot({ path: path.join(QA_DIR, '11_mkdocs_inferno_embed.png') });
    console.log('Saved 11_mkdocs_inferno_embed.png');

    // Wheel-Zoom Scroll-Isolation Test: zooming inside embedded map must NOT scroll the outer MkDocs page
    await mkPage.evaluate(() => {
      const box = document.querySelector('.cs2-tactics-embed');
      if (box) box.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await mkPage.waitForTimeout(300);
    const scrollBefore = await mkPage.evaluate(() => Math.round(window.scrollY));
    const iframeBox = await embedIframe.boundingBox();
    assert(iframeBox !== null, 'Missing Inferno embed iframe bounding box');
    await mkPage.mouse.move(iframeBox.x + iframeBox.width * 0.5, iframeBox.y + iframeBox.height * 0.5);
    await mkPage.mouse.wheel(0, 360);
    await mkPage.waitForTimeout(150);
    await mkPage.mouse.wheel(0, -360);
    await mkPage.waitForTimeout(200);
    const scrollAfter = await mkPage.evaluate(() => Math.round(window.scrollY));
    console.log('Wheel-zoom scroll isolation check -> before:', scrollBefore, 'after:', scrollAfter);
    assert(
      Math.abs(scrollAfter - scrollBefore) <= 1,
      `Outer page scrolled during canvas wheel-zoom! before=${scrollBefore}, after=${scrollAfter}`
    );

    // 1366x768 Overflow checks on /cs2/tactics/ & /cs2/nuke/
    await mkPage.setViewportSize({ width: 1366, height: 768 });
    for (const route of ['/cs2/tactics/', '/cs2/nuke/']) {
      await mkPage.goto(`${BASE_URL}${route}`, { waitUntil: 'load' });
      await mkPage.waitForTimeout(700);
      const outerOverflow = await mkPage.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      assert(
        outerOverflow.scrollW <= 1366,
        `Outer overflow at 1366x768 on ${route}: ${JSON.stringify(outerOverflow)}`
      );
      const iframeHandle = await mkPage.locator('iframe[src*="cs2-tactics"]').first().elementHandle();
      const childFrame = await iframeHandle.contentFrame();
      assert(childFrame !== null, `No contentFrame on ${route}`);
      await childFrame.locator('canvas').first().waitFor({ state: 'visible', timeout: 15000 });
      await mkPage.waitForTimeout(300);
      const headerStats = await childFrame.evaluate(() => {
        const hdr = document.querySelector('header');
        return hdr
          ? { scrollW: hdr.scrollWidth, clientW: hdr.clientWidth }
          : { scrollW: 0, clientW: 0 };
      });
      console.log(`1366x768 ${route} -> outer=${outerOverflow.scrollW}, iframe header=${JSON.stringify(headerStats)}`);
      assert(
        headerStats.scrollW <= headerStats.clientW + 1,
        `Iframe header horizontal overflow on ${route}: ${JSON.stringify(headerStats)}`
      );
    }

    // =========================================================================
    // PART 3: Round 17 Checks — Plain Copy, Modern Footer, Scalable Hover Menu, Built-In Synced Markdown Notes
    // =========================================================================
    await mkPage.setViewportSize({ width: 1440, height: 900 });
    await mkPage.goto(`${BASE_URL}/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(500);

    // 3.1 Plain-language copy check on Home & /cs2/ (zero internal engineering jargon)
    const homePlainText = await mkPage.evaluate(() => document.body.innerText);
    for (const forbidden of ['A*', 'CAD', 'Z 轴', 'WASM', 'PLAYBOOK']) {
      assert(!homePlainText.includes(forbidden), `Forbidden technical jargon "${forbidden}" visible on Home`);
    }

    // 3.2 Ultra-Clean Minimal Footer in Light & Dark modes (no "下一页" pager cards)
    await mkPage.evaluate(() => {
      const ft = document.querySelector('footer.cs2-footer');
      if (ft) ft.scrollIntoView({ behavior: 'instant', block: 'end' });
    });
    await mkPage.waitForTimeout(350);
    const footerStats = await mkPage.evaluate(() => {
      const ft = document.querySelector('footer.cs2-footer');
      const r = ft ? ft.getBoundingClientRect() : null;
      const bottom = ft ? ft.querySelector('.cs2-footer-bottom') : null;
      const icp = ft ? ft.querySelector('.cs2-footer-icp') : null;
      const bRect = bottom ? bottom.getBoundingClientRect() : null;
      const iRect = icp ? icp.getBoundingClientRect() : null;
      const icpCenterOffset =
        bRect && iRect ? Math.abs((iRect.left + iRect.right) / 2 - (bRect.left + bRect.right) / 2) : 999;
      return {
        exists: Boolean(ft),
        links: ft ? ft.querySelectorAll('a').length : 0,
        pagerCount: ft ? ft.querySelectorAll('.cs2-footer-pager, .md-footer__link').length : -1,
        height: r ? Math.round(r.height) : 0,
        hasIcp: ft ? ft.innerText.includes('ICP') : false,
        icpCenterOffset: Math.round(icpCenterOffset * 10) / 10,
        brokenImgs: ft ? Array.from(ft.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length : 0,
      };
    });
    console.log('Minimal footer stats:', footerStats);
    assert(
      footerStats.exists &&
        footerStats.pagerCount === 0 &&
        footerStats.height <= 190 &&
        footerStats.links >= 10 &&
        footerStats.hasIcp &&
        footerStats.icpCenterOffset <= 4 &&
        footerStats.brokenImgs === 0,
      `Minimal footer check failed: ${JSON.stringify(footerStats)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '28_mkdocs_footer_light.png') });
    console.log('Saved 28_mkdocs_footer_light.png');

    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(400);
    await mkPage.screenshot({ path: path.join(QA_DIR, '29_mkdocs_footer_dark.png') });
    console.log('Saved 29_mkdocs_footer_dark.png');
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(300);

    // 3.3 Scalable Hover Menu stress test (14 synthetic notes + search filter + viewport clamping)
    await mkPage.evaluate(() => window.scrollTo(0, 0));
    await mkPage.waitForTimeout(300);
    await mkPage.evaluate(() => {
      const maps = ['de_mirage', 'de_dust2', 'de_inferno', 'de_nuke', 'de_ancient', 'de_anubis', 'de_train', 'de_overpass', 'de_vertigo'];
      const mockNotes = Array.from({ length: 14 }, (_, i) => ({
        slug: `stress-note-${i + 1}`,
        title: `压力测试战术 ${i + 1} · ${maps[i % maps.length].replace('de_', '').toUpperCase()}`,
        map: maps[i % maps.length],
        summary: `同步战术说明卡片 #${i + 1}`,
        tags: ['cs2'],
        updatedAt: new Date().toISOString(),
        source: 'local',
        content: `# 战术 ${i + 1}\n\n测试正文内容`,
      }));
      window.localStorage.setItem('cs2_tactics_custom_notes_v1', JSON.stringify(mockNotes));
      const ch = new BroadcastChannel('cs2-tactics-notes-sync');
      ch.postMessage({ type: 'notes-updated', notes: mockNotes });
      ch.close();
    });
    await mkPage.waitForTimeout(250);
    await mkPage.locator('.md-tabs__link', { hasText: 'CS2' }).first().hover();
    await mkPage.waitForTimeout(300);
    const scaledMenuStats = await mkPage.evaluate(() => {
      const m = document.getElementById('cs2-hover-menu');
      const sc = document.getElementById('cs2-hm-scroll');
      const r = m ? m.getBoundingClientRect() : null;
      return {
        open: Boolean(m && m.classList.contains('is-open')),
        items: m ? m.querySelectorAll('.cs2-hm-item').length : 0,
        bottomOk: r ? r.bottom <= window.innerHeight + 2 : false,
        scrollable: sc ? sc.scrollHeight > sc.clientHeight : false,
      };
    });
    console.log('Scaled Hover Menu stats (with 14 extra notes):', scaledMenuStats);
    assert(
      scaledMenuStats.open && scaledMenuStats.items >= 18 && scaledMenuStats.bottomOk && scaledMenuStats.scrollable,
      `Scaled Hover Menu check failed: ${JSON.stringify(scaledMenuStats)}`
    );
    await mkPage.fill('#cs2-hm-search', 'mirage');
    await mkPage.waitForTimeout(200);
    const filteredHmCount = await mkPage.locator('#cs2-hover-menu .cs2-hm-item').count();
    console.log('Hover menu filtered count for "mirage":', filteredHmCount);
    assert(filteredHmCount >= 2 && filteredHmCount < scaledMenuStats.items, `Unexpected filtered hover count: ${filteredHmCount}`);
    await mkPage.fill('#cs2-hm-search', '');
    await mkPage.waitForTimeout(150);

    // 3.3b Repeated pill filtering inside hover menu MUST keep menu open without closing on first click
    await mkPage.locator('#cs2-hm-pills [data-map-pill="de_mirage"]').click();
    await mkPage.waitForTimeout(150);
    const afterPill1 = await mkPage.evaluate(() => ({
      open: Boolean(document.getElementById('cs2-hover-menu')?.classList.contains('is-open')),
      count: document.querySelectorAll('#cs2-hover-menu .cs2-hm-item').length,
    }));
    await mkPage.locator('#cs2-hm-pills [data-map-pill="de_dust2"]').click();
    await mkPage.waitForTimeout(150);
    const afterPill2 = await mkPage.evaluate(() => ({
      open: Boolean(document.getElementById('cs2-hover-menu')?.classList.contains('is-open')),
      count: document.querySelectorAll('#cs2-hover-menu .cs2-hm-item').length,
    }));
    await mkPage.locator('#cs2-hm-pills [data-map-pill="all"]').click();
    await mkPage.waitForTimeout(150);
    const afterPillAll = await mkPage.evaluate(() => ({
      open: Boolean(document.getElementById('cs2-hover-menu')?.classList.contains('is-open')),
      count: document.querySelectorAll('#cs2-hover-menu .cs2-hm-item').length,
    }));
    console.log('Hover menu repeated pill filter stats:', { afterPill1, afterPill2, afterPillAll });
    assert(
      afterPill1.open && afterPill2.open && afterPillAll.open && afterPill1.count < afterPillAll.count && afterPill2.count < afterPillAll.count,
      `Hover menu closed or failed repeated pill clicks: ${JSON.stringify({ afterPill1, afterPill2, afterPillAll })}`
    );

    await mkPage.screenshot({ path: path.join(QA_DIR, '30_mkdocs_hover_menu_scaled.png') });
    console.log('Saved 30_mkdocs_hover_menu_scaled.png');

    await mkPage.evaluate(() => {
      window.localStorage.removeItem('cs2_tactics_custom_notes_v1');
      const ch = new BroadcastChannel('cs2-tactics-notes-sync');
      ch.postMessage({ type: 'notes-updated', notes: [] });
      ch.close();
    });
    await mkPage.keyboard.press('Escape');
    await mkPage.mouse.move(10, 420);
    await mkPage.waitForTimeout(250);

    // 3.4 Word-Style WYSIWYG Built-in Markdown Notes Studio (/cs2/editor/) + Live Sync to /cs2/ Hub
    await mkPage.goto(`${BASE_URL}/cs2/editor/`, { waitUntil: 'load' });
    const edFrame = mkPage.frameLocator('#cs2-tactics-workbench-frame');
    await edFrame.getByTestId('notes-studio').waitFor({ state: 'visible', timeout: 15000 });
    const wysiwygEl = edFrame.getByTestId('notes-wysiwyg-editor');
    await wysiwygEl.waitFor({ state: 'visible', timeout: 10000 });

    await edFrame.getByTestId('new-note-btn').click();
    await edFrame.getByTestId('new-note-tpl-exec').click();
    await edFrame.getByTestId('note-title-input').fill('Mirage 实测爆弹战术');
    await edFrame.getByTestId('note-settings').click();
    await edFrame.getByTestId('note-slug-input').fill('e2e-mirage-b-split');
    await edFrame.locator('.note-config .btn-primary').click();
    await mkPage.waitForTimeout(250);

    // Direct Word-style typing inside WYSIWYG editor
    await wysiwygEl.click();
    await mkPage.keyboard.press('End');
    await mkPage.keyboard.type('【直接所见即所得输入测试】');
    await edFrame.getByTestId('insert-active-strat-btn').click();
    await mkPage.waitForTimeout(350);

    // Verify inline interactive CS2 tactical embed card & outline headings appear right in WYSIWYG
    await edFrame.getByTestId('cs2-embed-node').first().waitFor({ state: 'visible', timeout: 5000 });
    const outlineCount = await edFrame.getByTestId('outline-item').count();
    console.log('WYSIWYG live outline headings count:', outlineCount);
    assert(outlineCount >= 3, `Expected >= 3 live outline headings, got ${outlineCount}`);

    // Click an outline item to verify heading navigation works smoothly
    await edFrame.getByTestId('outline-item').nth(1).click();
    await mkPage.waitForTimeout(200);

    await edFrame.getByTestId('notes-save-btn').click();
    await edFrame.getByTestId('notes-status-banner').waitFor({ state: 'visible', timeout: 5000 });
    await mkPage.waitForTimeout(350);
    await mkPage.screenshot({ path: path.join(QA_DIR, '31_notes_editor_split.png') });
    console.log('Saved 31_notes_editor_split.png (WYSIWYG Light)');

    // Toggle Dark mode to capture Word-style Dark editor comparison screenshot
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(450);
    await mkPage.screenshot({ path: path.join(QA_DIR, '33_notes_editor_dark.png') });
    console.log('Saved 33_notes_editor_dark.png (WYSIWYG Dark)');
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(350);

    // Navigate to /cs2/ and confirm synced note appears automatically in #cs2-synced-notes-root & #cs2-hover-menu
    await mkPage.goto(`${BASE_URL}/cs2/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(550);
    const syncedCard = mkPage.locator('#cs2-synced-notes-root [data-synced-slug="e2e-mirage-b-split"]');
    await syncedCard.waitFor({ state: 'visible', timeout: 5000 });
    await syncedCard.scrollIntoViewIfNeeded();
    await mkPage.waitForTimeout(300);
    await mkPage.screenshot({ path: path.join(QA_DIR, '32_notes_synced_hub.png') });
    console.log('Saved 32_notes_synced_hub.png');

    // Test Hide / Unhide tactical note flow (local sync mode)
    await mkPage.goto(`${BASE_URL}/cs2/editor/`, { waitUntil: 'load' });
    const visEdFrame = mkPage.frameLocator('#cs2-tactics-workbench-frame');
    await visEdFrame.getByTestId('notes-studio').waitFor({ state: 'visible', timeout: 15000 });
    await visEdFrame.getByTestId('sidebar-tab-library').click();
    await visEdFrame.getByTestId('note-item-e2e-mirage-b-split').waitFor({ state: 'visible', timeout: 5000 });
    await visEdFrame.getByTestId('note-toggle-hidden-e2e-mirage-b-split').click({ force: true });
    await visEdFrame.getByTestId('note-hidden-badge-e2e-mirage-b-split').waitFor({ state: 'visible', timeout: 5000 });
    const hiddenFilterText = (await visEdFrame.getByTestId('notes-filter-hidden').textContent()) || '';
    assert(hiddenFilterText.includes('(1)'), `Expected hidden filter count (1), got: ${hiddenFilterText}`);
    await visEdFrame.getByTestId('note-item-e2e-mirage-b-split').click();
    await visEdFrame.getByTestId('note-hidden-banner').waitFor({ state: 'visible', timeout: 5000 });
    await mkPage.waitForTimeout(250);
    await mkPage.screenshot({ path: path.join(QA_DIR, '35_notes_hidden_state.png') });
    console.log('Saved 35_notes_hidden_state.png');

    // Hidden note must disappear from /cs2/ hub and #cs2-hover-menu
    await mkPage.goto(`${BASE_URL}/cs2/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(500);
    const hiddenCardCount = await mkPage.locator('#cs2-synced-notes-root [data-synced-slug="e2e-mirage-b-split"]').count();
    assert(hiddenCardCount === 0, `Expected hidden note absent from /cs2/ hub, got ${hiddenCardCount}`);
    const hoverHiddenCount = await mkPage.locator('#cs2-hover-menu [data-hm-slug="e2e-mirage-b-split"]').count();
    assert(hoverHiddenCount === 0, `Expected hidden note absent from #cs2-hover-menu, got ${hoverHiddenCount}`);

    // Unhide via inline banner button and confirm note returns on /cs2/
    await mkPage.goto(`${BASE_URL}/cs2/editor/`, { waitUntil: 'load' });
    const unhideFrame = mkPage.frameLocator('#cs2-tactics-workbench-frame');
    await unhideFrame.getByTestId('notes-studio').waitFor({ state: 'visible', timeout: 15000 });
    await unhideFrame.getByTestId('sidebar-tab-library').click();
    await unhideFrame.getByTestId('note-item-e2e-mirage-b-split').click();
    await unhideFrame.getByTestId('note-banner-unhide-btn').waitFor({ state: 'visible', timeout: 5000 });
    await unhideFrame.getByTestId('note-banner-unhide-btn').click();
    await unhideFrame.getByTestId('note-hidden-banner').waitFor({ state: 'hidden', timeout: 5000 });

    await mkPage.goto(`${BASE_URL}/cs2/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(500);
    await mkPage.locator('#cs2-synced-notes-root [data-synced-slug="e2e-mirage-b-split"]').waitFor({ state: 'visible', timeout: 5000 });
    console.log('Hide / Unhide round-trip verified on Notes Studio, /cs2/ hub, and #cs2-hover-menu');

    await mkPage.evaluate(() => {
      window.localStorage.removeItem('cs2_tactics_custom_notes_v1');
      window.localStorage.removeItem('cs2_tactics_hidden_notes_v1');
      window.localStorage.removeItem('cs2_tactics_image_bed_v1');
    });

    // =========================================================================
    // PART 4: Round 19+20 Checks — Admonition Orange, Built-in Image Bed, Bilingual ZH/EN
    // =========================================================================
    // 4.1 Inferno admonition.tip should use warm orange palette (no teal/green mismatch)
    await mkPage.goto(`${BASE_URL}/cs2/inferno/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(500);
    const admColors = await mkPage.evaluate(() => {
      const adm = document.querySelector('.md-typeset .admonition.tip');
      const title = adm ? adm.querySelector('.admonition-title') : null;
      const borderColor = adm ? getComputedStyle(adm).borderColor : '';
      const bg = title ? getComputedStyle(title).backgroundColor : '';
      const parseRgb = (s) => {
        const m = s.match(/\d+/g);
        return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
      };
      return {
        exists: Boolean(adm),
        borderColor,
        titleBg: bg,
        borderRgb: parseRgb(borderColor),
      };
    });
    console.log('Inferno .admonition.tip colors:', admColors);
    assert(
      admColors.exists && admColors.borderRgb[0] > admColors.borderRgb[2] + 60,
      `Expected warm orange admonition border (R >> B), got ${JSON.stringify(admColors)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '34_inferno_admonition_orange.png') });
    console.log('Saved 34_inferno_admonition_orange.png');

    // 4.2 Built-in Image Bed upload & inline insertion in /cs2/editor/
    await mkPage.goto(`${BASE_URL}/cs2/editor/`, { waitUntil: 'load' });
    const imgEdFrame = mkPage.frameLocator('#cs2-tactics-workbench-frame');
    await imgEdFrame.getByTestId('notes-studio').waitFor({ state: 'visible', timeout: 15000 });
    await imgEdFrame.getByTestId('fmt-image').click();
    await imgEdFrame.getByTestId('image-bed-modal').waitFor({ state: 'visible', timeout: 5000 });
    const tinyPngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC',
      'base64'
    );
    await imgEdFrame.getByTestId('image-bed-file-input').setInputFiles({
      name: 'lineup-spot.png',
      mimeType: 'image/png',
      buffer: tinyPngBuf,
    });
    // Auto-upload closes modal and inserts image; re-open modal to inspect gallery & capture screenshot
    await imgEdFrame.getByTestId('image-bed-modal').waitFor({ state: 'hidden', timeout: 5000 });
    await imgEdFrame.getByTestId('fmt-image').click();
    await imgEdFrame.getByTestId('image-bed-modal').waitFor({ state: 'visible', timeout: 5000 });
    await imgEdFrame.locator('[data-testid^="image-bed-item-"]').first().waitFor({ state: 'visible', timeout: 5000 });
    await mkPage.waitForTimeout(250);
    await mkPage.screenshot({ path: path.join(QA_DIR, '35_notes_image_bed.png') });
    console.log('Saved 35_notes_image_bed.png');

    // Click gallery item to insert again & confirm <img> appears in WYSIWYG document
    await imgEdFrame.locator('[data-testid^="image-bed-item-"]').first().click();
    await imgEdFrame.getByTestId('image-bed-modal').waitFor({ state: 'hidden', timeout: 5000 });
    const wysiwygImgs = await imgEdFrame.getByTestId('notes-wysiwyg-editor').locator('img').count();
    console.log('WYSIWYG embedded images count after Image Bed insert:', wysiwygImgs);
    assert(wysiwygImgs >= 1, 'Expected at least 1 <img> inserted into WYSIWYG editor from Built-in Image Bed');

    // 4.3 Bilingual ZH <-> EN site switcher & Studio EN editor verification
    await mkPage.goto(`${BASE_URL}/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(400);
    await mkPage.locator('.md-select').hover();
    await mkPage.waitForTimeout(200);
    await mkPage.locator('.md-select__link[hreflang="en"]').click();
    await mkPage.waitForFunction(() => window.location.pathname.startsWith('/en/'), { timeout: 10000 });
    await mkPage.waitForTimeout(550);
    const enHomeCheck = await mkPage.evaluate(() => ({
      path: window.location.pathname,
      heroTitle: document.querySelector('.cs2-hero-title')?.textContent?.trim() || '',
      footerText: document.querySelector('footer.cs2-footer')?.textContent || '',
    }));
    console.log('English Home check:', enHomeCheck);
    assert(
      enHomeCheck.path === '/en/' && enHomeCheck.heroTitle.includes('CS2') && enHomeCheck.footerText.includes('Workspace'),
      `English Home verification failed: ${JSON.stringify(enHomeCheck)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '36_mkdocs_en_home.png') });
    console.log('Saved 36_mkdocs_en_home.png');

    await mkPage.goto(`${BASE_URL}/en/cs2/editor/`, { waitUntil: 'load' });
    const enEdFrame = mkPage.frameLocator('#cs2-tactics-workbench-frame');
    await enEdFrame.getByTestId('notes-studio').waitFor({ state: 'visible', timeout: 15000 });
    await enEdFrame.getByTestId('lang-toggle-btn').waitFor({ state: 'visible', timeout: 5000 });
    const enStudioText = {
      langChip: (await enEdFrame.getByTestId('lang-toggle-btn').innerText()).trim(),
      tabOutline: (await enEdFrame.getByTestId('sidebar-tab-outline').innerText()).trim(),
      viewVisual: (await enEdFrame.getByTestId('notes-view-wysiwyg').innerText()).trim(),
    };
    console.log('English Studio Editor check:', enStudioText);
    assert(
      enStudioText.langChip === '中' && enStudioText.tabOutline.includes('Outline') && enStudioText.viewVisual.includes('Visual'),
      `English Studio Editor check failed: ${JSON.stringify(enStudioText)}`
    );
    await mkPage.waitForTimeout(300);
    await mkPage.screenshot({ path: path.join(QA_DIR, '37_studio_en_editor.png') });
    console.log('Saved 37_studio_en_editor.png');

    // =========================================================================
    // PART 5: Round 21 Checks — Zero "English" Tab, Seamless Scroll/Toast Switch, Boot Splash, Theme Animation
    // =========================================================================
    // 5.1 Seamless in-place language switch on /cs2/inferno/ at scrollY=240
    await mkPage.goto(`${BASE_URL}/cs2/inferno/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(450);
    const zhTabs = await mkPage.evaluate(() =>
      Array.from(document.querySelectorAll('.md-tabs__link')).map((a) => a.textContent.trim())
    );
    console.log('ZH Top tabs:', zhTabs);
    assert(!zhTabs.some((t) => /english/i.test(t)), `Unexpected English tab in nav: ${JSON.stringify(zhTabs)}`);

    await mkPage.evaluate(() => window.scrollTo(0, 240));
    await mkPage.waitForTimeout(200);
    await mkPage.locator('.md-select').hover();
    await mkPage.waitForTimeout(200);
    const scrollBeforeSwitch = await mkPage.evaluate(() => Math.round(window.scrollY));
    await mkPage.locator('.md-select__link[hreflang="en"]').click();
    await mkPage.waitForFunction(() => window.location.pathname.startsWith('/en/cs2/inferno'), { timeout: 10000 });
    await mkPage.waitForTimeout(450);

    const seamlessCheck = await mkPage.evaluate(() => ({
      path: window.location.pathname,
      scrollY: Math.round(window.scrollY),
      tabs: Array.from(document.querySelectorAll('.md-tabs__link')).map((a) => a.textContent.trim()),
      toastText: document.getElementById('cs2-lang-toast')?.textContent?.trim() || '',
      toastVisible: document.getElementById('cs2-lang-toast')?.classList.contains('is-visible') || false,
    }));
    console.log('Seamless ZH->EN switch check (before=' + scrollBeforeSwitch + '):', seamlessCheck);
    assert(
      seamlessCheck.path === '/en/cs2/inferno/' &&
        Math.abs(seamlessCheck.scrollY - 240) <= 60 &&
        seamlessCheck.tabs.includes('Home') &&
        seamlessCheck.tabs.includes('Tags') &&
        !seamlessCheck.tabs.some((t) => /english/i.test(t)) &&
        seamlessCheck.toastText.includes('Switched to English'),
      `Seamless language switch failed: ${JSON.stringify(seamlessCheck)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '39_en_inferno_seamless.png') });
    console.log('Saved 39_en_inferno_seamless.png');

    // 5.2 Theme transition ViewTransition / palette flip check on /en/cs2/inferno/
    const beforeScheme = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(550);
    const afterScheme = await mkPage.evaluate(() => document.body.getAttribute('data-md-color-scheme'));
    assert(beforeScheme !== afterScheme, `Theme failed to transition smoothly: ${beforeScheme} -> ${afterScheme}`);
    await mkPage.locator('form[data-md-component="palette"] label:visible').first().click();
    await mkPage.waitForTimeout(500);

    // 5.3 Fresh-session First-Visit Boot Splash animation + no replay on 2nd page
    const bootCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const bootPage = await bootCtx.newPage();
    attachErrorGuards(bootPage, 'BootSplash');
    await bootPage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await bootPage.waitForTimeout(220);
    const bootActiveOnFirst = await bootPage.evaluate(() =>
      document.documentElement.classList.contains('cs2-boot-active')
    );
    await bootPage.screenshot({ path: path.join(QA_DIR, '38_boot_splash.png') });
    console.log('Saved 38_boot_splash.png (bootActiveOnFirst=' + bootActiveOnFirst + ')');
    await bootPage.waitForFunction(
      () => !document.documentElement.classList.contains('cs2-boot-active'),
      { timeout: 5000 }
    );
    const bootSeenFlag = await bootPage.evaluate(() => window.sessionStorage.getItem('cs2_boot_seen'));
    await bootPage.goto(`${BASE_URL}/cs2/`, { waitUntil: 'domcontentloaded' });
    await bootPage.waitForTimeout(150);
    const bootReplayOnSecond = await bootPage.evaluate(() =>
      document.documentElement.classList.contains('cs2-boot-active')
    );
    console.log('Boot splash lifecycle:', { bootActiveOnFirst, bootSeenFlag, bootReplayOnSecond });
    assert(
      bootActiveOnFirst && bootSeenFlag === '1' && !bootReplayOnSecond,
      `Boot splash lifecycle failed: ${JSON.stringify({ bootActiveOnFirst, bootSeenFlag, bootReplayOnSecond })}`
    );
    await bootCtx.close();

    // 5.4 Language-isolated /tag/ vs /en/tag/ & Full English primary/secondary sidebars on /en/cs2/
    await mkPage.goto(`${BASE_URL}/tag/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(350);
    const zhTagStats = await mkPage.evaluate(() => {
      const links = Array.from(document.querySelectorAll('.md-content__inner ul a')).map((a) => ({
        text: a.textContent.trim(),
        href: a.getAttribute('href') || '',
      }));
      const tags = Array.from(document.querySelectorAll('.md-tag')).map((t) => t.textContent.trim());
      return {
        totalLinks: links.length,
        hasEnLink: links.some((l) => /(^|\/)en(\/|$)/.test(l.href) || l.text.includes('Playbook') || l.text === 'Home'),
        tags,
      };
    });
    console.log('ZH /tag/ stats:', zhTagStats);
    assert(
      zhTagStats.totalLinks >= 5 && !zhTagStats.hasEnLink && !zhTagStats.tags.includes('mirage2'),
      `ZH /tag/ isolation check failed: ${JSON.stringify(zhTagStats)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '40_zh_tags_only.png') });
    console.log('Saved 40_zh_tags_only.png');

    await mkPage.goto(`${BASE_URL}/en/tag/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(350);
    const enTagStats = await mkPage.evaluate(() => {
      const links = Array.from(document.querySelectorAll('.md-content__inner ul a')).map((a) => ({
        text: a.textContent.trim(),
        href: a.getAttribute('href') || '',
      }));
      return {
        totalLinks: links.length,
        hasZhLink: links.some((l) => l.href.startsWith('../..') || l.text === '主页' || l.text.includes('战术')),
      };
    });
    console.log('EN /en/tag/ stats:', enTagStats);
    assert(
      enTagStats.totalLinks >= 5 && !enTagStats.hasZhLink,
      `EN /en/tag/ isolation check failed: ${JSON.stringify(enTagStats)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '41_en_tags_only.png') });
    console.log('Saved 41_en_tags_only.png');

    await mkPage.goto(`${BASE_URL}/en/cs2/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(450);
    await mkPage.locator('.md-tabs__link', { hasText: 'CS2' }).first().hover();
    await mkPage.waitForTimeout(250);
    const enHubCheck = await mkPage.evaluate(() => {
      const primaryItems = Array.from(document.querySelectorAll('.studio-task a, .library-intro a'))
        .map((a) => a.textContent.trim());
      const tocLabel = document.querySelector('.md-sidebar--secondary .md-nav__title')?.textContent?.trim() || '';
      const tocLinks = Array.from(document.querySelectorAll('.md-sidebar--secondary .md-nav__link')).map((a) => a.textContent.trim());
      const menu = document.getElementById('cs2-hover-menu');
      const menuBrokenImgs = menu
        ? Array.from(menu.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length
        : -1;
      return { primaryItems, tocLabel, tocLinks, menuBrokenImgs };
    });
    console.log('EN /en/cs2/ sidebars & hover icons:', enHubCheck);
    assert(
      enHubCheck.primaryItems.includes('Workspace') &&
        enHubCheck.primaryItems.includes('Manage notes') &&
        !enHubCheck.primaryItems.includes('API & Schema') &&
        enHubCheck.tocLabel === 'On this page' &&
        enHubCheck.tocLinks.includes('Map playbooks') &&
        enHubCheck.menuBrokenImgs === 0,
      `EN /en/cs2/ sidebar/hover check failed: ${JSON.stringify(enHubCheck)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '42_en_cs2_hub_sidebars.png') });
    console.log('Saved 42_en_cs2_hub_sidebars.png');

    await mkPage.evaluate(() => {
      window.localStorage.removeItem('cs2_tactics_custom_notes_v1');
      window.localStorage.removeItem('cs2_tactics_image_bed_v1');
    });

    // =========================================================================
    // PART 5B: Zero-CDN / WebP Hero, Chinese Jieba Search, 9/9 Playbooks + API + Robots/404
    // =========================================================================
    await mkPage.goto(`${BASE_URL}/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(450);

    // WebP hero background active check (no legacy hero JPG)
    const heroBgCheck = await mkPage.evaluate(() => {
      const stage = document.querySelector('.cs2-hero-3d-media');
      const bg = stage ? getComputedStyle(stage).backgroundImage : '';
      return {
        hasWebp: bg.includes('hero-3d-') && bg.includes('.webp'),
        hasJpg: bg.includes('.jpg'),
        bg,
      };
    });
    console.log('Home hero background check:', heroBgCheck);
    assert(heroBgCheck.hasWebp && !heroBgCheck.hasJpg, `Expected WebP hero asset, got ${JSON.stringify(heroBgCheck)}`);

    // Chinese + English Search (jieba + DP segmenter) check: "荒漠迷城", "列车停放站", "mirage"
    const searchInput = mkPage.locator('.md-search__input').first();
    await searchInput.click();
    await mkPage.waitForTimeout(800);
    await searchInput.fill('荒漠迷城');
    await searchInput.dispatchEvent('keyup');
    await mkPage.waitForFunction(() => document.querySelectorAll('.md-search-result__item').length > 0, { timeout: 6000 });
    const mirageSearchHits = await mkPage.locator('.md-search-result__item').count();
    console.log('Chinese search hits for "荒漠迷城":', mirageSearchHits);
    assert(mirageSearchHits >= 1, 'Expected Chinese search hits for 荒漠迷城');

    await searchInput.fill('列车停放站');
    await searchInput.dispatchEvent('keyup');
    await mkPage.waitForFunction(() => document.querySelectorAll('.md-search-result__item').length > 0, { timeout: 6000 });
    const trainSearchHits = await mkPage.locator('.md-search-result__item').count();
    console.log('Chinese search hits for "列车停放站":', trainSearchHits);
    assert(trainSearchHits >= 1, 'Expected Chinese search hits for 列车停放站');

    await searchInput.fill('mirage');
    await searchInput.dispatchEvent('keyup');
    await mkPage.waitForFunction(() => document.querySelectorAll('.md-search-result__item').length > 0, { timeout: 6000 });
    const enSearchHits = await mkPage.locator('.md-search-result__item').count();
    console.log('English search hits for "mirage":', enSearchHits);
    assert(enSearchHits >= 1, 'Expected English search hits for mirage');
    await mkPage.keyboard.press('Escape');

    // robots.txt (200), nonexistent 404, workspace and API separation, & 9/9 playbooks
    const robotsRes = await mkContext.request.get(`${BASE_URL}/robots.txt`);
    assert(robotsRes.status() === 200, `Expected /robots.txt 200, got ${robotsRes.status()}`);
    const robotsText = await robotsRes.text();
    assert(robotsText.includes('Disallow: /api/notes/'), `Expected /robots.txt Disallow: /api/notes/, got: ${robotsText}`);
    const notFoundRes = await mkContext.request.get(`${BASE_URL}/no-such-page-404/`);
    assert(notFoundRes.status() === 404, `Expected /no-such-page-404/ to return 404, got ${notFoundRes.status()}`);

    await mkPage.goto(`${BASE_URL}/`, { waitUntil: 'load' });
    const zhTaskTabs = await mkPage.evaluate(() =>
      Array.from(document.querySelectorAll('.md-tabs__link')).map((a) => a.textContent.trim())
    );
    console.log('ZH workspace navigation:', zhTaskTabs);
    assert(
      zhTaskTabs.join('|') === '主页|CS2 战术库|工作台|标签|数据与API',
      `Unexpected ZH workspace navigation, got ${JSON.stringify(zhTaskTabs)}`
    );

    const expectedRoutes = [
      '/cs2/train/',
      '/cs2/overpass/',
      '/cs2/vertigo/',
      '/api/',
      '/api/skills/',
      '/en/cs2/train/',
      '/en/cs2/overpass/',
      '/en/cs2/vertigo/',
      '/en/api/',
      '/en/api/skills/',
    ];
    for (const rPath of expectedRoutes) {
      await mkPage.goto(`${BASE_URL}${rPath}`, { waitUntil: 'load' });
      await mkPage.waitForTimeout(300);
      const title = await mkPage.title();
      assert(title.length > 0, `Empty title on ${rPath}`);
    }

    // Verify dedicated /api/ and /en/api/ top-level tab, sidebars, TOC, and ZH<->EN switch
    await mkPage.goto(`${BASE_URL}/api/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(450);
    const zhApiCheck = await mkPage.evaluate(() => ({
      activeTab: document.querySelector('.md-tabs__item--active .md-tabs__link')?.textContent?.trim() || '',
      primaryItems: Array.from(document.querySelectorAll('.md-sidebar--primary a.md-nav__link'))
        .filter((a) => a.offsetParent !== null)
        .map((a) => a.textContent.trim()),
      tocCount: document.querySelectorAll('.md-sidebar--secondary .md-nav__link').length,
    }));
    console.log('ZH /api/ nav check:', zhApiCheck);
    assert(
      zhApiCheck.activeTab === '数据与API' &&
        zhApiCheck.primaryItems.some((t) => t.includes('Skill')) &&
        zhApiCheck.tocCount >= 4,
      `ZH /api/ nav check failed: ${JSON.stringify(zhApiCheck)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '52_api_schema_docs.png') });

    await mkPage.goto(`${BASE_URL}/api/skills/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(450);
    await mkPage.screenshot({ path: path.join(QA_DIR, '53_api_skills_docs.png') });

    await mkPage.locator('.md-select').hover();
    await mkPage.waitForTimeout(180);
    await mkPage.locator('.md-select__link[hreflang="en"]').click();
    await mkPage.waitForFunction(() => window.location.pathname === '/en/api/skills/', { timeout: 10000 });
    await mkPage.waitForTimeout(450);
    const enApiCheck = await mkPage.evaluate(() => ({
      path: window.location.pathname,
      tabs: Array.from(document.querySelectorAll('.md-tabs__link')).map((a) => a.textContent.trim()),
      activeTab: document.querySelector('.md-tabs__item--active .md-tabs__link')?.textContent?.trim() || '',
      primaryItems: Array.from(document.querySelectorAll('.md-sidebar--primary a.md-nav__link'))
        .filter((a) => a.offsetParent !== null)
        .map((a) => a.textContent.trim()),
      tocLabel: document.querySelector('.md-sidebar--secondary .md-nav__title')?.textContent?.trim() || '',
      tocCount: document.querySelectorAll('.md-sidebar--secondary .md-nav__link').length,
    }));
    console.log('EN /en/api/skills/ nav check:', enApiCheck);
    assert(
      enApiCheck.tabs.includes('API & Schema') &&
        enApiCheck.activeTab === 'API & Schema' &&
        enApiCheck.primaryItems.includes('AI Skills Integration') &&
        enApiCheck.tocLabel === 'On this page' &&
        enApiCheck.tocCount >= 2,
      `EN /en/api/skills/ nav check failed: ${JSON.stringify(enApiCheck)}`
    );
    await mkPage.screenshot({ path: path.join(QA_DIR, '54_en_api_tab.png') });

    await mkPage.goto(`${BASE_URL}/cs2/train/`, { waitUntil: 'load' });
    await mkPage.waitForTimeout(700);
    await mkPage.screenshot({ path: path.join(QA_DIR, '51_train_playbook.png') });
    console.log('Verified robots.txt, workspace and API separation, Chinese search, all 9 playbooks, and screenshots 51-54');

    await mkContext.close();

    // ========== PART 6: MOBILE (390x844 TOUCH) & TABLET (768x1024) RESPONSIVE QA ==========
    console.log('[6/6] Running Mobile 390x844 touch + Tablet 768x1024 responsive checks...');
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
    });
    const mPage = await mobileCtx.newPage();
    mPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (txt.includes('Failed to load resource: the server responded with a status of 404')) return;
        consoleErrors.push(`[mobile-console] ${txt}`);
      }
    });
    mPage.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith(BASE_URL)) {
        httpErrors.push(`[mobile-http ${res.status()}] ${res.url()}`);
      }
    });
    mPage.on('pageerror', (err) => consoleErrors.push(`[mobile-pageerror] ${err.message}`));

    // 6.1 Studio Mobile Replay (390x844)
    await mPage.goto(`${APP_URL}?mode=replay`, { waitUntil: 'load' });
    await waitForCanvasReady(mPage);
    await mPage.evaluate(() => document.fonts && document.fonts.ready);

    const mobileReplayGeom = await mPage.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      hudVisible: Boolean(
        document.querySelector('[data-testid="replay-broadcast-hud"]')?.getBoundingClientRect().width
      ),
      notesTabVisible: Boolean(
        document.querySelector('[data-testid="mode-notes-tab"]')?.getBoundingClientRect().width
      ),
      moreBtnVisible: Boolean(
        document.querySelector('[data-testid="mobile-more-btn"]')?.getBoundingClientRect().width
      ),
    }));
    console.log('Mobile Studio Replay geometry:', mobileReplayGeom);
    assert(
      mobileReplayGeom.scrollW <= mobileReplayGeom.innerW + 1 &&
        mobileReplayGeom.hudVisible &&
        mobileReplayGeom.notesTabVisible &&
        mobileReplayGeom.moreBtnVisible,
      `Mobile Replay layout assertion failed: ${JSON.stringify(mobileReplayGeom)}`
    );

    // Open mobile overflow menu -> verify inside viewport -> close
    await mPage.getByTestId('mobile-more-btn').click();
    await mPage.waitForTimeout(200);
    const moreRect = await mPage.getByTestId('mobile-more-popover').boundingBox();
    assert(
      moreRect && moreRect.x >= 0 && moreRect.x + moreRect.width <= 391,
      `Mobile more popover overflows viewport: ${JSON.stringify(moreRect)}`
    );
    await mPage.keyboard.press('Escape');
    await mPage.getByTestId('mobile-more-popover').waitFor({ state:'hidden' });

    // Tap CT button on Broadcast HUD -> drawer overlays without squishing canvas
    const canvasBefore = await mPage.locator('canvas').boundingBox();
    await mPage.getByTestId('replay-broadcast-hud').locator('button').first().click();
    await mPage.waitForTimeout(250);
    await mPage.getByTestId('team-hud-ct').waitFor({ state: 'visible', timeout: 5000 });
    const canvasDuring = await mPage.locator('canvas').boundingBox();
    assert(
      canvasBefore && canvasDuring && Math.abs(canvasDuring.width - canvasBefore.width) < 4,
      `CT drawer squished mobile canvas: before=${canvasBefore?.width}, during=${canvasDuring?.width}`
    );
    await mPage.screenshot({ path: path.join(QA_DIR, '43_mobile_studio_replay.png') });
    await mPage.getByLabel('Close team HUD').click();
    await mPage.waitForTimeout(200);

    // Touch scrub test on replay-scrubber
    const scrubBox = await mPage.getByTestId('replay-scrubber').boundingBox();
    assert(scrubBox && scrubBox.width > 60, `Scrubber too narrow on mobile: ${JSON.stringify(scrubBox)}`);
    await mPage.touchscreen.tap(scrubBox.x + scrubBox.width * 0.7, scrubBox.y + scrubBox.height / 2);
    await mPage.waitForTimeout(200);

    // 6.2 Studio Mobile Strat Mode + Popover Bounds + Notes Mode
    await mPage.getByRole('button', { name: '战术板' }).click();
    await mPage.waitForTimeout(350);
    await mPage.getByTitle('切换左侧面板').click();
    await mPage.waitForTimeout(200);
    await mPage.getByTestId('formation-menu-btn').click();
    await mPage.waitForTimeout(200);
    const formPop = await mPage.getByTestId('formation-popover').boundingBox();
    assert(
      formPop && formPop.x >= 0 && formPop.x + formPop.width <= 391,
      `Mobile formation popover overflows viewport: ${JSON.stringify(formPop)}`
    );
    await mPage.screenshot({ path: path.join(QA_DIR, '44_mobile_studio_strat.png') });
    await mPage.getByTestId('formation-menu-btn').click();
    await mPage.getByLabel('Close tools drawer').click();

    await mPage.getByTestId('mode-notes-tab').click();
    await mPage.waitForTimeout(450);
    const mobileNotesCheck = await mPage.evaluate(() => ({
      splitVisible: Boolean(document.querySelector('[data-testid="notes-view-split"]')),
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      admH: document.querySelector('[data-testid="insert-admonition-btn"]')?.getBoundingClientRect().height || 0,
    }));
    assert(
      !mobileNotesCheck.splitVisible &&
        mobileNotesCheck.scrollW <= mobileNotesCheck.innerW + 1 &&
        mobileNotesCheck.admH <= 32,
      `Mobile Notes check failed: ${JSON.stringify(mobileNotesCheck)}`
    );
    await mPage.screenshot({ path: path.join(QA_DIR, '45_mobile_studio_notes.png') });

    // 6.3 Mobile MkDocs Site + 6 Playbooks + Workbench
    await mPage.addInitScript(() => {
      try { window.sessionStorage.setItem('cs2_boot_seen', '1'); } catch {}
    });
    const mobileRoutes = [
      { url: `${BASE_URL}/`, shot: '46_mobile_home.png' },
      { url: `${BASE_URL}/cs2/`, shot: '47_mobile_cs2_hub.png' },
      { url: `${BASE_URL}/cs2/ancient/`, shot: '48_mobile_ancient_playbook.png', hasEmbed: true },
      { url: `${BASE_URL}/cs2/anubis/`, shot: '49_mobile_anubis_playbook.png', hasEmbed: true },
      { url: `${BASE_URL}/cs2/tactics/`, shot: '50_mobile_tactics_workbench.png', isWorkbench: true },
      { url: `${BASE_URL}/cs2/editor/` },
      { url: `${BASE_URL}/en/` },
      { url: `${BASE_URL}/en/cs2/` },
    ];
    for (const r of mobileRoutes) {
      await mPage.goto(r.url, { waitUntil: 'load' });
      await mPage.waitForTimeout(r.isWorkbench ? 900 : r.hasEmbed ? 750 : 400);
      const ov = await mPage.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      assert(
        ov.scrollW <= ov.innerW + 1,
        `Mobile horizontal overflow on ${r.url}: scrollW=${ov.scrollW} > innerW=${ov.innerW}`
      );
      if (r.isWorkbench) {
        await mPage.frameLocator('#cs2-tactics-workbench-frame').getByTestId('hub-link').waitFor();
      }
      if (r.shot) {
        await mPage.screenshot({ path: path.join(QA_DIR, r.shot) });
        console.log(`Saved ${r.shot}`);
      }
    }
    await mobileCtx.close();

    // 6.4 Tablet (768x1024) Check
    const tabletCtx = await browser.newContext({
      viewport: { width: 768, height: 1024 },
      hasTouch: true,
    });
    const tPage = await tabletCtx.newPage();
    await tPage.goto(`${APP_URL}?mode=replay`, { waitUntil: 'load' });
    await waitForCanvasReady(tPage);
    const tabletGeom = await tPage.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      notesVisible: Boolean(document.querySelector('[data-testid="mode-notes-tab"]')?.getBoundingClientRect().width),
      moreVisible: Boolean(document.querySelector('[data-testid="mobile-more-btn"]')?.getBoundingClientRect().width),
    }));
    console.log('Tablet Studio geometry:', tabletGeom);
    assert(
      tabletGeom.scrollW <= tabletGeom.innerW + 1 && tabletGeom.notesVisible && tabletGeom.moreVisible,
      `Tablet layout assertion failed: ${JSON.stringify(tabletGeom)}`
    );
    // The narrow header uses the primary sidebar even on full-width studio pages.
    await tPage.setViewportSize({ width: 1145, height: 896 });
    await tPage.goto(BASE_URL + '/cs2/tactics/');
    const toolbar = tPage.frameLocator('#cs2-tactics-workbench-frame').locator('.work-head');
    await toolbar.locator('.work-picker').first().waitFor();
    const layout = await toolbar.evaluate(header => {
      const source = header.querySelector('.work-picker');
      const score = header.querySelector('.work-map').getBoundingClientRect();
      const actions = header.querySelector('.work-style').getBoundingClientRect();
      return {
        sourceEnd: source.getBoundingClientRect().right,
        selectorWidth: source.offsetWidth,
        scoreStart: score.left, scoreEnd: score.right, actionsStart: actions.left,
        background: getComputedStyle(header).backgroundImage,
      };
    });
    assert(layout.background === 'none' && layout.selectorWidth >= 88 &&
      layout.sourceEnd <= layout.scoreStart && layout.scoreEnd <= layout.actionsStart,
      `Replay toolbar collision: ${JSON.stringify(layout)}`);
    await tPage.locator('.md-header label[for="__drawer"]').click();
    await tPage.waitForFunction(() =>
      document.querySelector('.md-sidebar--primary')?.contains(document.elementFromPoint(50, 160))
    );
    await tPage.mouse.click(1100, 400);
    await tPage.waitForFunction(() => !document.querySelector('#__drawer').checked);
    await tPage.goto(APP_URL + '?mode=replay&theme=light');
    await tPage.getByTestId('stats-drawer-btn').click();
    const badge = tPage.getByTestId('match-stats-drawer').getByText('全买', { exact: true }).first();
    const readable = await badge.evaluate(el => {
      const style = getComputedStyle(el);
      const [r, g, b] = style.color.match(/\d+/g).map(Number);
      return parseFloat(style.fontSize) >= 11 && Math.max(r, g, b) < 130;
    });
    assert(readable, 'Light economy badge needs larger, dark text');
    await tabletCtx.close();
  } finally {
    await browser.close();
  }

  console.log(
    `Errors summary -> console:${consoleErrors.length}, page:${pageErrors.length}, http:${httpErrors.length}, forbiddenCdn:${externalForbiddenRequests.length}`
  );
  if (consoleErrors.length || pageErrors.length || httpErrors.length || externalForbiddenRequests.length) {
    console.error([...consoleErrors, ...pageErrors, ...httpErrors, ...externalForbiddenRequests].join('\n'));
    process.exitCode = 1;
  } else {
    console.log('ALL E2E ASSERTIONS PASSED WITH 0 ERRORS.');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
