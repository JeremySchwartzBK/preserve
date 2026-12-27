// The Brand and Tour CTA steps in review (Jeremy, 2026-12-26): after Tour and before Team, shown until the studio
// applies a brand or a CTA (and kept on the Preserve where it was applied), with the Tour CTA box leaving the Tour tab
// while its step shows, "Reset defaults" once a pick changes, and the brand step showing the page as visitors see it.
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
const ID = '9x2arj4e';
const tabs = () => page.locator('#tabs').innerText().then((t) => t.replace(/\s+/g, ' ').trim());
const setUp = async (f) => {
  await page.evaluate(([id, f]) => { const k = 'preserve-demo-v6', db = JSON.parse(localStorage.getItem(k));
    if (f.brand) db.studio.brand = { panel: '#ffffff', ink: '#111111', accent: '#e8622c', onAccent: '#ffffff', shape: 'pill', fonts: {}, applied: { panel: '#ffffff' } }; else delete db.studio.brand;
    if (f.cta) db.studio.cta = { label: 'Book a call', url: 'https://example.com', applied: { label: 'Book a call', url: 'https://example.com' } }; else delete db.studio.cta;
    localStorage.setItem(k, JSON.stringify(db)); }, [ID, f]);
  await page.reload({ waitUntil: 'load' }); await sleep(900);
  await page.evaluate((id) => { location.hash = '#/copy/' + id; }, ID); await sleep(900);
  if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(400); }
};
const tab = async (k) => { await page.locator(`#tabs button[data-t="${k}"]`).click(); await sleep(500); };

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);

await setUp({});
assert.match(await tabs(), /3\. Tour 4\. Brand 5\. Tour CTA 6\. Team$/, 'neither set: Brand and Tour CTA come after Tour, before Team');
await tab('tour');
assert.equal(await page.locator('#panel #ctasum, #panel #cta').count(), 0, 'the Tour tab leaves the CTA to its step');
assert.equal(await page.locator('#panel .brandlink').count(), 0, 'and the brand link to its step');
assert.equal(await page.locator('#panel [data-t2]').last().innerText(), 'Next: Brand', 'Tour leads to Brand');
await tab('brand');
assert.match(await page.locator('#fr').getAttribute('src'), /[?&]visitor/, 'the Brand step shows the page as visitors see it');
assert.match(await page.locator('#panel h2').first().innerText(), /Tour Brand/, 'Brand step heading');
assert.match(await page.locator('#panel').innerText(), /optional/i, 'it says it is optional');
assert.equal(await page.locator('#breset').count(), 0, 'no Reset defaults before anything changes');
await page.fill('[data-bh="accent"]', '#e8622c'); await page.locator('[data-bh="accent"]').dispatchEvent('change'); await sleep(700);
assert.equal(await page.locator('#breset').count(), 1, 'Reset defaults once a pick changes');
await page.locator('#breset').click(); await sleep(700);
assert.equal(await page.locator('[data-bh="accent"]').inputValue(), '#1d1a24', 'Reset defaults puts the standard look back');
assert.equal(await page.locator('#breset').count(), 0, 'and hides itself');
assert.equal(await page.locator('#panel [data-t2]').last().innerText(), 'Next: Tour CTA', 'Brand leads to Tour CTA');
await tab('cta');
assert.match(await page.locator('#fr').getAttribute('src'), /review=[^&]*$/, 'other steps show the review frame');
assert.equal(await page.locator('#panel #scl').count(), 1, 'the Tour CTA step has the button fields, open');
assert.equal(await page.locator('#panel [data-t2]').last().innerText(), 'Next: Add Your Team', 'Tour CTA leads to Team');
// Applying keeps the step on this Preserve; the next time, it's gone.
await page.fill('#scl', 'Book a call'); await page.fill('#scu', 'studio.example'); await sleep(700);
await page.locator('#scapply').click(); await sleep(500);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button[value=ok]').click(); await sleep(700); }
assert.match(await tabs(), /Tour CTA/, 'applied here: the step stays while this Preserve is open');

await setUp({ brand: true });
assert.match(await tabs(), /3\. Tour 4\. Tour CTA 5\. Team$/, 'brand applied: only the Tour CTA step');
await setUp({ cta: true });
assert.match(await tabs(), /3\. Tour 4\. Brand 5\. Team$/, 'CTA applied: only the Brand step');
await tab('tour');
assert.equal(await page.locator('#panel #ctasum').count(), 1, 'with a CTA, the Tour tab shows it folded as before');
await setUp({ brand: true, cta: true });
assert.match(await tabs(), /3\. Tour 4\. Team$/, 'both applied: no extra steps');
await tab('tour');
assert.equal(await page.locator('#panel [data-t2]').last().innerText(), 'Next: Add Your Team', 'Tour leads straight to Team');

assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('app review steps: ok');
