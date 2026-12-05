// The visitors' Tour & Talent panel starts open (Jeremy, 2026-12-05) unless its owner switched that off for the view
// (platform/schema-tour-start.sql: link, desktop, phone), and always starts closed on a phone.
// Usage: node test-tour-start.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = (start) => ({ site: 't', spots: [{ id: 's1', sel: '#a', x: 0.5, y: 0.5, title: 'First stop', body: '' }], credits: [{ role: 'Design', name: 'Studio' }], ...(start ? { start } : {}) });
const page = (start) => `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="a" style="height:600px"></div><div style="height:2000px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data(start))}</script><script src="/_p/tour.js"></script>`;
// /p?s=<json> is a Preserve page; /f?w=<width>&s=<json> an embed of one (a frame of that width).
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), s = u.searchParams.get('s'), start = s ? JSON.parse(s) : null;
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html');
  if (u.pathname === '/f') return r.end(`<!doctype html><body style="margin:0"><iframe src="/p?s=${encodeURIComponent(s || '')}" style="border:0;width:${u.searchParams.get('w')}px;height:800px"></iframe>`);
  r.end(page(start));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const open = async (ctx, path, framed) => {
  const p = await ctx.newPage(); await p.goto(base + path); await p.waitForTimeout(400);
  const f = framed ? p.frames()[1] : p.mainFrame();
  const r = await f.evaluate(() => !!document.querySelector('.pt-panel')); await p.close(); return r;
};
const q = (o) => encodeURIComponent(JSON.stringify(o));
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
assert.equal(await open(desk, '/p'), true, 'link on a computer: open by default');
assert.equal(await open(desk, `/p?s=${q({ link: false })}`), false, 'link switched off: closed');
assert.equal(await open(desk, `/p?s=${q({ desktop: false })}`), true, 'another view switched off leaves the link open');
assert.equal(await open(desk, '/f?w=1440', true), true, 'Desktop embed: open by default');
assert.equal(await open(desk, `/f?w=1440&s=${q({ desktop: false })}`, true), false, 'Desktop embed switched off: closed');
assert.equal(await open(desk, '/f?w=390', true), true, 'Phone embed on a computer: open by default');
assert.equal(await open(desk, `/f?w=390&s=${q({ phone: false })}`, true), false, 'Phone embed switched off: closed');
assert.equal(await open(desk, `/f?w=390&s=${q({ desktop: false, link: false })}`, true), true, 'Phone embed follows its own switch');
const phone = await browser.newContext({ ...devices['iPhone 14'] });
assert.equal(await open(phone, '/p'), false, 'on a phone the link starts closed');
assert.equal(await open(phone, '/f?w=390', true), false, 'and so does the Phone embed');
const p = await phone.newPage(); await p.goto(base + '/p'); await p.waitForTimeout(300);
await p.click('.pt-pill'); assert.equal(await p.evaluate(() => !!document.querySelector('.pt-panel')), true, 'the button still opens it on a phone');
await browser.close(); server.close();
console.log('tour-start: ok');
