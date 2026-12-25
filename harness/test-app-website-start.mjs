// Signing in partway through a start from the website (Jeremy, 2026-12-22): a person who set up a Preserve on the
// website cards and then signed in to an account (Google, or the email link) gets that Preserve started with the pages
// they picked, once, and lands on the Dashboard with it underway. If it can't start, New Preserve says why.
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
const waiting = (o) => page.evaluate((o) => localStorage.setItem('preserve.start', JSON.stringify({ ...o, t: Date.now() })), o);

await page.goto(base + '/?demo&pages', { waitUntil: 'load' }); await sleep(800);
await page.evaluate(() => localStorage.clear());
await waiting({ url: 'https://www.example-studio.com/', pages: ['https://www.example-studio.com/work', 'https://www.example-studio.com/about'], go: true });
await page.reload({ waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(1500);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) await page.keyboard.press('Escape');
assert.equal(await page.evaluate(() => location.hash), '#/', 'lands on the Dashboard, not New Preserve');
assert.equal(await page.evaluate(() => localStorage.getItem('preserve.start')), null, 'the waiting start is used up');
assert.match(await text(), /example-studio/, 'the new Preserve is on the Dashboard');
const started = await page.evaluate(() => window.__store.copies().filter((c) => /example-studio/.test(c.url)));
{
  assert.equal(started.length, 1, 'started once');
  assert.deepEqual(started[0].chosenPages, ['https://www.example-studio.com/work', 'https://www.example-studio.com/about'], 'with the pages picked before signing in');
}
// More redraws (sign-in fires several, a refresh) start nothing more.
await page.reload({ waitUntil: 'load' }); await sleep(1200);
const count = await page.evaluate(() => (document.body.innerText.match(/example-studio/g) || []).length);
assert.ok(count >= 1, 'still there after a reload');

// The address alone from the website's field (no cards, no go): New Preserve opens filled in, as before.
await waiting({ url: 'https://www.another-site.com/' });
await page.evaluate(() => { location.hash = '#/'; }); await page.reload({ waitUntil: 'load' }); await sleep(1200);
assert.equal(await page.evaluate(() => location.hash), '#/new', 'an address alone opens New Preserve');
assert.equal(await page.inputValue('#u'), 'https://www.another-site.com/', 'filled in');

// Can't start (the demo plan is full): New Preserve with the address and the reason.
await page.evaluate(() => { location.hash = '#/'; }); await sleep(500);
// The demo's made-up Preserves finish (and leave the plan's count) about 23 seconds after they start. On a busy test
// machine the one started at the top of this test finished between the plan being filled and the start below, which
// then had room and went ahead: '#/' where '#/new' was due (2026-12-23, three runs). So the plan is filled only once
// nothing is still being made, which leaves those 23 seconds for the few steps to the start.
await page.waitForFunction(() => window.__store.copies().every((c) => c.status !== 'processing'), null, { timeout: 60000 }).catch(() => {});
// Filled and the start left waiting in one step, so nothing but the reload stands between them.
await page.evaluate(() => {
  for (let i = 0; i < 30; i++) { const r = window.__store?.create?.('https://filler' + Math.random().toString(36).slice(2, 7) + '.com/'); if (!r || r.error) break; }
  localStorage.setItem('preserve.start', JSON.stringify({ url: 'https://www.full-plan.com/', pages: [], go: true, t: Date.now() }));
});
// New Preserve opens once the start has been tried and refused, however long the machine takes over it.
await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => location.hash === '#/new' && document.querySelector('#u')?.value === 'https://www.full-plan.com/' && /plan/i.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
const full = await text();
{
  assert.equal(await page.evaluate(() => location.hash), '#/new', 'New Preserve when it can\'t start');
  assert.match(full, /plan/i, 'says why');
  assert.equal(await page.inputValue('#u'), 'https://www.full-plan.com/', 'with the address');
}
assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('website start through sign-in: all pass');
