// Accept asks to connect Adobe Fonts only when there is no connection (Dave, 2026-12-21): he pasted his key, clicked
// Accept while it was still being checked, and was asked for it again. Demo mode; the Kosa Preserve uses an Adobe
// font, given here the live-site source that makes the review show the real one.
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

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
// adobe: the studio's connection as the live store gives it (null = never connected).
const setUp = async (adobe) => {
  await page.evaluate((a) => { const k = 'preserve-demo-v6', db = JSON.parse(localStorage.getItem(k));
    const c = (db.copies || []).find((x) => x.id === '9x2arj4e');
    for (const f of c.fonts || []) if (f.holder === 'user') f.decision = 'lookalike';
    for (const f of c.fonts || []) if (f.holder === 'platform') f.faces = [{ family: 'omnes-pro', weight: 400, style: 'normal', live: 'https://use.typekit.net/af/abc/000/l?primer=x&fvd=n4&v=3' }];
    db.studio.adobe = a; localStorage.setItem(k, JSON.stringify(db)); }, adobe);
  await page.reload({ waitUntil: 'load' }); await sleep(900);
  await page.evaluate((h) => { location.hash = h; }, KOSA); await sleep(900);
  if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(500); }
  await page.locator('#tabs button[data-t="talent"]').click(); await sleep(500);
};
const acceptCard = async () => {
  await page.locator('#acc').click(); await sleep(700);
  const title = await page.locator('#cdlg[open] h2').first().innerText().catch(() => '');
  await page.locator('#cdlg button.secondary').first().click(); await sleep(500);
  return title;
};

await setUp(null);
assert.equal(await acceptCard(), 'Connect Adobe Fonts?', 'not connected: Accept asks to connect');
await setUp({ state: 'checking', acceptedToo: null, families: {}, connectedAt: new Date().toISOString() });
assert.notEqual(await acceptCard(), 'Connect Adobe Fonts?', 'key pasted and still being checked: Accept does not ask again');
await setUp({ state: 'key-refused', acceptedToo: null, families: {}, connectedAt: new Date().toISOString() });
assert.equal(await acceptCard(), 'Connect Adobe Fonts?', 'a key Adobe refused: Accept still asks');

assert.deepEqual(errors, [], 'no screen threw while drawing');
await browser.close(); srv.close();
console.log('app Adobe accept: ok');
