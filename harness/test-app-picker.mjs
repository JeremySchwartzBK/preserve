// The page picker on New Preserve, in demo mode (?pages gives the demo plan three extra pages): menu pages first,
// sections folded, search, the plan's limit, and the longer wait said up front (Jeremy, 2026-12-07).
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

await page.goto(base + '/?demo&pages', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/new'; }); await sleep(700);
await page.fill('#u', 'minaab.com'); await page.check('#perm'); await page.click('#go'); await sleep(1200);
assert.ok(await page.locator('#pick').isVisible(), 'the picker opens once the address checks out');
assert.equal(await page.locator('.pg').first().textContent(), 'About/about', 'menu pages first');
assert.equal(await page.locator('details.pgroup').count(), 2, 'deeper pages folded by section');
await page.locator('[data-pu$="/about"]').check(); await page.locator('[data-pu$="/work"]').check(); await page.locator('[data-pu$="/contact"]').check(); await sleep(200);
assert.ok(await page.locator('[data-pu$="/journal"]').isDisabled(), 'no more than the plan allows');
assert.match(await page.locator('#eta').textContent(), /two to six hours.*ready to review together/, 'the wait grows with each page, said up front');
await page.locator('[data-pu$="/contact"]').uncheck();
await page.fill('#pq', 'spring'); await sleep(200);
assert.equal(await page.locator('.pg').count(), 1, 'search finds a folded page');
await page.locator('[data-pu$="spring-show"]').check();
await page.click('#go'); await sleep(1500);
const chosen = await page.evaluate(async () => { const { store } = await import('/store.js'); return store.copies().find((x) => /minaab/.test(x.url))?.chosenPages; });
assert.deepEqual(chosen, ['https://minaab.com/about', 'https://minaab.com/work', 'https://minaab.com/journal/spring-show'], 'the Preserve is made with the pages picked');
// Without pages in the plan there is no picker.
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
if (await page.getByText('Continue with Google').count()) { await page.getByText('Continue with Google').click(); await sleep(900); }
await page.evaluate(() => { location.hash = '#/new'; }); await sleep(700);
await page.fill('#u', 'breathpod.com'); await page.check('#perm'); await page.click('#go'); await sleep(1500);
assert.ok(!(await page.locator('#pick').isVisible()), 'no picker without pages in the plan');
assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('ok');
