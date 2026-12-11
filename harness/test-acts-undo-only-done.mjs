// Closing a recorded state undoes only what opening it really changed (build.mjs ACT_SCRIPT). Maiden Home's menus
// were recorded part way down the page, where opening one took "scrolled-past-header" off the header; the saved page
// never carried that name, so in the copy closing a menu handed it to the header, which kept its scrolled look at the
// top of the page, and our stylesheet tied the open menu's look to the header not carrying it: every visitor got a
// page dimmer 99,100 screens tall, the page came out 891,900 px tall (Shopify measuring, K17, 2026-12-11).
// Usage: node test-acts-undo-only-done.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

const acts = [{ k: 'c', t: ['0'], ch: { 1: { c: [[], ['scrolled']] }, 2: { c: [['open'], []] } }, add: [], u: { again: true } }];
const PAGE = `<!doctype html><html><body><header data-pv-at="1" class="head">h</header><button data-pv-at="0">Shop</button><div data-pv-at="2" class="menu">m</div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const cls = () => page.evaluate(() => [document.querySelector('header').className, document.querySelector('.menu').className]);
  await page.evaluate(() => window.__pvAct(0, 1));
  assert.deepEqual(await cls(), ['head', 'menu open'], 'open: the menu is marked, the header had nothing to lose');
  await page.evaluate(() => window.__pvAct(0, 0));
  assert.deepEqual(await cls(), ['head', 'menu'], 'closed: the header is not handed a name it never carried');
  // A name the page does carry is taken off and put back as before.
  await page.evaluate(() => document.querySelector('header').classList.add('scrolled'));
  await page.evaluate(() => window.__pvAct(0, 1));
  assert.deepEqual(await cls(), ['head', 'menu open']);
  await page.evaluate(() => window.__pvAct(0, 0));
  assert.deepEqual(await cls(), ['head scrolled', 'menu']);
} finally { await browser.close(); }
console.log('acts undo only done: ok');
process.exit(0);
