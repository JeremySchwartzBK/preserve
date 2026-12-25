// When a stop opens on a computer, the rest of the page dims for a moment so what the stop is about stands out, then
// goes back to normal after 2.5 seconds (Jeremy, 2026-12-24). A dark page is dimmed more than a light one, the dim never
// takes a tap, and the open stop's pin shows on every stop. Phones are unchanged: no dim.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const tour = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 't', credits: [], spots: [
  { id: 'a', title: 'Small heading', body: 'About the heading.', sel: '#h1', x: 0.5, y: 0.5, area: ['#h1', '#p2'] },
  { id: 'b', title: 'Big band', body: 'About the band.', sel: '#band', x: 0.5, y: 0.5, area: ['#band'] },
] };
const page = (bg) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;background:${bg};color:${bg === '#fff' ? '#000' : '#eee'};font:16px sans-serif}#h1{margin:300px 0 0 600px;font-size:32px;width:max-content}#band{margin:900px 40px 600px;height:500px;background:#888}</style></head><body><h1 id="h1">A heading</h1><p>Text nearby.</p><p id="p2" style="margin:120px 0 0 600px">A second part</p><div id="band"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script></body></html>`;
const server = http.createServer((q, r) => {
  if (q.url.startsWith("/_p/tour.js")) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(tour); }
  r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.startsWith('/dark') ? '#111' : '#fff'));
});
await new Promise((ok) => server.listen(0, ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const dim = (pg) => pg.evaluate(() => { const d = document.querySelector('.pt-dim'); return d ? { o: +getComputedStyle(d).opacity, light: /\.16\)/.test(d.querySelector('rect[mask]').getAttribute('fill')), holes: d.querySelectorAll('mask g rect').length, pe: getComputedStyle(d).pointerEvents } : null; });

const desk = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await desk.goto(base + '/light'); await desk.waitForTimeout(400);
await desk.evaluate(() => document.querySelectorAll('.pt-dot')[0].click()); await desk.waitForTimeout(1300);
let d = await dim(desk);
assert.ok(d && d.o > 0.9, 'a stop opening dims the rest of the page');
assert.ok(d.light && d.pe === 'none', 'gently on a light page, and the dim never takes a tap');
assert.equal(d.holes, 2, 'every part the owner selected is lit, not only the first (Jeremy, 2026-12-24)');
assert.ok(await desk.locator('.pt-dot.pt-on').isVisible(), 'the open stop\'s pin shows');
await desk.waitForTimeout(2600);
assert.ok((await dim(desk)).o < 0.05, 'and the page is back to normal after 2.5 seconds');
await desk.locator('.pt-cbar [aria-label=Next]').click(); await desk.waitForTimeout(2000);
assert.ok((await dim(desk)).o > 0.9, 'the next stop dims again');
assert.ok(await desk.locator('.pt-dot.pt-on').isVisible(), 'and its pin shows too, though its subject is big');
await desk.click('.pt-cbar [aria-label="End tour"]'); await desk.waitForTimeout(600);
assert.ok((await dim(desk)).o < 0.05, 'ending the Tour lifts the dim at once');

const dark = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await dark.goto(base + '/dark'); await dark.waitForTimeout(400);
await dark.evaluate(() => document.querySelectorAll('.pt-dot')[0].click()); await dark.waitForTimeout(1300);
d = await dim(dark);
assert.ok(d && d.o > 0.9 && !d.light, 'a dark page gets the stronger dim');

const ph = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
await ph.goto(base + '/light'); await ph.waitForTimeout(400);
await ph.evaluate(() => document.querySelectorAll('.pt-dot')[0].click()); await ph.waitForTimeout(1300);
d = await dim(ph);
assert.ok(!d || d.o < 0.05, 'phones stay as they were: no dim ');

await browser.close(); server.close();
console.log('tour-dim: ok');
