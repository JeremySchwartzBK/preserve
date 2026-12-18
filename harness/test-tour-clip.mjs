// A Tour stop whose part has slid out of a clipping window (a carousel card moved on by its arrows): the pin goes by
// the window, never by where the hidden card now sits (Jeremy, 2026-12-18: a Lantern card's pin drifted over a heading).
// Usage: node test-tour-clip.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 't', credits: [], spots: [{ id: 'a', sel: '#c2', x: 0, y: 0, title: 'The cases', body: 'Cards slide along.', area: ['#c2 h3'] }, { id: 'b', sel: '#c2', x: 0.5, y: 0.2, title: 'A plain pin', body: 'On the hidden card.' }] };
const html = `<!doctype html><body style="margin:0;font:16px sans-serif"><div style="position:relative;height:900px">
<h2 id="h" style="position:absolute;left:200px;top:300px;width:360px;margin:0">A heading beside the carousel</h2>
<div id="win" style="position:absolute;left:640px;top:260px;width:340px;height:200px;overflow:hidden"><div id="track" style="display:flex;width:1400px;transform:translateX(-720px)">
<div style="width:340px;flex:none"><h3>One</h3></div><div id="c2" style="width:340px;flex:none"><h3>Two</h3></div><div style="width:340px;flex:none"><h3>Three</h3></div></div></div></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => { r.setHeader('content-type', q.url === '/_p/tour.js' ? 'text/javascript' : 'text/html'); r.end(q.url === '/_p/tour.js' ? TOUR : html); }).listen(0);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForTimeout(500);
const box = (s) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }, s);
const plain = await page.evaluate(() => { const r = document.querySelectorAll('.pt-dot')[1].getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; });
const w0 = await box('#win');
assert.ok(plain.x >= w0.l - 1 && plain.x <= w0.r + 1 && plain.y >= w0.t - 1 && plain.y <= w0.b + 1, 'a plain pin on a hidden card stays inside the carousel window');
const pin = await box('.pt-dot'), win = await box('#win'), h = await box('#h');
assert.ok(pin.r <= win.l + 2 && pin.l >= win.l - 40, 'the pin sits beside the carousel window');
assert.ok(pin.l >= h.r || pin.b <= h.t || pin.t >= h.b, 'not on the heading where the hidden card went');
await page.click('.pt-dot'); await page.waitForTimeout(900);
const note = await box('.pt-card');
assert.ok(!(note.l < h.r && note.r > h.l && note.t < h.b && note.b > h.t), 'and the note stays off that heading');
await browser.close(); server.close();
console.log('tour-clip: ok');
