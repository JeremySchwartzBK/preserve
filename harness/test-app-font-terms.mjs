// Fonts covered by the Terms of Use (Jeremy, 2026-12-30): a Preserve started under the terms doesn't ask "I have the
// rights" for each of the site's own fonts. They are kept, Accept doesn't wait for them, and the Fonts step lists only
// Adobe fonts that need something, with a small "Use a substitute font" on Look and Feel. Every start screen has the
// terms line. Preserves started before the terms (and the app while they're off) ask per font as before.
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
const ID = '9x2arj4e';   // kosa: Omnes Pro (Adobe), Malamocco and That That New Pixel (the site's own), GT Standard (uploaded)
const panel = () => page.locator('#panel').innerText().then((t) => t.replace(/\s+/g, ' '));
const tabs = () => page.locator('#tabs').innerText().then((t) => t.replace(/\s+/g, ' ').trim());
const tab = async (k) => { await page.locator(`#tabs button[data-t="${k}"]`).click(); await sleep(500); };
const open = async () => {
  await page.evaluate((id) => { location.hash = '#/copy/' + id; }, ID); await sleep(1000);
  if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(400); }
};
const shots = process.env.SHOTS;

// Before the terms: the per-font question, and Accept waits for it.
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await open();
assert.match(await panel(), /I have the rights/, 'terms off: asks per font');
await tab('talent');
assert.equal(await page.locator('#acc').isDisabled(), true, 'terms off: Accept waits for the fonts');
await page.evaluate(() => { location.hash = '#/new'; }); await sleep(600);
assert.doesNotMatch(await page.locator('#app').innerText(), /Terms of Use/, 'terms off: no terms line');

// Under the terms.
await page.evaluate(() => localStorage.clear());
await page.goto(base + '/?demo&terms', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/new'; }); await sleep(600);
assert.match(await page.locator('#app').innerText(), /By starting a Preserve, you agree to our Terms of Use, including that you have the right to use the fonts/, 'New Preserve: the terms line');
if (shots) await page.screenshot({ path: `${shots}/1-new-preserve.png` });
await open();
assert.match(await tabs(), /^1\. Fonts 1 2\. Look and Feel/, 'Fonts step for the Adobe font only, one thing to answer');
const f1 = await panel();
assert.match(f1, /Omnes Pro/, 'the Adobe font is listed');
assert.doesNotMatch(f1, /Malamocco|I have the rights|Licensed fonts/, 'the site’s own fonts are not asked about');
if (shots) await page.screenshot({ path: `${shots}/2-fonts-step-adobe-only.png` });
await tab('talent');
assert.doesNotMatch(await panel(), /finish the Fonts step/, 'Accept doesn’t wait for the site’s fonts');
assert.equal(await page.locator('#acc').isDisabled(), false, 'Accept is open');
await tab('check');
assert.equal(await page.locator('#subsfor').count(), 1, 'Look and Feel: the small substitute option');
if (shots) { await page.locator('#subsfor').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/3-look-and-feel-substitute-link.png` }); }
await page.locator('#subsfor').click(); await sleep(700);
const f2 = await panel();
assert.match(f2, /Your site’s fonts: Your Preserve uses these fonts as your site does/, 'the site’s fonts, said plainly');
assert.match(f2, /Malamocco/, 'listed once asked for');
assert.equal(await page.locator('.font .chip.on[data-font="keep"]').count(), 2, 'kept by default');
assert.equal(await page.locator('.font.todo').count(), 0, 'nothing marked to do');
await page.locator('[data-fid="malamocco"][data-font="lookalike"]').click(); await sleep(600);
if (shots) await page.screenshot({ path: `${shots}/4-fonts-step-substitute-picked.png` });
assert.equal(await page.evaluate((id) => JSON.parse(localStorage.getItem('preserve-demo-v6')).copies.find((c) => c.id === id).fonts.find((f) => f.id === 'malamocco').decision, ID), 'lookalike', 'the substitute is saved');
// Leaving and coming back: a font on its substitute keeps the list there, so it can be switched back.
await page.evaluate(() => { location.hash = '#/'; }); await sleep(500);
await page.evaluate(() => { location.hash = '#/new'; }); await sleep(300);
await open();
await tab('fonts');
assert.match(await panel(), /Malamocco/, 'a font on its substitute stays listed');
assert.deepEqual(errors, [], 'no page errors');
console.log('app font terms: ok');
await browser.close(); srv.close();
