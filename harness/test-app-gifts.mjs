// Gifts to the Team (Jeremy, 2026-12-26; schema-gifts.sql). On an accepted Preserve's Team tab, each person in the
// Team (not Tools) gets a claim link to copy; the claim page shows the gift to anyone with the link, and claiming
// signed out goes through sign-in and comes back to claim it. Demo mode. Run: node harness/test-app-gifts.mjs [shots dir]
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const SHOTS = process.argv[2];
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
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
const text = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const shot = async (n) => SHOTS && page.screenshot({ path: path.join(SHOTS, n) });

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(600);
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'load' }); await sleep(600);
await page.getByText('Continue with Google').click(); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) await page.keyboard.press('Escape');
const id = await page.evaluate(() => window.__store.copies().find((c) => c.status === 'ready').id);
await page.evaluate((id) => { const s = window.__store; s.addPin(id, { kind: 'credit', body: 'Pat Rivera', meta: { role: 'Photography', type: 'person' } }); s.addPin(id, { kind: 'credit', body: 'Sam Lee', meta: { role: 'Copywriting', type: 'person' } }); s.addPin(id, { kind: 'credit', body: 'SquareKicker', meta: { role: 'Animations', type: 'tool' } }); }, id);
await page.evaluate((id) => (location.hash = `#/copy/${id}`), id); await sleep(800);
await page.locator('[data-t="talent"], [data-tab="talent"], button:has-text("Team")').first().click(); await sleep(800);
assert.match(await text(), /Give your Team their own Preserve/i, 'gift section on an accepted Preserve');
const rows = await page.locator('.gift').allInnerTexts();
assert.equal(rows.length, 2, 'people only, not Tools');
await shot('gifts-team-tab.png');
await page.locator('.gift [data-gcopy]').first().click(); await sleep(600);
const link = await page.evaluate(() => navigator.clipboard.readText());
assert.match(link, /#\/claim\/[a-z0-9]+$/i, 'a claim link was copied');
assert.match(await page.locator('.gift').first().innerText(), /Link ready/, 'the row says its link is ready');

// The claim page, signed out: the gift, then sign-in, then it's claimed and opens.
await page.evaluate(() => window.__store.signOut()); await sleep(300);
await page.goto(link, { waitUntil: 'load' }); await sleep(1000);
assert.match(await text(), /gave you a Preserve of/, 'claim page shows the gift');
assert.match(await text(), /Free, no card needed/, 'and that it is free');
assert.match(await text(), /Claim it in the next|Claim it by/, 'and until when');
await shot('gifts-claim-page.png');
await page.getByRole('button', { name: 'Claim it free' }).click(); await sleep(600);
assert.match(await text(), /Sign in or create your account to claim/, 'claiming signed out asks to sign in');
assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('preserve.claim')).go), 'the link is kept through sign-in');
await page.getByText('Continue with Google').click(); await sleep(1500);
assert.equal(await page.evaluate(() => localStorage.getItem('preserve.claim')), null, 'used up once claimed');
assert.match(await page.evaluate(() => location.hash), /^#\/copy\//, 'lands on the claimed Preserve');
// The same link again: already theirs, straight to it.
await page.goto(link, { waitUntil: 'load' }); await sleep(1000);
assert.match(await page.evaluate(() => location.hash), /^#\/copy\//, 'claimed link opens their Preserve');
// Made for you (outreach): the short claim page, then Look first with the claim bar, then claiming from the bar.
await page.goto(base + '/?demo#/claim/madeforyou', { waitUntil: 'load' }); await sleep(1000);
assert.match(await text(), /Harbor & Pine Studio, we preserved Kosa Artist Residency for you\./, 'made-for-you heading');
assert.match(await text(), /Claim it in the next 14 days\. After that the offer ends\./, '14 days to claim');
await shot('claim-made-for-you.png');
await page.getByText('Look first').click(); await sleep(800);
assert.ok(await page.locator('.claimlook iframe').isVisible(), 'Look first shows the Preserve');
assert.match(await page.locator('#cbar').innerText(), /Yours free if you claim it in the next 14 days/, 'the claim bar');
await shot('claim-look-first.png');
await page.locator('#cbhide').click(); await sleep(200);
assert.ok(await page.locator('#claim2').isVisible(), 'hiding the bar leaves a Claim button');
await page.locator('#claim2').click(); await sleep(1200);
assert.match(await page.evaluate(() => location.hash), /^#\/copy\//, 'claimed from Look first');
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => localStorage.removeItem('preserve.demo.gifts'));
await page.goto(base + '/?demo#/claim/madeforyou', { waitUntil: 'load' }); await sleep(1000);
await shot('claim-made-for-you-phone.png');
await page.setViewportSize({ width: 1280, height: 900 });
// A link that doesn't work.
await page.goto(base + '/?demo#/claim/nope', { waitUntil: 'load' }); await sleep(800);
assert.ok(errors.length === 0, `no page errors: ${errors.join(' | ')}`);
console.log('app gifts: all checks pass');
await browser.close(); srv.close();
