// Brand fonts in Account settings (schema-brand-fonts.sql): each role offers standard, the font found on the studio's
// site, its closest free font or any free font; the studio's own font files need its word; Adobe needs a connection.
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
page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base)) missing.push(`${r.status()} ${r.url().slice(base.length)}`); });
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).studio.brand?.fonts ?? null);
const opts = (role) => page.evaluate((r) => [...document.querySelector(`[data-bf="${r}"]`).options].map((o) => o.textContent.trim()), role);
const pick = async (role, label) => { const v = await page.evaluate(([r, l]) => [...document.querySelector(`[data-bf="${r}"]`).options].find((o) => o.textContent.trim().startsWith(l)).value, [role, label]); await page.selectOption(`[data-bf="${role}"]`, v); await sleep(400); };
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
assert.deepEqual(await opts('heading'), ['Standard (Newsreader)', 'Another free font'], 'before reading a site: standard or a free font');
await page.fill('#burl', 'fieldandferro.example'); await page.click('#bread'); await sleep(4500);
assert.deepEqual(await opts('heading'), ['Standard (Newsreader)', 'Fraunces, from your site', 'Another free font'], 'a free font on the site is offered');
assert.deepEqual(await opts('body'), ['Standard (Inter)', 'Founders Grotesk, your site’s own font files', 'Hanken Grotesk, the closest free font to Founders Grotesk', 'Another free font'], 'the studio\'s own font and its closest free font');
const shown = (role) => page.evaluate((r) => { const x = document.querySelector(`[data-bf="${r}"]`); return x.options[x.selectedIndex].textContent.trim(); }, role);
// After an import the menus start on the site's fonts: a free one as it is, the studio's own files' closest free font.
await sleep(700);
assert.match(await shown('heading'), /^Fraunces/, 'the import picks the site\'s free font');
assert.match(await shown('body'), /^Hanken Grotesk/, 'and the closest free font to the studio\'s own');
assert.equal(`${(await saved())?.heading?.family} / ${(await saved())?.body?.family}`, 'Fraunces / Hanken Grotesk', 'and saves them');
await pick('heading', 'Fraunces');
await pick('body', 'Founders Grotesk');
assert.match(await text(), /I have the rights to use Founders Grotesk on the web/, 'its own font asks for its word');
await sleep(700);
assert.equal((await saved())?.heading?.family, 'Fraunces', 'a pick saves by itself');
assert.equal((await saved())?.body?.family, 'Hanken Grotesk', 'but not the studio\'s own font without its word');
await page.click('#bapply'); await sleep(500);
assert.match(await text(), /Confirm you have the rights to use Founders Grotesk/, 'and Apply says why');
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('preserve-demo-v6')).studio.brand?.applied ?? null), null, 'nothing applied');
assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.bpv-title')).fontFamily.split(',')[0].replace(/"/g, '')), 'Fraunces', 'the preview uses the heading font');
await page.check('[data-bfrights="body"]'); await sleep(900);
let f = await saved();
assert.equal(f.heading.use + ' ' + f.heading.family, 'free Fraunces', 'the heading font is saved');
assert.equal(f.body.use + ' ' + f.body.rights + ' ' + f.body.files.length, 'upload true 2', 'the studio\'s own font is saved with its files and its word');
await page.click('[data-bfsub="body"]'); await sleep(400);
assert.match((await opts('body'))[await page.evaluate(() => document.querySelector('[data-bf="body"]').selectedIndex)], /^Hanken Grotesk/, '"Not sure?" picks the closest free font');
await pick('heading', 'Another free font');
await page.fill('[data-bfname="heading"]', 'DM Serif Display'); await page.press('[data-bfname="heading"]', 'Tab'); await sleep(900);
f = await saved();
assert.equal(`${f.heading.family} / ${f.body.use} ${f.body.family} of ${f.body.of}`, 'DM Serif Display / substitute Hanken Grotesk of Founders Grotesk', 'any free font by name, and the closest free font');
await pick('heading', 'Standard'); await sleep(700);
assert.equal((await saved()).heading, undefined, 'back to standard');
// A heading font from Adobe Fonts, with no Adobe connection: says how, and won't save.
await page.fill('#burl', 'adobe-studio.example'); await page.click('#bread'); await sleep(4500);
assert.match(await shown('heading'), /^Playfair Display/, 'with no Adobe connection the import picks the closest free font');
await sleep(700);
await pick('heading', 'freight-display-pro');
assert.match(await text(), /freight-display-pro comes from Adobe Fonts\. Connect Adobe Fonts to use it, or use Playfair Display instead/, 'an Adobe font without a connection says how');
await sleep(700);
assert.equal((await saved()).heading?.family, 'Playfair Display', 'and isn\'t saved');
await page.click('#bapply'); await sleep(500);
assert.match(await text(), /Connect Adobe Fonts first/, 'and Apply says how');
assert.deepEqual(errors, [], 'nothing threw');
assert.deepEqual(missing, [], 'nothing missing');
await browser.close(); srv.close();
console.log('app brand fonts: ok');
