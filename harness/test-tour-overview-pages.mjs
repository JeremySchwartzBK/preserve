// The Tour overview lists its stops without the name of the page each one is on (Jeremy, 2026-12-28); a stop on
// another page still takes the visitor to that page.
// Usage: node test-tour-overview-pages.mjs [folder for screenshots]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const shots = process.argv[2];
const pages = [{ id: 'h', path: '' }, { id: 'sv', path: 'services-1' }, { id: 'ab', path: 'about' }];
const titles = ['Subtle branding and crystal clear navigation', 'Signature project', 'Offering menu', 'Capsule biography'];
const at = ['h', 'h', 'sv', 'ab'];
const data = { site: 't', here: 'h', pages, intro: { title: 'A portfolio as clean as the work', body: 'The client needed a site that would show her style.' },
  spots: titles.map((t, i) => ({ id: 's' + i, sel: '#a', x: 0.2 + 0.1 * i, y: 0.5, title: t, body: 'Why it matters.', ...(at[i] === 'h' ? {} : { page: at[i] }) })),
  start: { link: true, desktop: true } };
const html = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;font-family:sans-serif"><div id="a" style="height:600px;background:#eee"></div><div style="height:1500px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => {
  if (q.url.startsWith('/_p/tour.js')) { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html'); r.end(html);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 860 } }], ['phone', { ...devices['iPhone 14'] }]]) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  await p.goto(base + '/c/x/desktop'); await p.waitForTimeout(400);
  if (!(await p.$('.pt-stops'))) { await p.click('.pt-pill'); await p.waitForTimeout(300); }
  const rows = await p.$$eval('.pt-stops li', (l) => l.map((e) => e.textContent));
  assert.deepEqual(rows, titles.map((t, i) => String(i + 1) + t), name + ': each stop shows its number and title only');
  assert.equal(await p.$('.pt-page'), null, name + ': no page names');
  if (shots) await p.screenshot({ path: `${shots}/tour-overview-${name}.png` });
  await Promise.all([p.waitForURL(/\/about\//), p.click('.pt-stops li:nth-child(4) button')]);
  await ctx.close();
}
await browser.close(); server.close();
console.log('tour-overview-pages: ok');
