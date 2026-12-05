// The visitors' Tour & Talent panel starts as a "Take the design tour" button (Jeremy, 2026-12-05: open felt too
// prominent) unless its owner switched "start open" on for the view (platform/schema-tour-start.sql: link, desktop,
// phone), and always starts closed on a phone.
// Usage: node test-tour-start.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const stop = (i) => ({ id: 's' + i, sel: '#a', x: 0.2 * i, y: 0.5, title: 'Stop ' + i, body: '' });
const data = (start, n = 4) => ({ site: 't', spots: Array.from({ length: n }, (_, i) => stop(i + 1)), credits: [{ role: 'Design', name: 'Studio' }], ...(start ? { start } : {}) });
const page = (start, n) => `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="a" style="height:600px"></div><div style="height:2000px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data(start, n))}</script><script src="/_p/tour.js"></script>`;
// /p?s=<json>&n=<stops> is a Preserve page; /f?w=<width>&s=<json> an embed of one (a frame of that width).
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), s = u.searchParams.get('s'), start = s ? JSON.parse(s) : null, n = +(u.searchParams.get('n') ?? 4);
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html');
  if (u.pathname === '/f') return r.end(`<!doctype html><body style="margin:0"><iframe src="/p?s=${encodeURIComponent(s || '')}" style="border:0;width:${u.searchParams.get('w')}px;height:800px"></iframe>`);
  r.end(page(start, n));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const look = async (ctx, path, framed) => {
  const p = await ctx.newPage(); await p.goto(base + path); await p.waitForTimeout(400);
  const f = framed ? p.frames()[1] : p.mainFrame();
  const r = await f.evaluate(() => ({ open: !!document.querySelector('.pt-panel'), label: document.querySelector('.pt-pill')?.textContent || '' }));
  await p.close(); return r;
};
const open = async (...a) => (await look(...a)).open;
const q = (o) => encodeURIComponent(JSON.stringify(o));
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
assert.equal(await open(desk, '/p'), false, 'link on a computer: the button by default');
assert.equal((await look(desk, '/p')).label, 'Take the design tour · 4 stops · 1 min', 'the button says what it is and how long it takes');
assert.equal((await look(desk, '/p?n=1')).label, 'Take the design tour · 1 stop · 1 min', 'one stop');
assert.equal((await look(desk, '/p?n=0')).label, 'Talent', 'Talent alone keeps its own name');
assert.equal(await open(desk, `/p?s=${q({ link: true })}`), true, 'link switched on: open');
assert.equal(await open(desk, `/p?s=${q({ desktop: true })}`), false, 'another view switched on leaves the link as the button');
assert.equal(await open(desk, '/f?w=1440', true), false, 'Desktop embed: the button by default');
assert.equal(await open(desk, `/f?w=1440&s=${q({ desktop: true })}`, true), true, 'Desktop embed switched on: open');
assert.equal(await open(desk, `/f?w=390&s=${q({ phone: true })}`, true), true, 'Phone embed on a computer follows its own switch');
assert.equal(await open(desk, `/f?w=390&s=${q({ desktop: true, link: true })}`, true), false, 'and only its own');
const phone = await browser.newContext({ ...devices['iPhone 14'] });
assert.equal(await open(phone, `/p?s=${q({ link: true })}`), false, 'on a phone the link starts closed even when switched on');
assert.equal(await open(phone, `/f?w=390&s=${q({ phone: true })}`, true), false, 'and so does the Phone embed');
assert.equal((await look(phone, '/p')).label, 'Take the design tour · 4 stops', 'on a phone the button leaves out the time');
const p = await phone.newPage(); await p.goto(base + '/p'); await p.waitForTimeout(300);
await p.click('.pt-pill'); assert.equal(await p.evaluate(() => !!document.querySelector('.pt-panel')), true, 'the button opens the panel');
await browser.close(); server.close();
console.log('tour-start: ok');
