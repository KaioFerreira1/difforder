import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startUiServer } from '../dist/server.js';

const home = realpathSync.native(mkdtempSync(join(tmpdir(), 'difforder picker ')));
const projectsFile = join(home, 'projects.json');
const options = { projectsFile, initialRepo: home, scanRoot: home, port: 0, open: false };
const errors = [];
let server, browser;
try {
  for (const name of ['Checkout', 'Design system', 'Gateway', 'Dashboard']) {
    const repo = join(home, name);
    const git = (...args) => execFileSync('git', ['-C', repo, ...args], { windowsHide: true, stdio: 'ignore' });
    execFileSync('git', ['init', '-b', 'main', repo], { stdio: 'ignore' });
    writeFileSync(join(repo, 'pricing.ts'), 'export const subtotal = (qty: number, price: number) => qty * price;\n');
    writeFileSync(join(repo, 'checkout.ts'), 'import { subtotal } from "./pricing";\nexport const total = subtotal(2, 15);\n');
    git('add', '-A');
    git('-c', 'user.name=Example', '-c', 'user.email=test@example.org', 'commit', '-m', 'Initial prices');
    if (name !== 'Design system') {
      git('switch', '-c', name === 'Checkout' ? 'feat/coupons' : 'dev');
      writeFileSync(join(repo, 'pricing.ts'), 'export const subtotal = (qty: number, price: number, discount = 0) => qty * price - discount;\n');
      writeFileSync(join(repo, 'checkout.ts'), 'import { subtotal } from "./pricing";\nexport const total = subtotal(2, 15, 5);\n');
    }
  }
  server = await startUiServer(options);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const page = await browser.newPage({ viewport: { width: 1350, height: 800 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(7000);
  const click = (s) => page.click(s);
  const row = (name) => page.locator('.project-row').filter({ hasText: name });
  async function more(name) {
    if (!await page.isVisible('#projects')) await click('#repoSelect');
    await row(name).locator('.project-more').click();
  }
  async function add(name) {
    await click('#repoSelect');
    await click('#addByPath');
    await page.fill('#scanRootInput', join(home, name));
    await click('#linkProject');
    await page.waitForSelector('#modal:not([open])', { state: 'attached' });
    await page.waitForFunction(() => document.querySelector('#liveStatus').textContent.endsWith('ms'));
  }
  await page.goto(server.url);
  await page.waitForSelector('#showProjects');
  // Only the system window is simulated. The linked folder, API, project
  // list, cancellation and empty state all run through the live application.
  let picks = 0;
  const plain = mkdtempSync(join(home, 'Empty project '));
  await page.route('**/api/projects', async (route) => {
    if (route.request().postDataJSON()?.op !== 'pick') return route.continue();
    picks++;
    if (picks === 1) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ json: { folder: join(home, 'Gateway') } }).catch(() => {});
    } else await route.fulfill({ json: { folder: plain } });
  });
  await click('#openRepo');
  await click('#cancelPicker');
  await click('#openRepo');
  await page.waitForSelector('#checkGit');
  assert.equal(await page.innerText('#refLabel'), 'No Git');
  assert.equal(existsSync(join(plain, '.git')), false);
  await click('#repoSelect');
  await row('Empty project').getByText('No Git').waitFor();
  await more('Empty project');
  await click('[data-project-action=remove]');
  await click('#confirmRemove');
  await page.waitForSelector('#showProjects');
  await page.unroute('**/api/projects');
  assert.equal(picks, 2);
  assert.ok(existsSync(plain));
  for (const name of ['Design system', 'Gateway', 'Dashboard', 'Checkout']) await add(name);
  await click('#refSelect');
  await click('#refSelectOptions [data-value="working"]');
  await page.waitForSelector('table.diff');
  await click('#viewSplit');
  await click('#markBtn');
  await click('#nextBtn');
  await click('#sort');
  await click('#sortOptions [data-value=alpha]');
  const selected = await page.innerText('#filename strong');
  await page.keyboard.press('Control+p');
  await more('Checkout');
  await click('[data-project-action=pin]');
  await more('Design system');
  await click('[data-project-action=pin]');
  await row('Checkout').dragTo(row('Design system'));
  await page.waitForFunction(() => document.querySelector('.project-row strong').textContent === 'Checkout');
  await more('Checkout');
  await click('[data-project-action=edit]');
  await page.fill('#projectName', 'Checkout API');
  await click('#projectIcons [title=cube]');
  await click('#projectColors [title=accent]');
  await click('#editProject .primary');
  await page.waitForFunction(() => document.querySelector('#repoLabel').textContent === 'Checkout API');
  await click('#repoSelect');
  await page.fill('#projectSearch', 'gate');
  assert.equal(await page.locator('.project-row').count(), 1);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#repoLabel').textContent === 'Gateway');
  await click('#refSelect');
  await click('#refSelectOptions [data-value="working"]');
  await page.waitForSelector('table.diff');
  await click('#viewUnified');
  assert.equal(await page.locator('#sort').getAttribute('value'), 'topo');
  await click('#repoSelect');
  await row('Checkout API').locator('.project-open').click();
  await page.waitForSelector('table.split');
  assert.equal(await page.innerText('#filename strong'), selected);
  await server.close();
  server = await startUiServer(options);
  await page.goto(server.url);
  await page.waitForSelector('table.split');
  assert.equal(await page.innerText('#filename strong'), selected);
  assert.match(await page.innerText('#progressText'), /1/);
  assert.equal(await page.locator('#sort').getAttribute('value'), 'alpha');
  assert.equal(await page.locator('#refSelect').getAttribute('value'), 'working');
  await page.keyboard.press('t');
  await click('#repoSelect');
  await page.waitForFunction(() => document.querySelectorAll('.change-count').length === 3);
  if (process.argv.includes('--screenshots')) {
    await page.screenshot({ path: 'docs/projects.png', animations: 'disabled' });
    await click('#themeToggle');
    await click('#repoSelect');
    await page.waitForSelector('.clean-tree');
    await page.screenshot({ path: 'docs/projects-light.png', animations: 'disabled' });
  }
  for (const width of [1024, 821, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 710 });
    await page.waitForFunction(() => {
      const r = document.querySelector('#projects').getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0;
    });
  }
  await more('Checkout API');
  await click('[data-project-action=remove]');
  await click('#confirmRemove');
  await page.waitForSelector('#showProjects');
  assert.ok(existsSync(join(home, 'Checkout', 'pricing.ts')));
  assert.deepEqual(errors, []);
  console.log('Project picker, search, drag, editing, session restore on a new port and unlink passed.');
} finally {
  await browser?.close();
  await server?.close();
  rmSync(home, { recursive: true, force: true });
}
