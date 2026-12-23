import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { analyzeDiff, formatHtml, startUiServer } from '../dist/index.js';
import { ProjectStore } from '../dist/projects.js';

const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'difforder settings ')));
const repo = join(home, 'Checkout');
const projectsFile = join(home, 'projects.json');
const errors = [];
const cli = (...args) => execFileSync(process.execPath, ['dist/bin.js','settings', ...args],
  { env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8', windowsHide: true, stdio: 'pipe' });
const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'ignore', windowsHide: true });
let browser, server;
try {
  cli('set', 'appearance.theme', 'midnight');
  const profile = join(home, 'profile.json');
  cli('export', profile);
  cli('reset');
  assert.match(cli('list'), /appearance.theme = dark/);
  cli('import', profile);
  assert.match(cli('list'), /appearance.theme = midnight/);
  assert.throws(() => cli('set', 'appearance.theme', 'broken'));
  cli('reset');
  execFileSync('git', ['init','-b','main',repo], { stdio:'ignore' });
  writeFileSync(join(repo,'pricing.ts'), 'export const cost = 10;\n');
  writeFileSync(join(repo,'checkout.ts'), 'import { cost } from "./pricing";\nexport const total = cost;\n');
  git('add','-A');
  git('-c','user.name=Example','-c','user.email=test@example.org','commit','-m','Add prices');
  writeFileSync(join(repo,'pricing.ts'), 'export const cost = 20;\n');
  writeFileSync(join(repo,'checkout.ts'), 'import { cost } from "./pricing";\nexport const total = cost * 2;\n');
  const library = new ProjectStore(projectsFile);
  const id = library.change({ op:'add', path:repo }).active;
  const file = join(home, 'review.html');
  const html = formatHtml(analyzeDiff({cwd: repo, includeDiffText:true}));
  assert.ok(!html.includes(home) && !html.includes(id));
  writeFileSync(file, html);
  server = await startUiServer({ initialRepo:repo, projectsFile, port:0, open:false });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  for (const url of [server.url, pathToFileURL(file).href]) {
    const live = url === server.url;
    const page = await browser.newPage({viewport:{width:1330,height:866}, reducedMotion:'no-preference'});
    page.setDefaultTimeout(8000);
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (req) => { if (req.url() !== url && !req.url().startsWith(server.url + '/')) errors.push(req.url().slice(0,100)); });
    const click = (selector) => page.click(selector);
    const press = (key) => page.keyboard.press(key);
    const tab = (id) => click('[data-section="' + id + '"]');
    const field = (id) => '[data-field="' + id + '"]';
    const option = (id, val) => click(field(id) + '[data-value="' + val + '"]');
    const root = (key) => page.locator('html').getAttribute('data-' + key);
    const shot = async (name, selector = '#preferences') => {
      if (!live || !process.argv.includes('--screenshots')) return;
      await page.mouse.move(0,0);
      await page.evaluate(() => document.fonts.ready);
      await page.locator(selector).screenshot({path:'docs/' + name + '.png', animations:'disabled'});
    };
    await page.goto(live ? url + '/#settings' : url);
    await page.waitForSelector('table.diff');
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.fonts.check('13px "JetBrains Mono"')));
    if (!live) await click('#settingsBtn');
    else await page.waitForSelector('#preferences [data-scope=project]');
    await shot('settings');
    assert.equal(await page.locator('select, datalist').count(),0);
    for (const theme of ['light','oled','graphite','system','midnight']) {
      await option('appearance.theme',theme);
      assert.equal(await root('theme'),theme === 'system' ? 'light' : theme);
    }
    await option('appearance.accent','violet');
    await click('#select-appearance-motion');
    await click('#preferences .choice[data-value="enhanced"]');
    assert.equal(await root('motion'),'enhanced');
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.waitForSelector('html[data-motion=reduced]');
    await page.emulateMedia({ reducedMotion:'no-preference' });
    await click('#select-appearance-codeFont');
    await shot('fonts');
    await click('#preferences .choice[data-value="Fira Code"]');
    await click('[aria-label="Increase Code size"]');
    assert.match(await page.locator('table.diff').evaluate((el) => getComputedStyle(el).fontFamily),/Fira Code/);
    assert.equal(await page.locator('table.diff').evaluate((el) => getComputedStyle(el).fontSize),'14px');
    await tab('accessibility');
    await click(field('accessibility.highContrast'));
    assert.equal(await root('high-contrast'),'true');
    await click('#select-accessibility-colorPalette');
    await click('#preferences .choice[data-value="blue / orange"]');
    await shot('contrast');
    await click(field('accessibility.highContrast'));
    await tab('keyboard');
    await click(field('keyboard.mark'));
    await press('j');
    assert.match(await page.innerText('#saveStatus'),/already assigned/);
    await click(field('keyboard.mark'));
    await press('m');
    await tab('graph');
    await option('graph.direction','vertical');
    await click(field('graph.minimap'));
    await page.fill('#settingsSearch','line numbers');
    await click(field('editor.lineNumbers'));
    assert.equal(await root('line-numbers'),'false');
    await tab('appearance');
    if (live) {
      await click('[data-scope=project]');
      await option('appearance.theme','graphite');
      await page.waitForFunction(() => document.querySelector('#saveStatus').textContent === 'Changes saved');
      const saved = JSON.parse(readFileSync(join(home,'settings.json'),'utf8'));
      assert.equal(saved.values['appearance.theme'],'midnight');
      assert.equal(saved.projects[id]['appearance.theme'],'graphite');
    }
    for (const width of [1024,755,680,390,320]) {
      await page.setViewportSize({width,height:670});
      for (const id of ['appearance','keyboard','accessibility','editor','review','graph','about']) {
        await tab(id);
        assert.ok(await page.locator('#settingsBody').evaluate((el) => el.scrollWidth <= el.clientWidth + 1 &&
          el.getBoundingClientRect().right <= innerWidth), 'Settings overflow in ' + id + ' at ' + width);
      }
    }
    await page.setViewportSize({width:1330,height:866});
    await press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id),'settingsBtn');
    await press('m');
    assert.match(await page.innerText('#progressText'),/1 \/ 2/);
    await press('Control+Shift+p');
    await shot('palette','#palette');
    await page.fill('#palette input','high contrast');
    await press('Enter');
    assert.equal(await root('high-contrast'),'true');
    assert.equal(await page.locator('dialog[open]').count(),0);
    assert.equal(await page.evaluate(() => document.activeElement.closest('dialog') === null),true);
    await press('Control+,');
    await page.waitForSelector('#preferences[open]');
    if (live) await page.waitForFunction(() => document.querySelector('#saveStatus').textContent === 'Changes saved');
    await page.reload();
    await page.waitForSelector('table.diff');
    assert.equal(await root('theme'),live ? 'graphite':'midnight');
    assert.equal(await root('high-contrast'),'true');
    await page.close();
    console.log('Preferences, shortcuts, palette, fonts and responsive layouts passed for ' + (live ? 'localhost' : 'offline'));
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server?.close();
  rmSync(home,{recursive:true, force:true, maxRetries:6});
}
