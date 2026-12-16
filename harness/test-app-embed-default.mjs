// The studio's default embed frame in Settings (plan doc, Dec 14): new embed codes start from it, "My brand color"
// follows the brand's Tour navigation color, and a change for one code leaves the default alone.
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
await page.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
const studio = () => page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).studio);
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
assert.match(await text(), /Embed frame The frame new embed codes start with/, 'Settings has the embed frame');
await page.locator('#embedset [data-fr=line]').click(); await sleep(500);
assert.equal(await page.locator('#embedset .fbrand').count(), 0, 'no brand yet, no brand color');
await page.locator('#embedset [data-fc="#6b4e7d"]').click(); await sleep(500);
await page.locator('#embedset [data-co=square]').click(); await sleep(500);
assert.deepEqual((await studio()).embed, { kind: 'line', color: '#6b4e7d', corners: 'square' }, 'each pick saves by itself');
await page.fill('#burl', 'fieldandferro.example'); await page.click('#bread'); await sleep(4000);
assert.equal(await page.locator('#embedset .fbrand').count(), 1, 'with a brand, My brand color is offered');
assert.match(await text(), /My brand color/, 'and named');
await page.locator('#embedset .fbrand').click(); await sleep(500);
assert.equal((await studio()).embed.color, 'brand', 'My brand color is kept as the brand, not a fixed color');
await page.evaluate(() => { location.hash = '#/'; }); await sleep(900);
await page.locator('[data-embed]').first().click(); await sleep(500);
assert.equal(await page.locator('#cdlg [data-fr=line]').evaluate((b) => !b.classList.contains('secondary')), true, 'a new embed code starts from the studio\'s frame');
assert.equal(await page.locator('#cdlg .fbrand').evaluate((b) => b.classList.contains('on')), true, 'with its brand color');
await page.locator('#cdlg [data-emb=desktop]').click(); await sleep(400);
const code = await page.evaluate(() => window.__copied || '');
assert.match(code, /background:#c4622d;border-radius:0px/, 'the copied code has the brand color and square corners');
await page.locator('#cdlg [data-fc="#6f8f7a"]').click(); await sleep(300);
assert.deepEqual((await studio()).embed.color, 'brand', 'a change for one code leaves the studio default alone');
assert.deepEqual(errors, [], 'nothing threw');
assert.deepEqual(missing, [], 'nothing missing');
await browser.close(); srv.close();
console.log('app embed frame default: ok');
