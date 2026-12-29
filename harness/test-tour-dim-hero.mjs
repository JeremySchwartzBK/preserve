// A stop that lights menu links over a full-screen hero picture, with the picture picked too (a click in the gaps
// between the links picks it), still grays out the rest of the page: the picture covers most of the window, so it
// gets no clear hole of its own when smaller parts are lit beside it (Jeremy, 2026-12-29, egrstudio stop 1).
// A stop that lights only a big picture keeps it lit. Desktop, at two window sizes.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const tour = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const data = { site: 't', credits: [], spots: [
  { id: 'a', title: 'Menu', body: 'The menu.', sel: '#nav', x: 0.5, y: 0.5, area: ['#l1', '#l2', '#hero', '#l3'] },
  { id: 'b', title: 'Hero', body: 'The picture.', sel: '#hero', x: 0.5, y: 0.9, area: ['#hero'] },
] };
const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}
#nav{position:fixed;top:0;left:0;right:0;z-index:2;display:flex;gap:40px;justify-content:flex-end;padding:20px}#nav a{color:#fff}
#hero{display:block;width:100vw;height:103vh;background:#456}</style></head><body>
<header id="nav"><a id="l1" href="#">Services</a><a id="l2" href="#">Inquire</a><a id="l3" href="#">About</a></header>
<img id="hero" alt=""><div style="height:1200px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify(data)}</script><script src="/_p/tour.js"></script></body></html>`;
const server = http.createServer((q, r) => {
  if (q.url.startsWith('/_p/tour.js')) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(tour); }
  r.writeHead(200, { 'content-type': 'text/html' }); r.end(page);
});
await new Promise((ok) => server.listen(0, ok));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const holes = (pg) => pg.evaluate(() => { const d = document.querySelector('.pt-dim'); return d ? { o: +getComputedStyle(d).opacity, n: d.querySelectorAll('mask g rect').length } : null; });
for (const vp of [{ width: 1440, height: 900 }, { width: 1024, height: 700 }]) {
  const pg = await (await browser.newContext({ viewport: vp })).newPage();
  await pg.goto(base + '/'); await pg.waitForTimeout(400);
  const openStop = async (t) => { await pg.click('.pt-pill'); await pg.locator('.pt-stops button', { hasText: t }).click(); await pg.waitForTimeout(1500); };
  await openStop('Menu');
  let d = await holes(pg);
  assert.ok(d && d.o > 0.9, vp.width + ': the menu stop grays out the page');
  assert.equal(d.n, 3, vp.width + ': only the three links are lit, not the full-screen picture under them');
  await pg.click('.pt-cbar [aria-label="End tour"]'); await pg.waitForTimeout(600); await openStop('Hero');
  d = await holes(pg);
  assert.equal(d.n, 1, vp.width + ': a stop about the picture alone still lights it');
  await pg.context().close();
}
await browser.close(); server.close();
console.log('tour-dim-hero: ok');
