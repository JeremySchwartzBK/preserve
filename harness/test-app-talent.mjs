// The app's Talent tab, in demo mode: a person saved there is still listed after switching to Tools and back. It used to
// vanish, because the switch redrew the panel from the Preserve as it was when first drawn (Jeremy, 2026-12-07).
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

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
// The demo store changes a Preserve in place, so a copy held from earlier stays current. The real database store builds new
// ones on every refresh, which is what made the bug. Make the demo hand out snapshots too (writes still go to the real one).
await page.evaluate(async () => {
  const { store } = await import('/store.js');
  const real = store.copy.bind(store), snap = (id) => { const c = real(id); return c && JSON.parse(JSON.stringify(c)); };
  store.copy = snap;
  for (const f of ['addPin', 'updatePin', 'removePin']) { const o = store[f].bind(store); store[f] = (...a) => { store.copy = real; try { return o(...a); } finally { store.copy = snap; } }; }
});
await page.locator('#tabs button, .tabs button, button').filter({ hasText: /^(\d\. )?Team$/ }).first().click(); await sleep(700);
await page.locator('#addcr').click(); await sleep(300);
const row = page.locator('.cred').last();
await row.locator('[data-f="role"]').fill('Photography'); await row.locator('[data-f="name"]').fill('Ada Test'); await row.locator('[data-f="name"]').blur(); await sleep(900);
assert.equal(await page.locator('.cred [data-f="name"]').evaluateAll((a) => a.filter((x) => x.value === 'Ada Test').length), 1, 'the person is listed after saving');
await page.locator('[data-tk="tool"]').click(); await sleep(500);
assert.equal(await page.locator('.cred [data-f="name"]').evaluateAll((a) => a.filter((x) => x.value === 'Ada Test').length), 0, 'a person is not listed under Tools');
await page.locator('[data-tk="person"]').click(); await sleep(500);
assert.equal(await page.locator('.cred [data-f="name"]').evaluateAll((a) => a.filter((x) => x.value === 'Ada Test').length), 1, 'the saved person is still listed after Tools and back');
assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('ok');
