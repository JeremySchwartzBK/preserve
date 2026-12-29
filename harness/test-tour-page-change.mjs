// When the Tour goes to a stop on another page, forward or back, the new page arrives with the stop's card already
// open: never a moment with the Tour closed (Jeremy, 2026-12-28, it flashed closed), even while the page is still
// loading slowly. The page still moves to the stop once it has loaded. On the Tour tab, the right arrow key starts
// the Tour. Desktop and phone.
// Usage: node test-tour-page-change.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const pages = [{ id: 'h', path: '' }, { id: 'sv', path: 'services' }];
const spots = [
  { id: 's1', sel: '#a', x: 0.3, y: 0.5, title: 'One', body: 'First.' },
  { id: 's2', sel: '#a', x: 0.6, y: 0.5, title: 'Two', body: 'Second.' },
  { id: 's3', sel: '#far', x: 0.5, y: 0.5, title: 'Three', body: 'Third, far down the page.', page: 'sv' },
];
const html = (here) => `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0">
<div id="a" style="height:600px;background:#eee"></div><div style="height:2400px"></div><div id="far" style="height:300px;background:#ccd"></div>
<img src="/slow.png?${Math.random()}" width="10" height="10"><div style="height:600px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify({ site: 't', here, pages, spots, intro: { title: 'Intro', body: 'Why.' } })}</script><script src="/_p/tour.js" defer></script>`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  if (u.pathname === '/slow.png') return setTimeout(() => { r.setHeader('content-type', 'image/png'); r.end(PNG); }, 1500); // a slow page
  r.setHeader('content-type', 'text/html'); r.end(html(u.pathname.includes('/services/') ? 'sv' : 'h'));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
// Every frame from the first one the page draws: 'card' (a stop is open), 'pill' (only the closed Tour), or '-'.
const WATCH = () => {
  window.__seen = [];
  const tick = () => {
    const card = document.querySelector('.pt-card.pt-stop'), pill = document.querySelector('.pt-pill');
    const s = card ? 'card:' + card.querySelector('.pt-ttl-n span:last-child')?.textContent : pill && pill.style.display !== 'none' ? 'pill' : '-';
    if (window.__seen[window.__seen.length - 1] !== s) window.__seen.push(s);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const states = (p) => p.evaluate(() => window.__seen.filter((s) => s !== '-'));
const next = (p) => p.locator('.pt-card .pt-next').first().click();
const back = (p) => p.locator('.pt-card').getByRole('button', { name: /Back/ }).first().click();
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone', { ...devices['iPhone 14'] }]]) {
  const ctx = await browser.newContext(opts); await ctx.addInitScript(WATCH);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
  await p.goto(base + '/c/x/desktop'); await p.waitForTimeout(300);
  if (name === 'desktop') {
    await p.click('.pt-pill'); await p.waitForSelector('.pt-panel');
    assert.equal(await p.locator('.pt-panel .pt-stops').count(), 0, 'desktop: the intro card lists no stops (Jeremy, 2026-12-29)');
    assert.equal(await p.getByRole('button', { name: 'Start tour' }).count(), 1, 'desktop: just Start tour');
    await p.keyboard.press('ArrowRight');
    await p.waitForSelector('.pt-card.pt-stop');
    await p.waitForFunction(() => window.__seen.at(-1) !== 'pill', null, { timeout: 2000 }).catch(() => {}); // the frame watcher records on the next frame
    assert.match((await states(p)).at(-1), /card:One/, 'desktop: the right arrow on the Tour tab opens the first stop');
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  } else {
    await p.click('.pt-pill'); await p.getByRole('button', { name: 'Start tour' }).click(); await p.waitForSelector('.pt-card.pt-stop'); await p.waitForTimeout(600); await next(p); await p.waitForTimeout(800);
  }
  assert.match((await states(p)).at(-1), /card:Two/, name + ': on stop two');
  await Promise.all([p.waitForURL(/\/services\//, { waitUntil: 'commit' }), next(p)]);
  await p.waitForSelector('.pt-card.pt-stop'); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.readyState === 'complete'), false, name + ': the card is open while the page still loads');
  assert.deepEqual(await states(p), ['card:Three'], name + ': the new page shows stop three from its first frame, never the closed Tour');
  await p.waitForLoadState('load'); await p.waitForTimeout(3000);
  const y = await p.evaluate(() => document.getElementById('far').getBoundingClientRect().top);
  assert.ok(y > 0 && y < (await p.evaluate(() => innerHeight)), name + ': once loaded, the page moves to the stop');
  assert.deepEqual(await states(p), ['card:Three'], name + ': and the card stays open throughout');
  await Promise.all([p.waitForURL((u) => !u.pathname.includes('/services/'), { waitUntil: 'commit' }), back(p)]);
  await p.waitForSelector('.pt-card.pt-stop'); await p.waitForTimeout(150);
  assert.deepEqual(await states(p), ['card:Two'], name + ': going back arrives on stop two, open from the first frame');
  await ctx.close();
}
await browser.close(); server.close();
console.log('tour-page-change: ok');
