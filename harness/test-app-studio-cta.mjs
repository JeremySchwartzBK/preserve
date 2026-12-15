// The Tour's end button set once for the studio in Account settings (schema-tour-button.sql; Jeremy, 2026-12-14): a
// Tour with no button of its own says it uses the studio's, can take a different one, and can go back to the studio's.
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
assert.match(await text(), /Your Tours still end with Book a call/, 'and the page says so');
await page.fill('#scl', 'Book a call'); await sleep(900);
await tourTab();
assert.match(await text(), /ends with your Tour CTA, Book a call/, 'a Tour with no CTA of its own uses the one from Settings');
assert.equal(await page.locator('#ctau').count(), 0, 'and offers no boxes until asked');
await page.click('#ctaown'); await sleep(600);
await page.fill('#ctal', 'See the case study'); await page.fill('#ctau', 'studio.example/kosa'); await page.locator('h2').first().click(); await sleep(800);
await tourTab();
assert.deepEqual(await page.evaluate(() => [document.querySelector('#ctal')?.value, document.querySelector('#ctau')?.value]), ['See the case study', 'https://studio.example/kosa'], 'this Preserve keeps a button of its own');
await page.click('#ctastudio'); await sleep(800);
assert.match(await text(), /ends with your Tour CTA, Book a call/, 'and can go back to the one from Settings');
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
await page.click('#scclear'); await sleep(400);
await page.locator('#cdlg button[value=ok]').click(); await sleep(600);
assert.equal(await cta(), null, 'Clear takes it away');
assert.match(await text(), /Tour CTA cleared\./, 'and says so');
assert.deepEqual(errors, [], 'nothing threw');
await browser.close(); srv.close();
console.log('app studio Tour button: ok');
