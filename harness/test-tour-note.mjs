// A Tour stop's note (Jeremy, 2026-12-15/18) sits beside what the stop is about, never on it and never on the page's
// text, joined to the numbered pin by a fine line; three lines show until Read more; Back and Next are text links. A stop
// with a selected area (spot.area) has its pin just outside that area. On a phone the note sits at the bottom.
// Usage: node test-tour-note.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const long = 'A long note about this part of the page. '.repeat(8);
const data = { site: 't', credits: [], spots: [
  { id: 'a', sel: '#hero', x: 0.5, y: 0.5, title: 'The heading', body: long, area: ['#title'] },
  { id: 'b', sel: '#copy', x: 0.1, y: 0.1, title: 'Short', body: 'Fits on one line.' },
] };
// A heading on the left, a column of text beside it, empty space on the right.
const html = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;font:16px sans-serif">
<div id="hero" style="position:relative;height:700px"><h1 id="title" style="position:absolute;left:8%;top:200px;width:25%;margin:0">A title here</h1>
<p id="copy" style="position:absolute;left:38%;top:200px;width:22%;margin:0">${'Words of the site. '.repeat(30)}</p></div><div style="height:1500px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => {
  if (q.url === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html'); r.end(html);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const box = (p, s) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height }; }, s);
const meets = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

const desk = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await desk.goto(base); await desk.waitForTimeout(400);
const pin = await box(desk, '.pt-dot'), title = await box(desk, '#title');
assert.ok(pin.r <= title.l, 'a selected area\'s pin sits just outside it, on its left');
await desk.click('.pt-dot'); await desk.waitForTimeout(900);
const note = await box(desk, '.pt-card');
assert.ok(!meets(note, title), 'the note does not cover what the stop is about');
assert.ok(!meets(note, await box(desk, '#copy')), 'nor the site\'s text');
assert.equal(await desk.locator('.pt-wire polyline').count(), 0, 'no line from the pin: the page frames the subject instead (Jeremy, 2026-12-24)');
assert.ok(note.l <= 14 && note.b <= 900 - 8 && note.b >= 900 - 20, 'the note has one home, at the bottom left where the Tour button sits');
assert.equal(await desk.locator('.pt-card .pt-cbar').count(), 1, 'the note and the Tour controls are one card');
assert.ok(!(await desk.locator('.pt-ctl').isVisible()) && !(await desk.locator('.pt-pill:not(.pt-ctl)').isVisible()), 'so no separate bar or pill shows the title and count again');
assert.equal(await desk.locator('.pt-card .pt-x').count(), 0, 'no close button: a click outside closes it');
assert.equal(await desk.locator('.pt-card .pt-title .pt-num').textContent(), '1', 'the stop number sits in the title, no N of M (Jeremy, 2026-12-24)');
assert.equal(await desk.locator('.pt-cbar [aria-label=Back]').isDisabled(), true, 'with no Back on the first stop');
const before = note.h;
await desk.getByText('Read more').click(); await desk.waitForTimeout(300);
assert.ok((await box(desk, '.pt-card')).h > before + 40, 'Read more opens the whole note');
assert.ok(!meets(await box(desk, '.pt-card'), title), 'and the longer note still keeps off the stop');
await desk.locator('.pt-next').click(); await desk.waitForTimeout(1200);
assert.equal(await desk.locator('.pt-stop.pt-fits').count(), 1, 'a note that fits in three lines has no Read more');
assert.equal(await desk.locator('.pt-card .pt-title .pt-num').textContent(), '2', 'the stop number sits in the title, no N of M (Jeremy, 2026-12-24)');
assert.ok(!(await desk.locator('.pt-cbar [aria-label=Back]').isDisabled()) && await desk.locator('.pt-cbar .pt-next').isDisabled(), 'Back on later stops; nothing after the last with no Team (✕ ends the Tour)');
await desk.mouse.click(1400, 880); await desk.waitForTimeout(300);
assert.equal(await desk.locator('.pt-card').count(), 0, 'a click outside closes the note');
assert.equal(await desk.locator('.pt-wire polyline').count(), 0, 'and no line is left');

const phone = await (await browser.newContext({ ...devices['iPhone 14'] })).newPage();
await phone.goto(base); await phone.waitForTimeout(400);
await phone.evaluate(() => document.querySelectorAll('.pt-dot')[0].click()); await phone.waitForTimeout(1200);
assert.equal(await phone.locator('.pt-card.pt-sheet').count(), 1, 'on a phone the note sits at the bottom of the screen');
await browser.close(); server.close();
console.log('tour-note: ok');
