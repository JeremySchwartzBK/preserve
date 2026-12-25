// The prompt before Accept (Jeremy, 2026-12-25): a studio with no brand or no Tour CTA applied hears that it can add
// them, just before the card that says the Preserve can't be changed; "Set it up" opens that part of Settings and Back
// returns; Esc does nothing; "Skip for now" carries on to Accept and the prompt never shows again.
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
const ID = '9x2arj4e', KOSA = '#/copy/' + ID;
const title = () => page.locator('#cdlg[open] h2').first().innerText().catch(() => '');
const card = () => page.locator('#cdlg[open]').innerText().catch(() => '');
const setUp = async (f) => {
  await page.evaluate(([id, f]) => { const k = 'preserve-demo-v6', db = JSON.parse(localStorage.getItem(k));
    const c = (db.copies || []).find((x) => x.id === id);
    for (const x of c.fonts || []) if (x.holder === 'user') x.decision = 'lookalike';
    for (const x of c.fonts || []) if (x.holder === 'platform') x.faces = [];
    db.studio.adobe = { state: 'connected', acceptedToo: true, families: {}, connectedAt: new Date().toISOString() };
    db.studio.acceptSkipped = f.skipped;
    if (f.brand) db.studio.brand = { panel: '#ffffff', ink: '#111111', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill', fonts: {}, applied: { panel: '#ffffff' } }; else delete db.studio.brand;
    if (f.cta) db.studio.cta = { label: 'Book a call', url: 'https://example.com', applied: { label: 'Book a call', url: 'https://example.com' } }; else delete db.studio.cta;
    localStorage.setItem(k, JSON.stringify(db)); }, [ID, f]);
  await page.reload({ waitUntil: 'load' }); await sleep(900);
  await page.evaluate((h) => { location.hash = h; }, KOSA); await sleep(900);
  if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(500); }
  await page.locator('#tabs button[data-t="talent"]').click(); await sleep(500);
};
const press = async () => { await page.locator('#acc').click(); await sleep(700); return title(); };
const shut = async () => { await page.keyboard.press('Escape'); await sleep(400); };

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);

await setUp({ skipped: false });
assert.equal(await press(), 'Add your brand and a Tour CTA?', 'neither set: one prompt names both');
assert.match(await card(), /before or after you accept/, 'it says both can still be added after accepting');
await page.screenshot({ path: process.env.SHOT || '/tmp/accept-prompt.png' });
await shut();
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).copies.find((x) => x.id === '9x2arj4e').status), 'review', 'Esc accepts nothing');
assert.equal(await press(), 'Add your brand and a Tour CTA?', 'Esc is not a skip');
await page.locator('#cdlg[open] button[value=ok]').click(); await sleep(900);
assert.match(await page.evaluate(() => location.hash), /^#\/settings\/brand\/9x2arj4e$/, 'Set it up opens Branding');

await setUp({ skipped: false, brand: true });
assert.equal(await press(), 'Add a Tour CTA?', 'brand applied: only the CTA');
await page.locator('#cdlg[open] button[value=ok]').click(); await sleep(900);
assert.match(await page.evaluate(() => location.hash), /^#\/settings\/cta\/9x2arj4e$/, 'Set it up opens the Tour CTA');

await setUp({ skipped: false, cta: true });
assert.equal(await press(), 'Add your brand?', 'CTA applied: only the brand');
await shut();

await setUp({ skipped: false, brand: true, cta: true });
assert.match(await press(), /^Accept/, 'both set: straight to Accept');
await shut();

await setUp({ skipped: false });
await press(); await page.locator('#cdlg[open] button[value=cancel]').click(); await sleep(700);
assert.match(await title(), /^Accept/, 'Skip for now carries on to Accept');
await shut();
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).studio.acceptSkipped), true, 'the skip is remembered');
await page.reload({ waitUntil: 'load' }); await sleep(900);
await page.evaluate((h) => { location.hash = h; }, KOSA); await sleep(900);
await page.locator('#tabs button[data-t="talent"]').click(); await sleep(500);
assert.match(await press(), /^Accept/, 'after one skip it never shows again');
await shut();

assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('app accept prompt: ok');
