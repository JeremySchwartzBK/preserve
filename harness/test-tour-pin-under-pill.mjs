// A pin scrolling past the Tour pill (or the controls that take its place) passes behind it (Jeremy, 2026-12-23).
// Usage: node test-tour-pin-under-pill.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';
const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 't', credits: [], spots: [{ id: 'a', sel: '#x', x: 0, y: 0, title: 'A', body: 'b' }, { id: 'b', sel: '#y', x: 0, y: 0, title: 'B', body: 'c' }] };
const html = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div style="height:1500px"></div><div id="x" style="margin-left:20px;width:200px;height:40px;background:#ccc"></div><div style="height:2000px"></div><div id="y" style="margin-left:20px;width:200px;height:40px"></div><div style="height:2000px"></div><script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>`;
const sv = http.createServer((q, r) => { if (q.url === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); } r.setHeader('content-type', 'text/html'); r.end(html); }).listen(0);
const b = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
for (const [name, opt] of [['desk', { viewport: { width: 1280, height: 800 } }], ['phone', { ...devices['iPhone 14'] }]]) {
  const p = await (await b.newContext(opt)).newPage(); await p.goto(`http://127.0.0.1:${sv.address().port}`); await p.waitForTimeout(500);
  for (const mode of ['pill', 'ctl']) {
    if (mode === 'ctl') { await p.evaluate(() => document.querySelectorAll('.pt-dot')[1].click()); await p.waitForTimeout(1200); }
    const sel = mode === 'pill' ? '.pt-pill:not(.pt-ctl)' : '.pt-ctl';
    const vis = await p.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.offsetParent || getComputedStyle(x).display !== 'none'); return !!e && getComputedStyle(e).display !== 'none'; }, sel);
    if (!vis) continue;
    const r = await p.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((x) => getComputedStyle(x).display !== 'none'); const q = e.getBoundingClientRect(); return { x: q.left + 30, y: q.top + q.height / 2 }; }, sel);
    // scroll so pin 1 sits on the pill's point
    await p.evaluate((r) => { const d = document.querySelectorAll('.pt-dot')[0]; const q = d.getBoundingClientRect(); window.scrollBy(0, q.top + q.height / 2 - r.y); }, r); await p.waitForTimeout(400);
    const top = await p.evaluate((r) => { const d = document.querySelectorAll('.pt-dot')[0].getBoundingClientRect(); const e = document.elementFromPoint(d.left + d.width / 2, d.top + d.height / 2); return String(e.className); }, r);
    assert.ok(!/pt-dot/.test(top), `${name} ${mode}: the pill is drawn over the pin`);
  }
}
await b.close(); sv.close();
console.log('tour-pin-under-pill: ok');
