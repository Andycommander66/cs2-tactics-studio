import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8000';
const browser = await chromium.launch({ executablePath: [process.env.CHROME_PATH, chromium.executablePath(),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p => p && fs.existsSync(p)) });
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(8000);
  const manifest = [
    {slug:'dust2', title:'Dust2', map:'de_dust2'},
    {slug:'mirage', title:'Hidden', map:'de_mirage', hidden:true},
  ];
  await page.route('**/cs2-notes-manifest.json', route => route.fulfill({json:manifest}));
  await page.addInitScript(() => {
    localStorage.setItem('cs2_tactics_custom_notes_v1', JSON.stringify([{slug:'mirage', title:'Stale', hidden:false}]));
    localStorage.setItem('cs2_tactics_hidden_notes_v1', '{"mirage":false}');
  });
  await page.goto('/tag/');
  await page.locator('.md-tabs__link').filter({hasText:/^\s*CS2 战术库\s*$/}).hover();
  const cards = page.locator('#cs2-hm-grid a');
  await cards.first().waitFor();
  assert.equal(await cards.count(), 1);
  assert.match(await cards.first().getAttribute('href'), /dust2/);
  manifest[1].hidden = false;
  await page.evaluate(() => window.postMessage({type:'cs2-tactics:notes-updated'}, location.origin));
  await cards.nth(1).waitFor();
  console.log('Visibility and restore OK');

  await page.goto('/cs2/tactics/');
  const frame = page.frameLocator('#cs2-tactics-workbench-frame');
  await frame.getByTestId('hub-link').waitFor();
  assert.equal(await page.locator('#cs2-workbench-nav').count(),0);
  await frame.getByTestId('scout-btn').click();
  const scout = frame.getByTestId('scout');
  await scout.locator('canvas[width="1024"]').waitFor();
  await scout.getByLabel('Side').selectOption('T');
  await scout.getByLabel('Rounds').selectOption('Buy');
  const roundButtons = scout.getByRole('button', { name: /^R[0-9]+$/ });
  await roundButtons.first().waitFor();
  assert.ok(await scout.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  if ((await roundButtons.count()) > 1) {
    await roundButtons.first().click();
    assert.equal(await roundButtons.first().getAttribute('aria-pressed'), 'false');
  }
  await scout.getByText('▶').click();
  await page.waitForTimeout(400);
  assert.ok(Number(await scout.getByLabel('Time').inputValue()) > 0);
  if (process.env.QA_DIR) await scout.screenshot({path:process.env.QA_DIR + '/scout.png'});
  await scout.getByText(/关闭/).click();
  console.log('Scout OK');

  await page.goto('/cs2/tactics/?mode=strat&map=de_dust2');
  await frame.getByTestId('hub-link').waitFor();
  await frame.getByTestId('pro-lineups-btn').waitFor();
  await frame.getByTestId('pro-lineups-btn').click();
  await frame.getByTestId('catalog-btn').click();
  const catalog = frame.getByTestId('tricks');
  await catalog.getByLabel('Map').selectOption('dust2');
  await catalog.getByLabel('Type').selectOption('smokes');
  await catalog.getByRole('searchbox').fill('mid');
  if (process.env.QA_DIR) await frame.getByTestId('pro-lineups-popover').screenshot({path:process.env.QA_DIR + '/tricks.png'});
  await catalog.getByText(/插入路线/).first().click();
  assert.equal(await catalog.count(),0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cs2_tactics_custom_strats_v1') || '[]'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].map, 'de_dust2');
  assert.ok(saved[0].utilities.some(item => item.label.toLowerCase().includes('mid')));
  console.log('Lineups and automatic copy OK');

  await page.setViewportSize({width:390,height:844});
  await page.goto('/en/cs2/editor/');
  const hub = frame.getByTestId('hub-link');
  await hub.waitFor();
  assert.equal(await hub.getAttribute('href'),'/en/cs2/');
  await hub.click();
  await page.waitForURL('**/en/cs2/');
  console.log('Mobile hub OK');

  await page.route('**/rounds-test', route => route.fulfill({ contentType:'text/html', body:'<body></body>' }));
  await page.goto('/rounds-test');
  await page.setViewportSize({width:1200,height:850});
  await page.evaluate(() => {
    document.body.innerHTML = '<details><summary>Round</summary><div class="cs2-tactics-embed" data-present="1" data-mode="strat"></div></details>'.repeat(51);
  });
  await page.addStyleTag({url:'/stylesheets/cs2-tactics-embed.css'});
  await page.addScriptTag({url:'/javascripts/cs2-tactics-embed.js'});
  await page.waitForTimeout(300);
  assert.equal(await page.locator('iframe').count(),0);
  await page.locator('summary').first().click();
  await page.frameLocator('iframe').locator('canvas').first().waitFor();
  assert.equal(await page.locator('iframe').count(),1);
  await page.locator('summary').first().click();
  await page.locator('iframe').waitFor({state:'detached'});
  await page.locator('summary').first().click();
  await page.frameLocator('iframe').locator('canvas').first().waitFor();
  assert.equal(await page.locator('iframe').count(),1);
  const reopened = page.frameLocator('iframe');
  await reopened.getByTestId('view-mode-edit').click();
  await reopened.getByTestId('strat-toolbar').waitFor();
  await page.locator('summary').first().click();
  assert.equal(await page.locator('iframe[data-keep-alive]').count(), 1);
  assert.deepEqual(errors,[]);
  console.log('51 embeds OK');
} finally {
  await browser.close();
}
