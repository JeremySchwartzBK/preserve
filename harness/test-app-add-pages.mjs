// Adding pages while reviewing a Preserve, in demo mode (Jeremy, 2026-12-29; platform/schema-add-pages.sql): "+ Page"
// after the page tabs opens the site's page picker with the pages already in the Preserve ticked and greyed; the new
// pages show as tabs being made, Accept waits for them, and a page that can't be made is said so.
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
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
await page.route('https://view.preserve.studio/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="font:40px sans-serif">' + new URL(r.request().url()).pathname + '</body>' }));
await page.goto(base + '/?demo&pages&fast', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
const tabs = () => page.locator('#ptabs button').evaluateAll((a) => a.map((b) => b.textContent.trim().replace(/\s+/g, ' ') + (b.classList.contains('on') ? '*' : '') + (b.disabled ? '~' : '')));

// One page so far: the bar shows it, and "+ Page".
assert.deepEqual((await tabs()).map((t) => t.replace(/ \d+\*/, '*')), ['Home*', 'Page'], 'one page: Home and + Page');
await page.locator('#addpg').click(); await sleep(600);
assert.ok(await page.locator('#cdlg[open] h2').filter({ hasText: 'Add pages' }).count(), 'the Add pages card opens');
assert.match(await page.locator('#cdlg .sub').textContent(), /up to three more pages/, 'it says how many are left');
assert.ok(await page.locator('#pgo').isDisabled(), 'nothing picked: Add is off');
await page.locator('#cdlg label.pg', { hasText: 'About' }).locator('input').check();
await page.locator('#cdlg label.pg', { hasText: 'Work' }).locator('input').check();
assert.equal((await page.locator('#pgo').textContent()).trim(), 'Add two pages');
await page.locator('#pgo').click(); await sleep(500);
assert.ok(!(await page.evaluate(() => document.querySelector('#cdlg').open)), 'the card closes');
assert.deepEqual((await tabs()).map((t) => t.replace(/ \d+(\*?)/, '$1')), ['Home*', 'About being made~', 'Work being made~', 'Page'], 'the new pages are being made');

// Accept waits for them.
await page.locator('#tabs button').filter({ hasText: /Team/ }).click(); await sleep(500);
assert.ok(await page.locator('#acc').isDisabled(), 'Accept waits while pages are being made');
assert.ok(await page.getByText('You can accept once your other pages are ready.').count(), 'and says why');
await sleep(2000);
assert.deepEqual((await tabs()).map((t) => t.replace(/ \d+(\*?)/, '$1')), ['Home*', 'About', 'Work', 'Page'], 'ready: ordinary tabs');
await page.locator('#ptabs button', { hasText: 'About' }).click(); await sleep(800);
assert.ok((await page.locator('#fr').getAttribute('src')).includes('/c/9x2arj4e/about/desktop?review='), 'a new page opens in the preview');

// Picking again: the pages already in the Preserve are ticked and greyed, and one more is the last of the allowance.
await page.locator('#addpg').click(); await sleep(600);
assert.equal(await page.locator('#cdlg label.pg.taken').count(), 2, 'pages in the Preserve are ticked and greyed');
assert.match(await page.locator('#cdlg .sub').textContent(), /up to one more page/);
await page.locator('#cdlg button[value=cancel]').click(); await sleep(300);
// A page that can't be made (the demo can't make an address with "notcovered" in it).
await page.evaluate(async () => { const { store } = await import('/store.js'); await store.addPages('9x2arj4e', ['https://hello-world-kosa.squarespace.com/notcovered']); });
await sleep(400);
assert.equal(await page.locator('#addpg').count(), 0, 'the allowance used up: no + Page');
await sleep(1800);
await page.locator('#tabs button').filter({ hasText: /Look and Feel/ }).click(); await sleep(500);
assert.ok(await page.getByText(/We couldn’t preserve the Notcovered page/).count(), 'a page that couldn’t be made is said so');
assert.ok(!(await tabs()).some((t) => /Notcovered/.test(t)), 'and it has no tab');
assert.equal(await page.locator('#addpg').count(), 1, 'the allowance is back for it');

assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('add pages in review: ok');
