import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { analyzeDiff, formatHtml, startUiServer } from '../dist/index.js';

const root = mkdtempSync(path.join(os.tmpdir(), 'difforder-browser-'));
// Give the commit badges stable IDs in the screenshots.
const date = '2025-02-20T09:00:00Z';
const git = (...args) => execFileSync('git', args, {
  cwd: root, windowsHide: true, stdio: 'ignore',
  env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
});
const write = (file, source) => writeFileSync(path.join(root, file), source + '\n');
const commit = (message) => {
  git('add', '-A');
  git('commit', '--allow-empty', '-m', message);
};

async function checkMenu(page, selector) {
  const fits = await page.locator(selector).evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.top >= 0 &&
      rect.right <= innerWidth && rect.bottom <= innerHeight && el.scrollWidth <= el.clientWidth + 1;
  });
  assert.ok(fits, selector + ' overflow at ' + page.viewportSize().width);
}

async function preview(page, selector, name) {
  if (!process.argv.includes('--screenshots')) return;
  const clip = await page.locator(selector).evaluate((el) => {
    el.getAnimations().forEach((animation) => animation.finish());
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.floor(rect.x) - 40);
    return { x, y: Math.max(0, Math.floor(rect.y) - 60), width: Math.ceil(rect.right) - x + 30, height: Math.ceil(rect.height) + 88 };
  });
  await page.screenshot({ path: 'docs/' + name + '.png', clip, animations: 'disabled' });
}
let server, browser;
try {
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@example.org');
  git('config', 'user.name', 'Review fixture');
  commit('Test literal markup <img src=x> in a commit subject rendered in a narrow column');
  commit('Set up the TypeScript build');
  commit('Refine the public API');
  commit('Add a shared counter module');
  commit('Expose the current value');
  write('counter.ts', 'let count = 1;\n--count;\nexport const gone = 0;\nexport const value = count;');
  write('view.ts', 'import { gone } from "./counter";');
  write('app.ts', 'import { value } from "./counter";');
  commit('Connect the counter to the view');
  git('branch', 'release/next');
  git('checkout', '-b', 'feature');
  write('counter.ts', 'let count = 1;\n++count;\nexport const value = count;');
  write('app.ts', 'import { value } from "./counter";\nexport const text = "</script><img src=x>";');
  commit('Increment before rendering');
  const offline = path.join(root, 'review.html');
  write('review.html', formatHtml(analyzeDiff({ cwd: root, ref: 'main...HEAD', includeDiffText: true })));
  server = await startUiServer({ scanRoot: root, initialRepo: root, projectsFile: path.join(root, '.projects.json'), open: false, port: 0 });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  const errors = [];
  for (const url of [server.url, pathToFileURL(offline).href]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(10000);
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (request) => {
      if (request.url() !== url && !request.url().startsWith(server.url + '/')) errors.push(request.url());
    });
    await page.goto(url);
    const contents = (selector) => page.locator(selector).innerText();
    await page.waitForSelector('table.diff');
    assert.match(await contents('#filename'), /counter\.ts/);
    assert.match(await contents('.diff'), /\+\+count/);
    assert.match(await contents('.diff'), /--count/);
    await page.keyboard.press('x');
    assert.match(await contents('#progressText'), /1 \/ 2/);
    await page.reload();
    await page.waitForSelector('table.diff');
    assert.match(await contents('#progressText'), /1 \/ 2/);
    await page.keyboard.press('j');
    assert.match(await contents('#filename'), /app\.ts/);
    assert.equal(await page.locator('img').count(), 0);
    assert.match(await contents('.diff'), /<img src=x>/);
    await page.click('#viewSplit');
    await page.waitForSelector('.diff.split');
    await page.click('#wrap');
    await page.waitForSelector('.wrapped');
    await page.click('#themeToggle');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.click('#tabs [data-tab="dependencies"]');
    await page.click('#detailPane .jump');
    await page.click('#totals .danger');
    assert.match(await contents('#modal'), /view\.ts/);
    await page.keyboard.press('Escape');
    await page.click('#showImpact');
    await page.click('.node[data-affected]');
    assert.match(await contents('#modal'), /view\.ts/);
    await page.click('#closeDialog');
    await page.click('#expand');
    await page.keyboard.press('Escape');
    await page.click('#zoomIn');
    await page.click('#fit');
    await page.click('.node[data-jump="app.ts"]');
    await page.click('[data-filter="unreviewed"]');
    assert.equal(await page.locator('.entry').count(), 1);
    await page.click('[data-filter="all"]');
    await page.keyboard.press('/');
    await page.keyboard.type('no-matches');
    await page.waitForSelector('#empty:not([hidden])');
    await page.keyboard.press('Escape');
    await page.waitForSelector('table.diff');
    await page.keyboard.press('f');
    assert.equal(await page.locator('aside').isVisible(), false);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('select, datalist').count(), 0);
    await page.click('#sort');
    await checkMenu(page, '#sortMenu');
    if (url === server.url) await preview(page, '#sortMenu', 'sort');
    assert.equal(await page.locator('#sortOptions [aria-selected=true]').getAttribute('data-value'), 'topo');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#sort').getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('#sort:focus').count(), 1);
    await page.click('#sort');
    await page.keyboard.press('t');
    assert.equal(await page.isVisible('#sortMenu'), false);
    assert.match(await contents('#sortLabel'), /Dependency/);
    await page.click('#sort');
    await page.click('#sortOptions [data-value=alpha]');
    assert.match(await contents('.entry:first-of-type'), /app\.ts/);
    if (url === server.url) {
      await page.click('#themeToggle');
      await page.click('#refSelect');
      await checkMenu(page, '#refSelectMenu');
      await preview(page, '#refSelectMenu', 'ranges');
      const rangeSearch = page.locator('#refSelectMenu input');
      assert.equal(await page.locator('#refSelectOptions img').count(), 0);
      await rangeSearch.fill('release/');
      assert.equal(await page.locator('#refSelectOptions .choice').count(), 1);
      await rangeSearch.fill('no-such-match');
      await page.locator('#refSelectMenu').getByText('No matches found').waitFor();
      await rangeSearch.fill('connect the counter');
      const hash = await contents('.commit-hash');
      await rangeSearch.fill(hash);
      assert.equal(await page.locator('#refSelectOptions .choice').count(), 1);
      await page.keyboard.press('Enter');
      await page.waitForSelector('table.diff');
      assert.equal(await contents('#refLabel'), hash + '..HEAD');
      await page.click('#refSelect');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#refSelect:focus').count(), 1);
      await page.click('#refSelect');
      await page.click('#sort');
      assert.equal(await page.isVisible('#refSelectMenu'), false);
      await page.click('.brand');
      assert.equal(await page.isVisible('#sortMenu'), false);
      await page.click('#refSelect');
      await page.click('#refSelectOptions [data-value=staged]');
      await page.getByText('No changes in this comparison').waitFor();
      await page.click('#refSelect');
      await page.click('#refSelectMenu .menu-footer button');
      assert.equal(await page.locator('datalist').count(), 0);
      await page.fill('#customRange', 'rel');
      assert.equal(await page.locator('#branchList button').count(), 1);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      assert.equal(await page.inputValue('#customRange'), 'release/next...HEAD');
      assert.ok(await page.isVisible('#customRange'), 'Keyboard selection keeps the comparison dialog open');
      await page.fill('#customRange', 'HEAD~1..HEAD');
      await page.click('#rangeForm .primary');
      await page.waitForSelector('table.diff');
      await page.click('#refreshLiveBtn');
      await page.waitForSelector('table.diff');
      await page.click('#repoSelect');
      await page.click('#addByPath');
      await page.click('#scanRootBtn');
      await page.click('#scanResults button:first-child');
      await page.waitForSelector('#modal:not([open])', { state: 'attached' });
      await page.waitForSelector('table.diff');
    }
    for (const width of [1280, 1024, 821, 768, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(async () => {
        const problems = [];
        const style = document.body.style;
        const original = style.fontFamily;
        await document.fonts.load('600 14px Inter');
        for (const family of [original, 'Inter']) {
          style.fontFamily = family;
          const label = family || 'system';
          if (document.documentElement.scrollWidth > innerWidth) problems.push(label + ' document');
          for (const selector of ['.appbar', '#fileHead', '.bar', '.graph-head']) {
            const el = document.querySelector(selector);
            if (el.scrollWidth > el.clientWidth + 1) problems.push(label + ' ' + selector);
          }
        }
        style.fontFamily = original;
        return problems;
      });
      assert.deepEqual(overflow, [], 'toolbar overflow at ' + width);
      if (url === server.url) {
        await page.click('#refSelect');
        await checkMenu(page, '#refSelectMenu');
        await page.keyboard.press('Escape');
      }
      if (width <= 820) await page.click('#queueBtn');
      await page.click('#sort');
      await checkMenu(page, '#sortMenu');
      await page.keyboard.press('Escape');
      if (width <= 820) await page.click('#closeQueue');
    }
    await page.click('#queueBtn');
    await page.click('.file[data-jump="counter.ts"]');
    assert.equal(await page.locator('aside').isVisible(), false);
    await page.close();
    console.log('Passed ' + (url === server.url ? 'localhost' : 'offline') + ' review across seven viewport widths');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
  rmSync(root, { recursive: true, force: true });
}
