// With "Start with Tour & Team open" on, a visitor who closes the Tour and goes on to another page of the Preserve
// finds it still closed there (Jeremy, 2026-12-29: it opened again on every page). Leaving a page with it open lets
// the next page open it, and a new visit starts open again. Also in a Desktop embed.
// Usage: node test-tour-stay-shut.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const pages = [{ id: 'h', path: '' }, { id: 'ab', path: 'about' }];
const data = (here) => ({ site: 't', here, pages, start: { link: true, desktop: true }, credits: [{ role: 'Design', name: 'Studio' }],
  spots: [{ id: 's1', sel: '#a', x: 0.3, y: 0.5, title: 'One', body: '' }, { id: 's2', sel: '#a', x: 0.5, y: 0.5, title: 'Two', body: '', page: 'ab' }] });
const html = (here) => `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="a" style="height:600px"></div>
<a id="go" href="${here === 'h' ? '/c/x/about/desktop' : '/c/x/desktop'}">other page</a>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data(here))}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html');
  if (u.pathname === '/embed') return r.end('<!doctype html><body style="margin:0"><iframe src="/c/x/desktop" style="border:0;width:1200px;height:800px"></iframe>');
  r.end(html(u.pathname.includes('/about/') ? 'ab' : 'h'));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const isOpen = (f) => f.evaluate(() => !!document.querySelector('.pt-panel'));
const follow = async (p, f) => { await f.evaluate(() => document.getElementById('go').click()); await p.waitForTimeout(900); };
for (const embed of [false, true]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } }), p = await ctx.newPage();
  await p.goto(base + (embed ? '/embed' : '/c/x/desktop')); await p.waitForTimeout(500);
  const f = () => (embed ? p.frames()[1] : p.mainFrame());
  const w = embed ? 'embed: ' : 'link: ';
  assert.equal(await isOpen(f()), true, w + 'starts open');
  await follow(p, f()); assert.equal(await isOpen(f()), true, w + 'left open, the next page opens it too');
  await f().click('.pt-panel .pt-x'); await p.waitForTimeout(200);
  await follow(p, f()); assert.equal(await isOpen(f()), false, w + 'closed, it stays closed on the next page');
  await follow(p, f()); assert.equal(await isOpen(f()), false, w + 'and the one after');
  await f().click('.pt-pill'); await p.waitForTimeout(200);
  await follow(p, f()); assert.equal(await isOpen(f()), true, w + 'opened again, the next page opens it');
  await ctx.close();
  const fresh = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
  await fresh.goto(base + (embed ? '/embed' : '/c/x/desktop')); await fresh.waitForTimeout(500);
  assert.equal(await isOpen(embed ? fresh.frames()[1] : fresh.mainFrame()), true, w + 'a new visit starts open');
  await fresh.context().close();
}
await browser.close(); server.close();
console.log('tour-stay-shut: ok');
