// The lightbox (platform/lightbox/lightbox.js, served at view.preserve.studio/_p/lightbox.js) and its place on the
// app's "Copy embed code" card (thread "Open Preserves in a lightbox", Jeremy 2026-12-29).
// 1. A portfolio page with the line pasted: a link to a Preserve opens over the page (desktop layout on a computer,
//    phone layout on a phone), Esc and the back button close it and the page is where it was; inner-page links open
//    that page; a link to a file, a cmd-click and a link inside an embed are left alone.
// 2. The app card copies the link and the lightbox line, and "Download image" saves a 16:10 JPEG of the top of the
//    Preserve. Demo mode, nothing leaves the machine.
// Usage: node test-lightbox-share.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { devices } from 'playwright';
import { launch, sleep } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIGHTBOX = fs.readFileSync(path.join(HERE, '..', 'platform', 'lightbox', 'lightbox.js'), 'utf8');
const ROOT = path.join(HERE, '..', 'app');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  if (req.url === '/portfolio') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html>'); }
  let p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(404); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(fs.readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;

const browser = await launch();
const errors = [];

// A stand-in for the desktop still (1440 wide, 2700 tall, red on top so the crop can be checked).
const maker = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await maker.setContent('<body style="margin:0"><div style="height:900px;background:#d00"></div><div style="height:1800px;background:#00d"></div></body>');
const STILL = await maker.screenshot({ fullPage: true });
await maker.close();

// Everything on view.preserve.studio is answered here; nothing else leaves the machine.
const fake = async (ctx, seen) => ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (u.hostname === 'view.preserve.studio') {
    seen?.push(u.pathname);
    if (u.pathname === '/_p/lightbox.js') return r.fulfill({ contentType: 'text/javascript', body: LIGHTBOX });
    if (u.pathname.endsWith('desktop-still.webp')) return r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: STILL });
    return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0;height:3000px;background:#eee">${u.pathname}</body>` });
  }
  if (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) || !/^http/.test(u.protocol)) return r.continue();
  return r.abort();
});

