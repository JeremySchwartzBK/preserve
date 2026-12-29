// Paying at Accept (platform/schema-payments.sql): the price on the Accept button and its card, the trip to Stripe
// (pretend, in the demo), Live with Unaccept offered for a day, and Unaccept taking it off the Dashboard. Demo mode.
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
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const closeCards = async () => { if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(400); } };

// Before payments are on, Accept is free as always.
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
// The demo's Preserve in review (Kosa), with its font questions taken away, so Accept is the only step left.
const pick = '9x2arj4e';
await page.evaluate(() => { const k = 'preserve-demo-v6', db = JSON.parse(localStorage.getItem(k));
  db.copies.find((x) => x.id === '9x2arj4e').fonts = null; localStorage.setItem(k, JSON.stringify(db)); });
await page.reload({ waitUntil: 'load' }); await sleep(800);
await page.evaluate((id) => { location.hash = `#/copy/${id}`; }, pick); await sleep(900); await closeCards();
await page.locator('#tabs button[data-t="talent"]').click(); await sleep(500);
assert.equal((await page.locator('#acc').innerText()).trim(), 'Accept Preserve', 'free: the button as before');

// 14 days to accept: the date under the button, and once it has passed, no Accept.
const setBy = (iso) => page.evaluate((v) => { const k = 'preserve-demo-v6', db = JSON.parse(localStorage.getItem(k));
  db.copies.find((x) => x.id === '9x2arj4e').acceptBy = v; localStorage.setItem(k, JSON.stringify(db)); }, iso);
const reopen = async () => { await page.reload({ waitUntil: 'load' }); await sleep(800); await closeCards(); await page.locator('#tabs button[data-t="talent"]').click(); await sleep(500); };
await setBy(new Date(Date.now() - 864e5).toISOString()); await reopen();
assert.equal((await page.locator('#accby').innerText()).trim(), 'The 14 days to accept this Preserve have ended.');
assert.equal(await page.locator('#acc').isDisabled(), true, 'no Accept after the deadline');
await setBy('2099-01-09T12:00:00Z'); await reopen();
assert.equal((await page.locator('#accby').innerText()).trim(), 'Accept by Jan 9, 2099.');
assert.equal(await page.locator('#acc').isDisabled(), false);
await setBy(null); await reopen();

// With payments on: the price on the button and the card, then Stripe (pretend), then Live with Unaccept for a day.
await page.goto(base + `/?demo&pay#/copy/${pick}`, { waitUntil: 'load' }); await sleep(900); await closeCards();
await page.locator('#tabs button[data-t="talent"]').click(); await sleep(500);
assert.equal((await page.locator('#acc').innerText()).trim(), 'Accept for $35', 'the price on the button');
await page.locator('#acc').click(); await sleep(600);
const card = await page.locator('#cdlg[open]').innerText();
assert.match(card, /Home page: \$35/); assert.match(card, /Total: \$35\. Sales tax, if any, is added on the next step\./);
assert.equal((await page.locator('#cdlg[open] button[value="ok"]').innerText()).trim(), 'Pay $35 and accept');
assert.match(card, /Five Preserves for \$150: this one now, four for later/, 'packs offered'); assert.match(card, /10 Preserves for \$250: this one now, nine for later/);
await page.locator('#cdlg[open] input[name="pick"][value="5"]').check(); await sleep(200);
assert.equal((await page.locator('#cdlg[open] button[value="ok"]').innerText()).trim(), 'Pay $150 and accept', 'pack price on the button');
await page.locator('#cdlg[open] button[value="ok"]').click(); await sleep(900);
assert.equal(await page.evaluate((id) => window.__store.copy(id).status, pick), 'ready', 'paid and Live');
assert.equal(await page.evaluate(() => window.__store.pay().left), 4, 'four on the balance');
await page.locator('#tabs button[data-t="share"]').click().catch(() => {}); await sleep(500);
assert.match(await text(), /Changed your mind\? Unaccept \(until /, 'Unaccept offered');
await page.locator('#unacc').click(); await sleep(500);
assert.match(await page.locator('#cdlg[open]').innerText(), /We’ll refund what you paid to your card/);
await page.locator('#cdlg[open] button[value="ok"]').click(); await sleep(900);
assert.equal(await page.evaluate(() => location.hash), '#/', 'back to the Dashboard');
assert.match(await text(), /Unaccepted\. \$35 is on its way back to your card\./);
assert.equal(await page.evaluate((id) => window.__store.copies().some((c) => c.id === id), pick), false, 'gone from the Dashboard');
assert.doesNotMatch(await text(), /plan/, 'no plan wording on the Dashboard once paying');

assert.deepEqual(errors, [], 'no screen threw while drawing');
await browser.close(); srv.close();
console.log('app pay: ok');
