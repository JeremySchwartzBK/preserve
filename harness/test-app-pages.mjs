// Chosen inner pages in the app's review, in demo mode: page tabs above the preview, each page's own issues, and an inner
// page left out and put back (Jeremy, 2026-12-07; thread "Build capturing chosen inner pages").
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  let p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [], frames = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));

await page.route('https://view.preserve.studio/**', (r) => { frames.push(new URL(r.request().url()).pathname); return r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="font:40px sans-serif">' + new URL(r.request().url()).pathname + '</body>' }); });
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
// Give the demo's Preserve in review an inner page, with one suspected issue on it.
await page.evaluate(async () => {
  const { store } = await import('/store.js');
  const c = store.copy('9x2arj4e');
  c.pages = [{ id: 'home', path: '', title: 'Kosa', url: c.url, leftOut: false }, { id: 'ab12', path: 'about-us', title: 'About', url: c.url + 'about-us', leftOut: false }];
  c.pins.push({ id: 't1', kind: 'tour', body: 'About the residency.', blockId: 'block-1', x: 0.5, y: 0.5, meta: { title: 'About stop' }, at: c.created, pageId: 'ab12', sort: 0 });
  c.pins.push({ id: 't2', kind: 'tour', body: 'The home page.', blockId: 'block-2', x: 0.5, y: 0.5, meta: { title: 'Home stop' }, at: c.created, pageId: 'home', sort: 1 });
  c.pins.push({ id: 'pf1', kind: 'finding', body: 'The slideshow on this page doesn’t move.', blockId: 'block-1', x: 0.5, y: 0.5, layout: 'desktop', meta: { code: 'carousel-static' }, at: c.created, pageId: 'ab12' });
});
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('#tabs button').filter({ hasText: /Look and Feel/ }).click(); await sleep(600);
const tabs = () => page.locator('#ptabs button').evaluateAll((a) => a.map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : '') + (b.classList.contains('out') ? '!' : '')));
assert.deepEqual(await tabs(), ['Home 2*', 'About us 1'], 'page tabs: home first and open, the inner page with its open issue');
const homeIssues = await page.locator('.pins.findings > li').count();
assert.equal(await page.locator('#leaveout').count(), 0, 'the home page can’t be left out');
assert.equal(await page.locator('.pins.findings').getByText('doesn’t move').count(), 0, 'the inner page’s issue isn’t on the home page');
await page.locator('#ptabs button').filter({ hasText: 'About' }).click(); await sleep(900);
assert.ok((await page.locator('#fr').getAttribute('src')).includes('/c/9x2arj4e/about-us/desktop?review='), 'the preview opens the inner page');
assert.equal(await page.locator('.pins.findings > li').count(), 1, 'only that page’s issue is listed');
assert.notEqual(homeIssues, 1, 'home had its own issues');
await page.locator('#leaveout').click(); await sleep(300);
await page.locator('#cdlg button[value="ok"]').click(); await sleep(700);
assert.deepEqual(await tabs(), ['Home 2', 'About us left out*!'], 'left out: marked on its tab');
assert.equal(await page.locator('#putback').count(), 1, 'and it can be put back');
await page.locator('#putback').click(); await sleep(700);
assert.deepEqual(await tabs(), ['Home 2', 'About us 1*'], 'put back');
await page.locator('[data-l="mobile"]').click(); await sleep(900);
assert.ok((await page.locator('#fr').getAttribute('src')).includes('/c/9x2arj4e/about-us/mobile?review='), 'the phone layout stays on the inner page');
// The Tour is one list across pages, in the owner's order, each stop tagged with its page; it can be reordered, and
// Show on another page's stop opens that page.
await page.locator('#tabs button').filter({ hasText: /Tour/ }).click(); await sleep(600);
const stops = () => page.locator('ol.pins.tour > li').evaluateAll((a) => a.map((li) => li.querySelector('b').textContent + ' / ' + [...li.querySelectorAll('small')].map((x) => x.textContent.trim()).filter((t) => t && !/Saved/.test(t)).join(',')));
assert.deepEqual(await stops(), ['About stop / About us page', 'Home stop / Home page'], 'tour: one list across pages, in order, tagged');
await page.locator('[data-down="t1"]').click(); await sleep(600);
assert.deepEqual(await stops(), ['Home stop / Home page', 'About stop / About us page'], 'tour: a stop moved later');
await page.locator('ol.pins.tour > li').filter({ hasText: 'Home stop' }).locator('[data-goto]').click(); await sleep(900);
assert.ok((await page.locator('#fr').getAttribute('src')).includes('/c/9x2arj4e/mobile?review='), 'tour: Show on another page\'s stop opens that page');
assert.deepEqual(await tabs(), ['Home 1*', 'About us'], 'tour: its tab is on');
await page.screenshot({ path: process.env.SHOT || '/tmp/app-pages.png' });
assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('ok');
