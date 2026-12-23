// One Tour CTA for the studio (Jeremy, 2026-12-15): set in Settings or on any Preserve's Tour tab, which asks first
// because the change reaches every Preserve.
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
// Nothing outside this machine: the demo's Preserves are framed from the real viewer, which a test must not lean on.
await ctx.route('**/*', (r) => (/^(localhost|127\.0\.0\.1)$/.test(new URL(r.request().url()).hostname) || !/^http/.test(new URL(r.request().url()).protocol) ? r.continue() : r.abort()));
const page = await ctx.newPage();
const errors = [], missing = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base)) missing.push(`${r.status()} ${r.url().slice(base.length)}`); });
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
// A card that asks something (connect Adobe Fonts, on a Preserve that uses them) holds the screen until it is answered,
const tourTab = async () => {
  await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
  if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
  await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
};
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
const cta = () => page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).studio.cta ?? null);
await page.fill('#scl', 'Book a call'); await page.fill('#scu', 'hi@studio.example'); await sleep(900);
assert.deepEqual(await cta(), { applied: null, label: 'Book a call', url: 'hi@studio.example' }, 'what is typed saves by itself');
await page.click('#scapply'); await sleep(400);
assert.match(await text(), /Use a web address for the button/, 'an email address is turned down at Apply');
assert.equal((await cta()).applied, null, 'and nothing is applied');
await page.fill('#scu', 'studio.example/contact'); await page.click('#scapply'); await sleep(500);
assert.deepEqual((await cta()).applied, { label: 'Book a call', url: 'https://studio.example/contact' }, 'Apply CTA to all Preserves applies it');
assert.match(await text(), /Tour CTA applied\. It appears on your Tours within a few minutes/, 'and says so');
await page.fill('#scl', 'Say hello'); await sleep(900);
assert.equal((await cta()).applied.label, 'Book a call', 'a later change waits for the next Apply');
await page.fill('#scl', 'Book a call'); await sleep(900);
await tourTab();
// The Tour tab folds an applied CTA to a preview of the button until Edit is pressed (Jeremy, 2026-12-17).
assert.equal(await page.evaluate(() => document.querySelector('#ctasum .ctaprev')?.textContent.trim()), 'Book a call', 'the Tour tab previews the applied button');
await page.click('#ctaedit'); await sleep(300);
assert.deepEqual(await page.evaluate(() => [document.querySelector('#scl')?.value, document.querySelector('#scu')?.value]), ['Book a call', 'https://studio.example/contact'], 'the Tour tab shows the same CTA as Settings');
assert.match(await text(), /This CTA is the same on all your Preserves/, 'and says it is shared');
await page.fill('#scl', 'See the case study'); await sleep(900);
assert.equal((await cta()).label, 'See the case study', 'typing there saves the studio CTA');
await page.click('#scapply'); await sleep(400);
assert.match(await page.locator('#cdlg').innerText(), /Change the CTA on all your Preserves\?[\s\S]*isn’t just for this Preserve/, 'Apply from a Preserve asks first, and says it is for all Preserves');
await page.locator('#cdlg button.secondary').click(); await sleep(400);
assert.equal((await cta()).applied.label, 'Book a call', 'cancel applies nothing');
await page.click('#scapply'); await sleep(400);
await page.locator('#cdlg button[value=ok]').click(); await sleep(600);
assert.equal((await cta()).applied.label, 'See the case study', 'yes applies it to all');
assert.equal(await page.$('#scl'), null, 'and the fields close, back to the button (Jeremy, 2026-12-22)');
await page.click('#ctaedit'); await sleep(300);
await page.click('#scclear'); await sleep(400);
assert.match(await page.locator('#cdlg').innerText(), /removes the CTA from all your Preserves, not just this one/, 'Clear from a Preserve says it reaches all of them');
await page.locator('#cdlg button.secondary').click(); await sleep(400);
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
await page.click('#scclear'); await sleep(400);
await page.locator('#cdlg button[value=ok]').click(); await sleep(600);
assert.equal(await cta(), null, 'Clear takes it away');
assert.match(await text(), /Tour CTA cleared\./, 'and says so');
assert.deepEqual(errors, [], 'nothing threw');
await browser.close(); srv.close();
console.log('app studio Tour button: ok');
