// The app in demo mode, walked through in a real browser: sign in, the dashboard, New Preserve, the plan page and
// every demo Preserve's own page. The app had no automatic test (tech debt sweep, 2026-12-04); this one catches a
// change that stops a screen from drawing or throws while it draws. It checks that screens appear, not their wording.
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
let cards = 0;
const go = async (hash) => {
  await page.evaluate((h) => { location.hash = h; }, hash); await sleep(900);
  if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { cards++; await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
  return text();
};

await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
assert.match(await text(), /Continue with Google/, 'the sign-in screen shows');
await page.getByText('Continue with Google').click(); await sleep(900);
const home = await text();
assert.match(home, /Your Preserves/, 'the dashboard shows after sign-in');
const ids = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="#/copy/"]')].map((a) => a.getAttribute('href')))]);
assert.ok(ids.length >= 3, `the dashboard lists the demo Preserves (${ids.length})`);

assert.match(await go('#/new'), /squarespace|address|site/i, 'New Preserve shows');
const settings = await go('#/plan');
assert.equal(await page.evaluate(() => location.hash), '#/settings', 'the old plan address opens Account settings');
assert.match(settings, /Account settings/, 'Account settings shows');
for (const part of ['Profile and sign-in', 'Brand', 'Writing voice', 'Adobe Fonts', 'Plan']) assert.ok(settings.includes(part), `Account settings has ${part}`);
for (const h of ids) {
  const t = await go(h);
  assert.equal(await page.evaluate(() => location.hash), h, `${h} stays on its own page`);
  assert.ok(t.length > 80 && !/Your Preserves/.test(t), `${h} draws its own screen`);
  assert.ok(await page.locator('iframe').count() >= 1, `${h} frames the Preserve`);
}
assert.match(await go('#/'), /Your Preserves/, 'back to the dashboard');
await page.getByText('Sign out').click(); await sleep(700);
assert.match(await text(), /Continue with Google/, 'signing out returns to the sign-in screen');

assert.ok(cards >= 1, 'the Adobe Fonts card came up on the Preserve that uses Adobe fonts');
assert.deepEqual(errors, [], 'no screen threw while drawing');
assert.deepEqual(missing, [], 'every file the app asked this server for was there');
await browser.close(); srv.close();
console.log('app demo: ok');
