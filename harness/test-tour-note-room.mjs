// Where a Tour note may sit (Jeremy, 2026-12-23, Capital Group): text in plain boxes is text (sites built with divs);
// a site's thin rule is not blank page; the other cards of a row the stop picks one of are kept clear; and the line
// always starts at the pin, going round the subject when the note sits on its far side.
// Usage: node test-tour-note-room.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 't', credits: [], spots: [
  { id: 'a', sel: '#quote', x: 0, y: 0, title: 'Quote', body: 'About the quote.', area: ['#quote'] },
  { id: 'b', sel: '#c1', x: 0, y: 0, title: 'Card', body: 'About the first card.', area: ['#c1'] },
] };
const words = 'Words of the site in a plain box. '.repeat(14);
const card = (id) => `<div id="${id}" style="width:300px;height:420px;background:#333;color:#fff;padding:12px;box-sizing:border-box"><div>${'Card text. '.repeat(6)}</div></div>`;
// A quote on the left with a column of plain-div text beside it and a thin rule above; free room below the rule's end.
// Then a row of three cards with free room under the row.
const html = `<!doctype html><body style="margin:0;font:16px sans-serif;background:#111;color:#eee">
<div style="height:120px"></div>
<div style="position:relative;height:760px">
  <div id="rule" style="position:absolute;left:40px;right:40px;top:0;height:1px;background:#888"></div>
  <div id="quote" style="position:absolute;left:60px;top:40px;width:520px;font-size:30px">${'A long quote in big type. '.repeat(7)}</div>
  <div id="side" style="position:absolute;left:640px;top:40px;width:420px">${words}</div>
  <div id="vrule" style="position:absolute;left:610px;top:0;width:1px;height:520px;background:#888"></div>
</div>
<div id="row" style="display:flex;gap:40px;padding:0 60px;height:700px;align-items:flex-start">${card('c1')}${card('c2')}${card('c3')}</div>
<div style="height:1200px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => {
  if (q.url === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html'); r.end(html);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const box = (p, s) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, s);
const meets = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await p.goto(base); await p.waitForTimeout(400);
const check = async (what) => {
  const note = await box(p, '.pt-card'), pin = await box(p, '.pt-dot.pt-on');
  const pts = (await p.locator('.pt-wire polyline').last().getAttribute('points')).split(' ').map((q) => q.split(',').map(Number));
  assert.ok(Math.hypot(pts[0][0] - (pin.l + pin.r) / 2, pts[0][1] - (pin.t + pin.b) / 2) < 2, `${what}: the line starts at the pin`);
  return note;
};
await p.evaluate(() => document.querySelectorAll('.pt-dot')[0].click()); await p.waitForTimeout(900);
let note = await check('quote');
assert.ok(!meets(note, await box(p, '#quote')), 'the note keeps off the quote');
assert.ok(!meets(note, await box(p, '#side')), 'and off text that sits straight in a div');
assert.ok(!meets(note, await box(p, '#rule')) && !meets(note, await box(p, '#vrule')), 'and does not lie across the site\'s thin rules');
await p.evaluate(() => [...document.querySelectorAll('.pt-ctl .pt-cb')].find((x) => x.getAttribute('aria-label') === 'Next').click()); await p.waitForTimeout(1400);
note = await check('card');
assert.ok(!meets(note, await box(p, '#c2')) && !meets(note, await box(p, '#c3')), 'a note on a row\'s first card keeps off the other cards');
await browser.close(); server.close();
console.log('tour-note-room: ok');