const PORTFOLIO = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0">
<div style="height:1200px">top</div>
<a id="card" href="https://view.preserve.studio/c/abcd2345/" data-preserve-title="Client site"><img alt="Client site" style="width:300px;height:200px;display:block;background:#ccc"></a>
<a id="inner" href="https://view.preserve.studio/acme/client/work/">Work page</a>
<a id="file" href="https://view.preserve.studio/c/abcd2345/desktop-still.webp">picture</a>
<div class="preserve-embed"><a id="emb" href="https://view.preserve.studio/c/abcd2345/desktop?full=1" target="_blank">embed still</a></div>
<div style="height:2000px"></div>
<script src="https://view.preserve.studio/_p/lightbox.js" defer></script></body></html>`;
const open = (p) => p.evaluate(() => !!document.querySelector('.pvlb'));
const frameSrc = (p) => p.evaluate(() => document.querySelector('.pvlb iframe')?.src || '');

// 1a. A computer.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await fake(ctx);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/portfolio'); await p.setContent(PORTFOLIO, { waitUntil: 'load' }); await sleep(300);
  await p.evaluate(() => scrollTo(0, 1000)); await sleep(100);
  // Note each picture the lightbox puts up (it goes once the live page has loaded).
  await p.evaluate(() => { window.pics = []; new MutationObserver((rs) => rs.forEach((r) => r.addedNodes.forEach((n) => n.tagName === 'IMG' && n.closest?.('.pvlb') && pics.push(n.getAttribute('src'))))).observe(document.body, { childList: true, subtree: true }); });
  await p.click('#card'); await sleep(500);
  assert.ok(await open(p), 'a link to a Preserve opens the lightbox');
  assert.equal(await frameSrc(p), 'https://view.preserve.studio/c/abcd2345/desktop', 'desktop layout on a computer');
  const st = await p.evaluate(() => { const f = document.querySelector('.pvlb iframe'); return { w: f.style.width, t: f.style.transform, still: pics.join(), title: document.querySelector('.pvlb-title').textContent }; });
  assert.equal(st.w, '1440px'); assert.match(st.t, /^scale\(0\.9/); assert.equal(st.still, 'https://view.preserve.studio/c/abcd2345/desktop-still.webp', 'the desktop picture shows while it loads'); assert.equal(st.title, 'Client site');
  await p.click('.pvlb-switch button:nth-child(2)'); await sleep(300);
  assert.equal(await frameSrc(p), 'https://view.preserve.studio/c/abcd2345/mobile', 'Phone switch loads the phone layout');
  await p.keyboard.press('Escape'); await sleep(400);
  assert.ok(!(await open(p)), 'Esc closes it');
  assert.equal(await p.evaluate(() => scrollY), 1000, 'the page is where it was');
  await p.evaluate(() => { pics.length = 0; }); await p.click('#inner'); await sleep(400);
  assert.equal(await frameSrc(p), 'https://view.preserve.studio/acme/client/work/desktop', 'an inner page opens that page');
  assert.equal(await p.evaluate(() => pics.length), 0, 'no first-page picture for an inner page');
  await p.click('.pvlb-x'); await sleep(400);
  assert.ok(!(await open(p)), 'the close button closes it');
  assert.equal(await p.evaluate(() => history.state), null, 'closing takes back its history step');
  const ignored = async (sel, mod) => { const pop = ctx.waitForEvent('page', { timeout: 1500 }).catch(() => null); await p.click(sel, mod ? { modifiers: [mod] } : {}); const tab = await pop; await sleep(300); const o = await open(p); if (tab) await tab.close(); if (!/^about:|^http:\/\/127/.test(p.url())) { await p.goBack(); await sleep(200); } return !o; };
  assert.ok(await ignored('#emb'), 'a link inside an embed is left alone');
  assert.ok(await ignored('#card', 'ControlOrMeta'), 'a cmd/ctrl click is left alone');
  await ctx.close();
}

// 1b. A phone: the phone layout, full screen, and the back button closes it.
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await fake(ctx);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/portfolio'); await p.setContent(PORTFOLIO, { waitUntil: 'load' }); await sleep(300);
  await p.tap('#card'); await sleep(500);
  assert.equal(await frameSrc(p), 'https://view.preserve.studio/c/abcd2345/mobile', 'phone layout on a phone');
  const full = await p.evaluate(() => { const r = document.querySelector('.pvlb-panel').getBoundingClientRect(); return [Math.round(r.width), innerWidth, !!document.querySelector('.pvlb-switch')]; });
  assert.equal(full[0], full[1], 'it fills the screen'); assert.ok(!full[2], 'no Desktop switch on a phone');
  await p.goBack(); await sleep(400);
  assert.ok(!(await open(p)), 'the back button closes it');
  await ctx.close();
}

// 2. The app card (demo).
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const seen = [];
  await fake(ctx, seen);
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base + '/?demo', { waitUntil: 'load' }); await sleep(800);
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'load' }); await sleep(800);
  await p.getByText('Continue with Google').click(); await sleep(900);
  await p.click('[data-embed="q9398e5j"]'); await sleep(500);
  const card = await p.evaluate(() => document.querySelector('#cdlg .lbox')?.innerText.replace(/\s+/g, ' ') || '');
  assert.match(card, /Or open it in a lightbox/i); assert.match(card, /Where to paste it/);
  assert.equal(await p.evaluate(() => document.querySelector('#cdlg .lbox a').href), 'https://preserve.studio/help/open-in-a-lightbox/');
  await p.click('[data-lb="code"]'); await sleep(200);
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '<script src="https://view.preserve.studio/_p/lightbox.js" defer></script>');
  await p.click('[data-lb="link"]'); await sleep(200);
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /^https:\/\/view\.preserve\.studio\/.+\/minaab\/$/);
  // The frame picker redraws the card: the lightbox buttons still work after it.
  await p.click('[data-fr="line"]'); await sleep(200);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.click('#lbimg')]);
  assert.equal(dl.suggestedFilename(), 'minaab.jpg');
  const file = await dl.path();
  const size = await p.evaluate(async (b64) => { const i = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext('2d'); g.drawImage(i, 0, 0); const px = g.getImageData(i.width / 2, i.height - 2, 1, 1).data; return [i.width, i.height, px[0] > 180 && px[2] < 80]; }, fs.readFileSync(file).toString('base64'));
  assert.deepEqual(size, [1440, 900, true], 'a 1440 by 900 picture of the top of the Preserve');
  assert.ok(seen.includes('/c/q9398e5j/desktop-still.webp'));
  await ctx.close();
}

assert.deepEqual(errors, [], 'no page errors');
await browser.close(); srv.close();
console.log('lightbox share: ok');
