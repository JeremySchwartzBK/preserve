// The phone-menu test, run on a live page (check.mjs probePhoneMenu; gate.mjs asks it before holding a Preserve for
// "burger menu does not open"). A page whose button is named for a menu and opens nothing answers "fail", so the gate
// knows the copy's silent button is the page as it stands (a Webflow site with an unseen "menu" button at the foot of
// the screen, never-seen round, 2026-12-22); a page whose button opens a panel answers "pass", so a copy whose menu
// stays shut is still held; a page with no such button answers "n/a".
// Usage: node test-phone-menu-live-too.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch } from './lib.mjs';
import { probePhoneMenu, menuLostLinks, menuMisplaced, menuFootOff } from './check.mjs';

const page = (btn, script) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>
body{margin:0;font:16px sans-serif} .hero{height:1200px;background:#235;color:#fff;padding:20px}
.menu-button{position:fixed;right:10px;bottom:20px;width:44px;height:44px}
.panel{display:none;position:fixed;inset:0;background:#fff} .panel.open{display:block}
</style></head><body><div class="hero">A meeting</div>${btn}
<div class="panel" id="panel"><a href="/a">One</a><a href="/b">Two</a><a href="/c">Three</a></div>
<script>${script}</script></body></html>`;
const BTN = '<div class="menu-button" aria-label="menu" role="button" tabindex="0"></div>';
const PAGES = {
  '/silent': page(BTN, ''),
  '/opens': page(BTN, `document.querySelector('.menu-button').addEventListener('click', () => document.getElementById('panel').classList.toggle('open'));`),
  '/none': page('', ''),
  '/tall': page(BTN, `document.querySelector('.menu-button').addEventListener('click', () => { const p = document.getElementById('panel'); p.style.cssText = 'inset:0 0 auto 0;height:calc(100% + 55px)'; p.classList.add('open'); });`),
  '/empty': page(BTN, `document.querySelector('.menu-button').addEventListener('click', () => { const p = document.getElementById('panel'); p.innerHTML = ''; p.classList.add('open'); });`),
};
const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(PAGES[q.url] || ''); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const at = 'http://127.0.0.1:' + server.address().port;
const browser = await launch();
try {
  assert.equal(await probePhoneMenu(browser, at + '/silent'), 'fail', 'a button named for a menu that opens nothing');
  assert.equal(await probePhoneMenu(browser, at + '/opens'), 'pass', 'a button that opens a panel');
  assert.equal(await probePhoneMenu(browser, at + '/none'), 'n/a', 'no menu button');
  // The menu opens without its links (Tenn Travel): the live one's words are missing from the copy's.
  const [full, empty] = [await probePhoneMenu(browser, at + '/opens', { list: true }), await probePhoneMenu(browser, at + '/empty', { list: true })];
  assert.deepEqual([full.state, full.items], ['pass', ['one', 'two', 'three']]); assert.deepEqual([empty.state, empty.items], ['pass', []]);
  assert.equal(menuLostLinks(full.items, empty.items).length, 3, 'a menu without its links is a loss');
  assert.equal(menuLostLinks(full.items, full.items).length, 0, 'the same menu is not');
  assert.equal(menuLostLinks(['home', 'shop', 'sale', 'about'], ['home', 'shop', 'log in']).length, 0, 'nor one that lacks a few');
  // A menu with all its links, laid out otherwise (Element Matcha: no panel round them, pushed into the header bar).
  const good = { shop: [20, 180, 90], wholesale: [20, 180, 140], explore: [20, 180, 195] };
  assert.equal(menuMisplaced(good, { shop: [45, 70, 90], wholesale: [45, 70, 130], explore: [45, 70, 200] }).length, 3, 'links standing elsewhere across the window');
  assert.equal(menuMisplaced(good, { shop: [20, 180, 50], wholesale: [20, 180, 100], explore: [20, 180, 155] }).length, 0, 'the whole menu a little higher is the same menu');
  assert.equal(menuMisplaced(good, { shop: [20, 120, 90], wholesale: [20, 120, 140], explore: [20, 120, 195] }).length, 0, 'nor do shorter boxes of the same words from the same edge count');
  assert.equal(full.at && Object.keys(full.at).length, full.items.length, 'each link of the menu is placed');
  // A menu that runs past the window's foot (Glacier Gaming), and one that ends there or is a short drop-down.
  const tall = await probePhoneMenu(browser, at + '/tall', { list: true });
  assert.deepEqual([full.foot, tall.foot], [0, 55]);
  assert.deepEqual([menuFootOff(full.foot, tall.foot), menuFootOff(0, 0), menuFootOff(-300, -350), menuFootOff(null, 55), menuFootOff(0, null)], [55, 0, 0, 0, 0]);
  console.log('ok: the phone-menu test answers for a live page');
} finally { await browser.close(); server.close(); }
