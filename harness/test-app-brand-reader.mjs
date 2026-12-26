// The brand reader in Account settings (schema-brand-audit.sql; plan https://claude.ai/artifact/Na7LWmrXoNZk12PNcMd5e7):
// paste an address, the best guess fills the form unsaved, each color offers what was found, and a bad address says why.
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
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).studio.brand ?? null);
const val = (k) => page.evaluate((k) => document.querySelector(`[data-bh="${k}"]`)?.value, k);
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
await page.fill('#burl', 'not an address'); await page.click('#bread'); await sleep(400);
assert.match(await text(), /doesn’t look like a web address/, 'a bad address says why');
await page.fill('#burl', 'fieldandferro.example'); await page.click('#bread'); await sleep(300);
assert.match(await text(), /Studying fieldandferro\.example/, 'it says it is studying the site');
await sleep(4500);
assert.equal(await val('panel'), '#f2ede3', 'the best guess fills the panel color');
assert.equal(await val('accent'), '#c4622d', 'and the accent');
assert.equal(await page.locator('[name=bshape][value=rounded]').isChecked(), true, 'and the button shape');
await sleep(700);
assert.equal((await saved())?.panel, '#f2ede3', 'the guess is saved as the picks');
assert.equal((await saved())?.applied ?? null, null, 'but visitors don\'t see it until Apply');
assert.equal(await page.locator('#bdefault').count(), 1, 'Apply default styling shows before anything is applied');
assert.ok(await page.locator('[data-bpick="panel"]').count() >= 3, 'each color offers what was found');
await page.locator('[data-bpick="panel"][data-v="#ffffff"]').click(); await sleep(500);
assert.equal(await val('panel'), '#ffffff', 'a found color can be picked');
await sleep(700);
assert.equal((await saved())?.panel, '#ffffff', 'a pick saves by itself');
assert.match((await saved())?.icon || '', /^data:image\/svg/, 'the site\'s icon is picked for the Tour button');
assert.equal(await page.locator('[data-bicon]').count(), 2, 'icons offered: None and the favicon, not the share picture');
assert.equal(await page.locator('.bpv-pill i').evaluate((i) => /url\(/.test(i.style.background)), true, 'the preview button shows the icon');
await page.click('.bicn-none'); await sleep(900);
assert.equal((await saved())?.icon ?? null, null, 'None takes it off');
await page.locator('[data-bicon]:not(.bicn-none)').click(); await sleep(900);
await page.click('#bapply'); await sleep(600);
assert.equal((await saved())?.applied?.panel, '#ffffff', 'Apply brand to all Preserves applies the picks');
assert.match((await saved())?.applied?.icon || '', /^data:image\/svg/, 'and the icon with them');
assert.match(await text(), /Brand applied\. Visitors see it on all your Preserves within a few minutes/, 'and says it takes a few minutes');
await page.locator('[data-bpick="panel"][data-v="#f2ede3"]').click(); await sleep(900);
assert.equal((await saved())?.applied?.panel, '#ffffff', 'a later pick waits for the next Apply');
await page.click('#bdefault'); await sleep(600);
assert.equal((await saved())?.applied ?? null, null, 'Apply default styling puts the standard look back');
assert.equal((await saved())?.panel, '#f2ede3', 'and keeps the picks');
await page.locator('[data-bpick="panel"][data-v="#ffffff"]').click(); await sleep(900);
assert.equal(await val('panel'), '#ffffff', 'opening the page again does not put the guess back');
await page.fill('#burl', 'broken.example'); await page.click('#bread'); await sleep(4500);
assert.match(await text(), /couldn’t open that address.*pick your colors by hand/, 'a site that won’t open says so');
assert.equal(await val('panel'), '#ffffff', 'and leaves the colors alone');
// Until a brand is applied, review has a Brand step of its own and the Tour tab leaves it to that step. Settings opened
// from a Preserve goes straight to Branding, and Back returns to that Preserve.
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
assert.equal(await page.locator('#tabs button[data-t="brand"]').count(), 1, 'no brand applied: a Brand step');
assert.doesNotMatch(await text(), /Style the Tour with your brand/, 'and the Tour tab leaves it to that step');
await page.evaluate(() => { location.hash = '#/settings/brand/9x2arj4e'; }); await sleep(900);
assert.equal(await page.evaluate(() => location.hash), '#/settings/brand/9x2arj4e', 'the link opens Settings');
assert.equal(await page.evaluate(() => Math.abs(document.querySelector('#brand').getBoundingClientRect().top) < 120), true, 'at Branding');
await page.click('#bapply'); await sleep(600);
await page.locator('a.back').click(); await sleep(1000);
assert.equal(await page.evaluate(() => location.hash), '#/copy/9x2arj4e', 'Back returns to the Preserve');
await page.reload({ waitUntil: 'load' }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
assert.equal(await page.locator('#tabs button[data-t="brand"]').count(), 0, 'brand applied: no Brand step next time');
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
assert.match(await text(), /This Tour uses your brand, the same on all your Preserves\. Change your brand/, 'once applied, the Tour tab says so');
assert.deepEqual(errors, [], 'nothing threw');
assert.deepEqual(missing, [], 'nothing missing');
await browser.close(); srv.close();
console.log('app brand reader: ok');
