import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { analyzeDiff, formatHtml, startUiServer } from '../dist/index.js';

const root = mkdtempSync(path.join(os.tmpdir(), 'difforder-browser-'));
const git = (...args) => execFileSync('git', args, { cwd: root, windowsHide: true, stdio: 'ignore' });
const write = (file, source) => writeFileSync(path.join(root, file), source + '\n');
const commit = () => {
  git('add', '-A');
  git('commit', '-m', 'browser fixture');
};
let server, browser;
try {
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@example.org');
  git('config', 'user.name', 'Review fixture');
  write('counter.ts', 'let count = 1;\n--count;\nexport const gone = 0;\nexport const value = count;');
  write('view.ts', 'import { gone } from "./counter";');
  write('app.ts', 'import { value } from "./counter";');
  commit();
  git('checkout', '-b', 'feature');
  write('counter.ts', 'let count = 1;\n++count;\nexport const value = count;');
  write('app.ts', 'import { value } from "./counter";\nexport const text = "</script><img src=x>";');
  commit();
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
    assert.match(await contents('dialog'), /view\.ts/);
    await page.keyboard.press('Escape');
    await page.click('#showImpact');
    await page.click('.node[data-affected]');
    assert.match(await contents('dialog'), /view\.ts/);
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
    await page.selectOption('#sort', 'alpha');
    assert.match(await contents('.entry:first-of-type'), /app\.ts/);
    if (url === server.url) {
      await page.selectOption('#refSelect', 'staged');
      await page.getByText('No changes in this comparison').waitFor();
      await page.selectOption('#refSelect', 'custom');
      await page.fill('#customRange', 'HEAD~1..HEAD');
      await page.click('#rangeForm button');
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
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth ||
        ['.appbar', '#fileHead', '.bar', '.graph-head'].some((s) => {
          const el = document.querySelector(s);
          return el.scrollWidth > el.clientWidth + 1;
        }));
      assert.equal(overflow, false, 'toolbar overflow at ' + width);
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
