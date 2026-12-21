// Which step a Preserve in review opens on (Jeremy, 2026-12-21): Fonts while any font still needs an answer, even
// after a round (the live store counts the first copy as a round, so every Preserve opened on Look and Feel), and
// Look and Feel once nothing on Fonts is waiting. Demo mode; the Kosa Preserve uses an Adobe font.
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
await ctx.route('**/*', (r) => (/^(localhost|127\.0\.0\.1)$/.test(new URL(r.request().url()).hostname) || !/^http/.test(new URL(r.request().url()).protocol) ? r.continue() : r.abort()));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
const KOSA = '#/copy/9x2arj4e';
const closeCard = async () => { if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(500); } };
const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await sleep(900); await closeCard(); };
const onTab = () => page.evaluate(() => document.querySelector('#tabs button.on')?.dataset.t);

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
// As the live store sees it: a round has gone through.
await page.evaluate(() => { const k = 'preserve-demo-v6', db = JSON.parse(localStorage.getItem(k));
  const c = (db.copies || []).find((x) => x.id === '9x2arj4e'); c.lastRoundAt = new Date(Date.now() - 3600e3).toISOString(); localStorage.setItem(k, JSON.stringify(db)); });
await page.reload({ waitUntil: 'load' }); await sleep(900);

await go(KOSA);
assert.equal(await onTab(), 'fonts', 'an Adobe font still to answer: review opens on Fonts');
assert.match(await page.locator('#tabs button[data-t="fonts"]').innerText(), /3/, 'the Fonts step counts two licensed fonts and the Adobe question');
await page.locator('[data-adobeno="1"]').first().click(); await sleep(900);
assert.equal(await onTab(), 'fonts', 'licensed fonts still to answer: still on Fonts');
for (let i = 0; i < 5; i++) {
  const b = page.locator('button[data-font="lookalike"]:not(.on)');
  if (!(await b.count())) break;
  await b.first().click(); await sleep(700);
}
await page.reload({ waitUntil: 'load' }); await sleep(900); await go(KOSA);
assert.equal(await onTab(), 'check', 'nothing left on Fonts: review opens on Look and Feel');

assert.deepEqual(errors, [], 'no screen threw while drawing');
await browser.close(); srv.close();
console.log('app start tab: ok');
