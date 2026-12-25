// The review's page tabs follow the page on screen (Laura Nee, Jeremy 2026-12-23): a link inside the Preserve that opens
// another of its pages moves the tab; pressing the highlighted tab opens its page again; a pin placed after following a
// link is saved on the page on screen. The frame here stands in for the viewer's review bridge (platform/worker).
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './lib.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  let p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [], frames = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
// Each page: its name, a link to the About page as the site's own menu would have it, and the bridge's two messages.
await page.route('https://view.preserve.studio/**', (r) => {
  const u = new URL(r.request().url()); frames.push(u.pathname);
  return r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="font:40px sans-serif"><p id="where">${u.pathname}</p>
    <a id="about" href="/c/9x2arj4e/about-us/desktop${u.search}">About</a><div id="block-1" style="height:400px">Block</div>
    <script>var P=parent;addEventListener('message',function(m){var d=m.data||{};if(d.type==='preserve-pin-mode'&&d.on){document.body.onclick=function(e){if(e.target.id==='about')return;P.postMessage({type:'preserve-pin',blockId:'block-1',x:.5,y:.5,layout:'desktop',page:location.pathname,label:'Block'},'*')}}});
    P.postMessage({type:'preserve-ready',layout:'desktop',page:location.pathname},'*')</script>` });
});
await page.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
await page.getByText('Continue with Google').click(); await sleep(900);
await page.evaluate(async () => {
  const { store } = await import('/store.js');
  const c = store.copy('9x2arj4e');
  c.pages = [{ id: 'home', path: '', title: 'Kosa', url: c.url, leftOut: false }, { id: 'ab12', path: 'about-us', title: 'About', url: c.url + 'about-us', leftOut: false }];
});
await page.evaluate(() => { location.hash = '#/copy/9x2arj4e'; }); await sleep(1200);
if (await page.evaluate(() => !!document.querySelector('#cdlg')?.open)) { await page.locator('#cdlg button.secondary').first().click(); await sleep(600); }
await page.locator('#tabs button').filter({ hasText: /Look and Feel/ }).click(); await sleep(600);
const on = () => page.locator('#ptabs button.on').textContent().then((t) => t.trim().split(/\s/)[0]);
const shown = () => page.frameLocator('#fr').locator('#where').textContent();
assert.equal(await on(), 'Home', 'review opens on the home page tab');
const loads = frames.length;

// A link inside the Preserve opens About: the tab follows, and the frame isn't loaded again for it.
await page.frameLocator('#fr').locator('#about').click(); await sleep(900);
assert.match(await shown(), /about-us/, 'the link opened About');
assert.equal(await on(), 'About', 'and the About tab is now the highlighted one');
assert.equal(frames.length, loads + 1, 'without loading the page a second time');

// A pin placed now is saved on About, the page on screen.
await page.locator('#panel button', { hasText: /issue/i }).first().click(); await sleep(400);
await page.frameLocator('#fr').locator('#block-1').click(); await sleep(400);
await page.locator('#dlgf textarea').fill('Wrong photo here.'); await page.locator('#dlgf button[value=ok]').click(); await sleep(1200);
const saved = await page.evaluate(async () => { const { store } = await import('/store.js'); return store.copy('9x2arj4e').pins.find((p) => p.body === 'Wrong photo here.')?.pageId; });
assert.equal(saved, 'ab12', 'the issue is saved on the About page');

// Home again by its tab, then the link, then the About tab while it is already highlighted: it opens About again.
await page.locator('#ptabs button').filter({ hasText: 'Home' }).click(); await sleep(900);
assert.doesNotMatch(await shown(), /about-us/, 'the Home tab opens home');
assert.equal(await on(), 'Home');
const before = frames.length;
await page.locator('#ptabs button').filter({ hasText: 'Home' }).click(); await sleep(900);
assert.equal(frames.length, before + 1, 'pressing the highlighted tab opens its page again');

assert.deepEqual(errors, [], 'nothing threw');
await browser.close(); srv.close();
console.log('app page follow: ok');
