// The Tour's button on the app's Tour tab keeps what is typed when the panel is redrawn before it is saved. Button text
// typed before the link (it can't be saved without one) was wiped by any redraw, and coming back to the app's tab
// redrew it: Kerstin typed her button text, went to copy her contact page's address, and the text was gone; the
// Preserve then showed "Get in touch" (user test, 2026-12-14).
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
// as it does for a person: the test takes its quiet choice ("Not now").
const redraw = () => page.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange')));
const boxes = () => page.evaluate(() => [document.querySelector('#scl')?.value, document.querySelector('#scu')?.value]);

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
// The Tour tab folds the CTA to a summary until Add or Edit is pressed (Jeremy, 2026-12-17).
await page.click('#ctaedit'); await sleep(300);
await page.click('#scl'); await page.keyboard.type('Free consultation');
await page.click('#scu'); await page.keyboard.type('studio.example/contact');
await redraw(); await sleep(300);
assert.deepEqual(await boxes(), ['Free consultation', 'studio.example/contact'], 'a redraw right after typing keeps what was typed');
await sleep(1000);
await page.evaluate(() => { location.hash = '#/'; }); await sleep(600);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1000);
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
assert.deepEqual(await boxes(), ['Free consultation', 'studio.example/contact'], 'it saved by itself and is still there on coming back');
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
assert.deepEqual(await boxes(), ['Free consultation', 'studio.example/contact'], 'and Settings shows the same CTA');
assert.deepEqual(errors, [], 'nothing threw');
await browser.close(); srv.close();
console.log('app Tour button: ok');
