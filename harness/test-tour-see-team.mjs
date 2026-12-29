// The Tour's final stop leads on to the people and tools behind the site: "See the Team" when anyone is listed (Jeremy,
// 2026-12-29), "See the Tools" when only tools are, and "Back to home" across pages when neither is. On a page other
// than home too. Desktop and phone.
// Usage: node test-tour-see-team.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { chromium, devices } from 'playwright';

const TOUR = readFileSync(new URL('../platform/tour/tour.js', import.meta.url), 'utf8');
const pages = [{ id: 'h', path: '' }, { id: 'ab', path: 'about' }];
const CREDITS = { team: [{ role: 'Design', name: 'Studio' }, { type: 'tool', name: 'Squarespace' }], tools: [{ type: 'tool', name: 'Squarespace' }], none: [] };
const html = (here, k) => `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="a" style="height:600px"></div><div style="height:900px"></div>
<script id="preserve-tour-data" type="application/json">${JSON.stringify({ site: 't-' + k, here, pages, credits: CREDITS[k],
  spots: [{ id: 's1', sel: '#a', x: 0.3, y: 0.5, title: 'One', body: 'a' }, { id: 's2', sel: '#a', x: 0.5, y: 0.5, title: 'Two', body: 'b', page: 'ab' }] })}</script><script src="/_p/tour.js"></script>`;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/_p/tour.js') { r.setHeader('content-type', 'text/javascript'); return r.end(TOUR); }
  r.setHeader('content-type', 'text/html'); r.end(html(u.pathname.includes('/about/') ? 'ab' : 'h', u.searchParams.get('k')));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone', { ...devices['iPhone 14'] }]]) {
  for (const [k, want] of [['team', 'See the Team'], ['tools', 'See the Tools'], ['none', 'Back to home']]) {
    const ctx = await browser.newContext(opts), p = await ctx.newPage();
    await p.goto(`${base}/c/x/about/desktop?k=${k}#pt-stop=s2`); await p.waitForSelector('.pt-card.pt-stop'); await p.waitForTimeout(300);
    const label = (await p.locator('.pt-card .pt-next').first().textContent()).replace(/\s*\u2192$/, '');
    assert.equal(label, want, `${name}, ${k}: the final stop's button`);
    if (k !== 'none') {
      await p.locator('.pt-card .pt-next').first().click(); await p.waitForTimeout(400);
      assert.ok(await p.evaluate(() => /Squarespace/.test(document.querySelector('.pt-panel, .pt-card')?.textContent || '')), `${name}, ${k}: it opens who and what made the site`);
    }
    await ctx.close();
  }
}
await browser.close(); server.close();
console.log('tour-see-team: ok');
