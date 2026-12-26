// Small app changes (Jeremy, 2026-12-21): "Dashboard" in place of "Back", View on an accepted Preserve's card, signing
// out, typing kept through a redraw (Settings and the Tour CTA), and the bar over the preview while a stop's area is
// selected can be dragged off the site's own menu.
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
// A redraw like the one every five seconds while a Preserve is being made.
const refresh = () => page.evaluate(async () => (await import('/store.js')).store.markRead());
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);

// View on an accepted Preserve's card opens what visitors see, in a new tab.
const views = await page.$$eval('article.copy', (as) => as.map((a) => ({ accepted: !!a.querySelector('[data-link]'), view: a.querySelector('a[target=_blank]')?.textContent.trim() || null, href: a.querySelector('a[target=_blank]')?.href || '' })));
assert.ok(views.some((v) => v.accepted), 'the demo has an accepted Preserve');
for (const v of views) assert.equal(v.view, v.accepted ? 'View' : null, 'View on accepted cards only');
assert.ok(views.filter((v) => v.accepted).every((v) => /^https:\/\/view\.preserve\.studio\/.+\/$/.test(v.href)), 'View opens the Preserve\'s link');

// Settings: "Dashboard" goes back; a refresh keeps what is being typed in the site address.
await page.evaluate(() => { location.hash = '#/settings'; }); await sleep(800);
assert.equal((await page.textContent('header .back')).trim(), 'Dashboard', 'the way back says where it goes');
await page.click('#burl'); await page.keyboard.type('braunsberger-med', { delay: 20 });
await refresh(); await sleep(200);
await page.keyboard.type('ia.com', { delay: 20 });
assert.equal(await page.inputValue('#burl'), 'braunsberger-media.com', 'the address survives a redraw mid-word');
assert.equal(await page.evaluate(() => document.activeElement?.id), 'burl', 'and the box keeps the cursor');
await page.click('[data-bh="accent"]', { clickCount: 3 }); await page.keyboard.type('#e86', { delay: 20 });
await refresh(); await sleep(200);
await page.keyboard.type('22c', { delay: 20 });
assert.equal(await page.inputValue('[data-bh="accent"]'), '#e8622c', 'a color code half typed survives too');
await page.click('#scl');  await page.keyboard.type('Book a', { delay: 20 });
await sleep(900);   // the CTA saves itself, which redraws
await page.keyboard.type(' call', { delay: 20 });
assert.equal(await page.inputValue('#scl'), 'Book a call', 'the Tour CTA keeps its letters through its own save');

// A site set in a font that comes with the computer gets a free font that matches, picked at once.
await page.fill('#burl', 'helvetica.example'); await page.click('#bread'); await sleep(4500);
const shown = (role) => page.evaluate((r) => { const x = document.querySelector(`[data-bf="${r}"]`); return x.options[x.selectedIndex].textContent.trim(); }, role);
assert.equal(await shown('heading'), 'Arimo, the closest free font to Helvetica Neue', 'Helvetica Neue gets Arimo, picked');
assert.equal(await shown('body'), 'Gelasio, the closest free font to Georgia', 'Georgia gets Gelasio, picked');

// Signing out of the demo stays in the app, at sign-in.
await page.click('#out'); await sleep(600);
assert.ok(await page.getByText('Continue with Google').count(), 'the demo signs out to its sign-in');
assert.ok(page.url().startsWith(base), 'and stays on the app');
await page.getByText('Continue with Google').click(); await sleep(900);

// The bar over the preview while a stop's area is selected can be dragged, and stays where it is put.
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
if (await page.getByText('Draft manually').count()) { await page.getByText('Draft manually').first().click(); await sleep(500); }
await page.locator('button', { hasText: /Tour Stop/ }).first().click(); await sleep(600);
const bar = () => page.evaluate(() => { const h = document.querySelector('#hint.act'), f = document.querySelector('#fw').getBoundingClientRect(); if (!h || h.hidden) return null; const r = h.getBoundingClientRect(); return { x: Math.round(r.left - f.left), y: Math.round(r.top - f.top), h: Math.round(f.height) }; });
const b0 = await bar();
assert.ok(b0 && b0.y < 40, 'the bar starts over the top of the preview');
const grip = await page.locator('#hint .grip').boundingBox();
await page.mouse.move(grip.x + 3, grip.y + 5); await page.mouse.down(); await page.mouse.move(grip.x + 3, grip.y + 300, { steps: 8 }); await page.mouse.up(); await sleep(200);
const b1 = await bar();
assert.ok(b1.y > b0.y + 250, 'dragging moves it down');
await refresh(); await sleep(300);
assert.ok(Math.abs((await bar()).y - b1.y) < 2, 'and it stays put through a redraw');

