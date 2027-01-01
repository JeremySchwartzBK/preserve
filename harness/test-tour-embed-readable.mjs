// In an embed the page is shrunk to fit its frame. The Tour's controls and notes are grown back, but only to at least
// 80% of their normal size (Jeremy, 2026-12-30): shrunk with the page the text could not be read, and full size covered
// too much of a small embed. A docked stop note is grown once (it was grown twice, 2026-12-29) and stays inside the frame.
// Usage: node test-tour-embed-readable.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';
import { frameScale } from '../platform/worker/src/index.js';
const FRAME_SCALE = frameScale();

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const BODY = 'The portfolio leads with the most recent project, giving visitors an immediate sense of the studio.';
const inner = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;font:16px sans-serif"><div id="a" style="height:700px;background:#ddd"></div><div id="b" style="height:1500px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify({ site: 'emb', spots: [{ id: 's1', sel: '#a', x: 0.3, y: 0.5, title: 'One', body: BODY }, { id: 's2', sel: '#b', x: 0.5, y: 0.2, title: 'Two', body: BODY }] })}</script><script src="/_p/tour.js"></script>${FRAME_SCALE}</body>`;
const outer = (w) => { const s = w / 1440, h = Math.round(w * 9 / 16); return `<!doctype html><body style="margin:0"><div style="position:relative;width:${w}px;height:${h}px;overflow:hidden">
<iframe id="f" src="/inner" style="position:absolute;left:0;top:0;border:0;width:1440px;height:${Math.ceil(h / s)}px;transform:scale(${s});transform-origin:0 0"></iframe></div>
<script>var f=document.getElementById('f');f.addEventListener('load',function(){f.contentWindow.postMessage({type:'preserve-scale',scale:${s}},'*')})</script></body>`; };
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html'); r.end(u.pathname === '/inner' ? inner : outer(+u.searchParams.get('w')));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
for (const w of [1300, 914, 640]) {
  const s = w / 1440, h = Math.round(w * 9 / 16), want = Math.max(s, 0.8); // the note's size on screen, as a share of normal
  const p = await browser.newPage({ viewport: { width: w + 20, height: h + 20 } });
  await p.goto(`${base}/?w=${w}`);
  const f = p.frames().find((x) => x.url().endsWith('/inner'));
  await f.waitForFunction(() => document.querySelector('.pt-pill'));
  await p.waitForTimeout(300);
  const k = await f.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue('--preserve-k')) || 1);
  assert.ok(Math.abs(k * s - want) < 0.01, `${w}: grown back to ${want}, not ${k * s}`);
  for (const id of [0, 1]) {
    await f.evaluate((i) => { document.querySelectorAll('.pt-dot')[i].click(); }, id);
    await f.waitForSelector('.pt-card.pt-stop'); await p.waitForTimeout(500);
    const r = await f.evaluate(() => { const c = document.querySelector('.pt-card.pt-stop'), b = c.querySelector('.pt-body'), rb = b.getBoundingClientRect(), rc = c.getBoundingClientRect();
      return { fs: parseFloat(getComputedStyle(b).fontSize), bodyH: rb.height, lines: Math.round(rb.height / parseFloat(getComputedStyle(b).lineHeight)), top: rc.top, bottom: rc.bottom, left: rc.left, right: rc.right, ih: innerHeight, iw: innerWidth, k: parseFloat(document.documentElement.style.getPropertyValue('--preserve-k')) || 1 }; });
    // getBoundingClientRect includes the CSS scale property, in the frame's own (page) units; on screen it is times s.
    const text = r.fs * r.k * s;
    assert.ok(text >= 0.8 * r.fs - 0.2 && Math.abs(text - want * r.fs) < 0.3, `${w} ${id}: note text ${text.toFixed(1)} px on screen, want ${(want * r.fs).toFixed(1)}`);
    assert.ok(r.top >= 0 && r.bottom <= r.ih + 1 && r.left >= 0 && r.right <= r.iw + 1, `${w} ${id}: the note stays inside the frame ${JSON.stringify(r)}`);
  }
  await p.close();
}
await browser.close(); server.close();
console.log('tour-embed-readable: ok');
