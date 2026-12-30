// Run against the locally built MkDocs site. No write requests may leave this context.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { createNotesSyncServer } from '../server/notes-sync-server.mjs';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8000';
assert(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname));
const executablePath = [
  process.env.CHROME_PATH,
  chromium.executablePath(),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((x) => x && fs.existsSync(x));
const browser = await chromium.launch({ executablePath });
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'cs2-workspace-test-'));
const docsDir = path.join(scratch, 'docs');
const mkdocsYml = path.join(scratch, 'mkdocs.yml');
const token = randomUUID();
const api = createNotesSyncServer({ docsDir, mkdocsRoot: scratch, mkdocsYml, token, skipBuild: true });

try {
  const note = path.join(docsDir, 'cs2', 'dust2.md');
  const raw = path.join(docsDir, 'assets', 'notes-raw', 'dust2.txt');
  const manifest = path.join(docsDir, 'assets', 'cs2-notes-manifest.json');
  const preserved = ['uploads/sample.png', 'strats/sample.strat.json'].map((f) => path.join(docsDir, 'assets', f));
  for (const f of [note, ...preserved]) fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(note, '# Test Dust');
  fs.writeFileSync(mkdocsYml, 'nav:\n  - CS2:\n    - Test Dust: cs2/dust2.md\n');
  for (const f of preserved) fs.writeFileSync(f, 'sample');
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const endpoint = 'http://127.0.0.1:' + api.address().port;
  const p = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 } });
  p.setDefaultTimeout(8000);
  await p.addInitScript(() => sessionStorage.setItem('cs2_boot_seen', '1'));
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  let online = false;
  let attempts = 0;
  await p.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== new URL(baseURL).origin) return route.fulfill({ json: {} });
    if (req.method() === 'DELETE') attempts++;
    if (online && /^\/api\/notes(?:\/|$)/.test(url.pathname)) {
      const response = await route.fetch({ url: endpoint + url.pathname, maxRedirects: 0 });
      return route.fulfill({ response });
    }
    if (!['GET', 'HEAD'].includes(req.method())) return route.abort();
    if (url.pathname.endsWith('cs2-notes-capabilities.json')) return route.fulfill({ json: { syncApi: online } });
    return route.continue();
  });
  const frame = p.frameLocator('#cs2-tactics-workbench-frame');
  const by = (id) => frame.getByTestId(id);
  const click = (id) => by(id).click();
  const escape = () => p.keyboard.press('Escape');
  const lib = 'cs2_tactics_custom_strats_v1';
  const boardList = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), lib);
  const open = async (link) => {
    await p.goto('/');
    await p.locator(link).click();
    await by('mode-notes-tab').waitFor();
  };

  // Verify zero overlay buttons and a real interactive/looping 3D canvas.
  const overlaySelector = '.scene-controls, .scene-label, .scene-cameras, .scene-bar, .scene-caption, .scene-description';
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto('/');
  const hero = p.locator('.landing-visual[data-view=model]');
  const canvas = hero.locator('canvas');
  await canvas.waitFor();
  assert.equal(await p.locator(overlaySelector).count(), 0, 'Unexpected 3D overlay controls remained on /');
  const paths = () => p.locator('.md-tabs__link').evaluateAll((links) => links.map((a) => a.pathname));
  assert.deepEqual(await paths(), ['/', '/cs2/', '/cs2/tactics/', '/tag/', '/api/']);
  const initialImage = await canvas.screenshot();
  const bounds = await canvas.boundingBox();
  await p.mouse.move(bounds.x + bounds.width * 0.4, bounds.y + bounds.height * 0.45);
  await p.mouse.down();
  await p.mouse.move(bounds.x + bounds.width * 0.62, bounds.y + bounds.height * 0.58, { steps: 5 });
  await p.mouse.up();
  assert(!initialImage.equals(await canvas.screenshot()), 'Dragging did not rotate the model');
  await canvas.press('Home');
  for (const width of [1152, 1024, 700, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width);
  }
  const drawer = p.locator('.md-nav--primary');
  const checkDrawer = async (prefix) => {
    await p.locator('.md-header label[for=__drawer]').click();
    const items = await drawer
      .locator(':scope > ul > li > a, :scope > ul > li > .md-nav__container > a')
      .evaluateAll((links) => links.map((a) => a.pathname));
    assert.deepEqual(
      items,
      ['', 'cs2/', 'cs2/tactics/', 'tag/', 'api/'].map((route) => prefix + route),
    );
    assert.equal(
      await drawer
        .locator('ul ul a:visible')
        .evaluateAll((links) => links.filter((a) => /\/cs2\/(tactics|editor)\/$/.test(a.pathname)).length),
      0,
    );
    await p.keyboard.press('Escape');
  };
  await checkDrawer('/');
  await p.goto('/en/');
  await canvas.waitFor();
  assert.equal(await p.locator(overlaySelector).count(), 0, 'Unexpected 3D overlay controls remained on /en/');
  assert.deepEqual(await paths(), ['/en/', '/en/cs2/', '/en/cs2/tactics/', '/en/tag/', '/en/api/']);
  await checkDrawer('/en/');
  // Verify continuous auto-looping animation stays active even after dragging.
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.goto('/');
  await canvas.waitFor();
  const loopShotA = await canvas.screenshot();
  await p.waitForTimeout(750);
  const loopShotB = await canvas.screenshot();
  assert(!loopShotA.equals(loopShotB), '3D loop did not animate automatically');
  const lb = await canvas.boundingBox();
  await p.mouse.move(lb.x + lb.width * 0.45, lb.y + lb.height * 0.5);
  await p.mouse.down();
  await p.mouse.move(lb.x + lb.width * 0.58, lb.y + lb.height * 0.46, { steps: 4 });
  await p.mouse.up();
  await p.waitForTimeout(450);
  const afterDragA = await canvas.screenshot();
  await p.waitForTimeout(650);
  const afterDragB = await canvas.screenshot();
  assert(!afterDragA.equals(afterDragB), '3D loop stopped after dragging');
  await p.addInitScript(() => {
    if (location.search !== '?no-webgl') return;
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args);
    };
  });
  await p.goto('/?no-webgl');
  const poster = p.locator('.landing-visual[data-view=poster] .scene-poster');
  await poster.waitFor();
  assert.match(await poster.getAttribute('href'), /mode=strat&map=de_dust2/);
  assert.equal(await p.locator(overlaySelector).count(), 0);
  console.log('Five distinct links, clean looping 3D, mobile layout, English and WebGL fallback passed');

  await p.setViewportSize({ width: 1280, height: 800 });
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await open('.cs2-home a[href*="tool=guide"]');
  assert(
    await p.evaluate(
      () => !performance.getEntriesByType('resource').some((r) => /\/(diorama\.js|scene-core-)/.test(r.name)),
    ),
    '3D resources loaded in the workspace',
  );
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 800 });
    for (const topic of ['replay', 'strat', 'notes']) {
      await click('tour-' + topic);
      for (let i = 0; i < 4; i++) {
        const ring = frame.locator('.guide-marker:visible');
        await ring.waitFor();
        const target = await ring.boundingBox();
        const hint = await frame.locator('.guide-card').boundingBox();
        assert(
          target.y + target.height <= hint.y || hint.y + hint.height <= target.y,
          'Tour covers its target at ' + [width, topic, i],
        );
        if (i === 1 && topic === 'replay') await click('guide-try');
        await click('guide-next');
      }
    }
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('cs2_studio_guide_v1')).length), 3);
  assert.equal((await boardList()).length, 0);
  console.log('Tour completed, no data created');
  await open('a[data-entry="nades"]');
  await by('tricks').waitFor();
  await escape();
  await open('a[data-entry="scout"]');
  await by('scout').waitFor();
  await escape();
  await open('a[data-entry="board"]');
  await click('create-board');
  const original = (await boardList())[0];
  assert(original);
  await click('board-library');
  await frame.locator('.board-options button').nth(0).click();
  await frame.locator('.library-row form input').fill('Workspace test');
  await p.keyboard.press('Enter');
  await frame.locator('.board-options button').nth(1).click();
  const copy = (await boardList())[1];
  assert.equal(copy.title, 'Workspace test · 副本');
  await click('board-library');
  await click('board-delete-' + original.id);
  await escape();
  assert.equal((await boardList()).length, 2);
  await click('board-delete-' + original.id);
  await click('confirm-delete');
  await escape();
  assert.equal(await frame.locator('.work-picker').inputValue(), copy.id);
  await click('active-board-delete');
  await click('confirm-delete');
  assert.equal((await boardList()).length, 0);
  await p.reload();
  await by('create-board').waitFor();
  assert.equal((await boardList()).length, 0);
  console.log('Board rename, copy, cancellation and both delete controls passed');

  await open('a[data-entry="pen"]');
  await click('note-item-dust2');
  await click('note-delete-dust2');
  await click('confirm-delete');
  await by('note-item-dust2').waitFor({ state: 'detached' });
  await p.goto('/cs2/');
  await p.locator('.cs2-map-card[href="dust2/"]').waitFor({ state: 'hidden' });
  await p.locator('.library-intro a[href="editor/"]').click();
  await frame.locator('.note-restore').click();
  await frame.locator('.restore-item').first().click();
  await by('note-item-dust2').waitFor();
  await click('new-note-btn');
  await by('new-note-map').selectOption('de_dust2');
  await click('new-note-tpl-blank');
  assert.equal(await by('note-map-select').inputValue(), 'de_dust2');
  assert.equal((await by('notes-wysiwyg-editor').innerText()).trim(), '');
  assert.equal(
    await by('notes-save-btn')
      .innerText()
      .then((v) => v.replace('●', '').trim()),
    '保存到本机',
  );
  await by('note-title-input').fill('Unpublished draft');
  await click('notes-view-source');
  const md = by('notes-markdown-editor');
  await md.fill('# Test\n\nOne draft');
  await md.evaluate((el) => el.setSelectionRange(8, 11));
  await click('mode-replay-tab');
  await p.waitForTimeout(350);
  await click('mode-notes-tab');
  assert.equal(await by('note-title-input').inputValue(), 'Unpublished draft');
  assert(await md.isVisible());
  assert((await md.inputValue()).includes('One draft'));
  assert.deepEqual(await md.evaluate((el) => [el.selectionStart, el.selectionEnd]), [8, 11]);
  await click('notes-view-wysiwyg');
  const rich = by('notes-wysiwyg-editor');
  await rich.click();
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' survives');
  await click('mode-strat-tab');
  await p.waitForTimeout(350);
  await click('mode-notes-tab');
  assert((await rich.innerText()).includes('One draft survives'));
  await rich.focus();
  await p.keyboard.press('Control+z');
  assert((await rich.innerText()).includes('One draft'));
  assert(!(await rich.innerText()).includes('survives'));
  await click('notes-save-btn');
  await by('notes-status-banner').waitFor();
  await click('sidebar-tab-library');
  await frame
    .locator('[data-testid^="note-item-"]')
    .filter({ hasText: 'Unpublished draft' })
    .locator('.note-delete')
    .click();
  await click('confirm-delete');
  assert.equal(attempts, 0);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('cs2_tactics_custom_notes_v1')).length), 0);
  await rich.focus();
  const nextBody = await rich.innerText();
  assert(!nextBody.includes('One draft'));
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Control+y');
  assert.equal(await rich.innerText(), nextBody);
  console.log('Static removal + restore, draft retention and local-only deletion passed');

  online = true;
  await p.goto('/cs2/editor/');
  await click('note-delete-dust2');
  await click('confirm-delete');
  await frame.locator('.confirm-delete [role=alert]').waitFor();
  assert.equal(fs.readFileSync(note, 'utf8'), '# Test Dust');
  await escape();
  await click('note-settings');
  await frame.locator('.note-config input[type=password]').fill(token);
  await frame.locator('.note-config .btn-primary').click();
  await by('note-title-input').fill('Updated Dust');
  await click('notes-save-btn');
  await by('notes-status-banner').waitFor();
  assert(fs.readFileSync(note, 'utf8').includes('Updated Dust'));
  assert(fs.readFileSync(mkdocsYml, 'utf8').includes('Updated Dust'));
  assert.equal(fs.readFileSync(raw, 'utf8'), fs.readFileSync(note, 'utf8'));
  await click('note-delete-dust2');
  await click('confirm-delete');
  await by('note-item-dust2').waitFor({ state: 'detached' });
  assert.equal(attempts, 2);
  assert(!fs.existsSync(note) && !fs.existsSync(raw));
  assert(!fs.readFileSync(mkdocsYml, 'utf8').includes('dust2.md'));
  assert.deepEqual(JSON.parse(fs.readFileSync(manifest, 'utf8')), []);
  for (const f of preserved) assert.equal(fs.readFileSync(f, 'utf8'), 'sample');
  assert(!(await by('notes-wysiwyg-editor').innerText()).includes('Test Dust'));
  assert(await by('notes-save-btn').isDisabled());
  await click('mobile-more-btn');
  await frame.locator('.work-palette input').fill('新建笔记');
  await p.keyboard.press('Enter');
  await by('new-note-tpl-defense').waitFor();
  await escape();
  await click('mobile-more-btn');
  await frame.locator('.work-palette input').fill('道具');
  await p.keyboard.press('Enter');
  await by('tricks').waitFor();
  console.log('Local API access, save, removal, nav, manifest, asset retention and tool search passed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  if (api.listening) await new Promise((resolve) => api.close(resolve));
  if (
    path.dirname(scratch) === path.resolve(os.tmpdir()) &&
    path.basename(scratch).startsWith('cs2-workspace-test-')
  ) {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