// A text box dragged bigger keeps its size through a redraw (the AI Tour's context box, Jeremy 2026-12-22).
await page.keyboard.press('Escape'); await sleep(300);
await page.evaluate(() => { location.hash = '#/'; }); await sleep(600);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
// Tour CTA: set in its own review step until applied (Jeremy, 2026-12-26); after that the Tour tab shows the button and
// where it links, folded, with Edit to open the fields (Jeremy, 2026-12-22).
if (await page.$('#tabs button[data-t="cta"]')) { await page.locator('#tabs button[data-t="cta"]').click(); await sleep(500); }
else if (await page.$('#ctaedit')) { await page.click('#ctaedit'); await sleep(400); }
await page.fill('#scl', 'Book a call'); await page.fill('#scu', 'studio.example/contact'); await sleep(800);
await page.click('#scapply'); await sleep(400);
await page.locator('#cdlg button[value=ok]').click(); await sleep(800);
await page.evaluate(() => { location.hash = '#/'; }); await sleep(600);
await page.reload({ waitUntil: 'load' }); await sleep(900);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('button', { hasText: /^\s*\d\.\s*Tour/ }).first().click(); await sleep(700);
assert.equal(await page.$('#scl'), null, 'the fields close once applied');
assert.match(await page.textContent('#ctasum'), /Book a call.*Links to studio\.example\/contact/s, 'showing the button and where it links');
await page.click('#ctaedit'); await sleep(400);
assert.equal(await page.inputValue('#scl'), 'Book a call', 'Edit opens them again');
if (!(await page.$('#tdsrc'))) { await page.getByText('Generate with AI').first().click(); await sleep(600); }
const box = await page.locator('#tdsrc').boundingBox();
await page.mouse.move(box.x + box.width - 3, box.y + box.height - 3); await page.mouse.down();
await page.mouse.move(box.x + box.width - 3, box.y + box.height + 160, { steps: 8 }); await page.mouse.up(); await sleep(200);
const tall = Math.round((await page.locator('#tdsrc').boundingBox()).height);
assert.ok(tall > box.height + 100, `the box can be dragged bigger (${box.height} to ${tall})`);
await page.click('#tdsrc'); await page.keyboard.type('A case study', { delay: 10 });
await refresh(); await sleep(300);
assert.ok(Math.abs((await page.locator('#tdsrc').boundingBox()).height - tall) < 3, 'and stays that size through a redraw');
assert.equal(await page.inputValue('#tdsrc'), 'A case study', 'with its words');

// On a phone narrower than the phone layout, the review window shrinks the page to fit instead of cutting off its
// right edge (Jeremy's iPhone, 2026-12-22).
await page.click('#expand'); await sleep(400);   // the panel hidden on a wide window...
await page.setViewportSize({ width: 360, height: 780 }); await sleep(300);
await page.evaluate(() => { location.hash = '#/'; }); await sleep(500);
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
assert.equal(await page.isVisible('#expand'), false, 'no Hide review panel button where the panel sits under the Preserve');
assert.equal(await page.isVisible('#panel'), true, 'and the panel shows');
// Review opens on Desktop even on a phone (Jeremy, 2026-12-22), and the desktop page fits the window too.
const fitNow = () => page.evaluate(() => { const f = document.querySelector('#fw').getBoundingClientRect(), r = document.querySelector('#fr').getBoundingClientRect(); return { fw: Math.round(f.width), right: Math.round(r.right - f.right), w: Math.round(r.width), h: Math.round(r.bottom - f.bottom), cls: document.querySelector('#fw').className }; });
const d0 = await fitNow();
assert.match(d0.cls, /desktop/, 'review opens on Desktop on a phone');
assert.ok(d0.right <= 1 && Math.abs(d0.h) <= 2, `and the desktop page fits (${JSON.stringify(d0)})`);
if (await page.getByText('Phone', { exact: true }).count()) { await page.getByText('Phone', { exact: true }).first().click(); await sleep(600); }
const fit = await page.evaluate(() => { const f = document.querySelector('#fw').getBoundingClientRect(), r = document.querySelector('#fr').getBoundingClientRect(); return { fw: Math.round(f.width), right: Math.round(r.right - f.right), w: Math.round(r.width), h: Math.round(r.bottom - f.bottom) }; });
assert.ok(fit.fw < 390, `the window is narrower than the phone layout (${fit.fw})`);
assert.ok(fit.right <= 1 && fit.w <= fit.fw, `and the page fits inside it (${JSON.stringify(fit)})`);
assert.ok(Math.abs(fit.h) <= 2, `top to bottom too (${JSON.stringify(fit)})`);

assert.deepEqual(errors, [], 'nothing threw');
await browser.close(); srv.close();
console.log('app small changes: ok');
