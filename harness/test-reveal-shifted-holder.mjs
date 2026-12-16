// A photo wall whose script puts every tile at the top of the wall and moves it to its place with a transform, each
// picture showing the moment its tile comes into the window (The Babe's gallery, 2026-12-15). Read by its layout
// place alone, every tile below the first row seemed to sit at the wall's top: its start point came out a whole
// window late, and the copy showed those tiles only once the wall's top had left the window (the entrance check held
// the copy for eight of ten). The recorder and the copy's player both count the holder's shift.
// Usage: node test-reveal-shifted-holder.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { scrollReveals } from './capture.mjs';
import { REVEAL_SCRIPT } from './build.mjs';

const tiles = [0, 1, 2, 3, 4, 5].map((i) => `<div class="tile" style="position:absolute;width:400px;transform:translate3d(${(i % 2) * 400}px, ${Math.floor(i / 2) * 700}px, 0px)"><div class="pic" id="p${i}"></div></div>`).join('');
const live = `<!doctype html><style>body{margin:0}.gap{height:1200px}.wall{position:relative;height:2100px}.pic{height:680px;background:#2a8;opacity:0}.pic.in{opacity:1}</style>
<div class="gap"></div><div class="wall">${tiles}</div><div class="gap"></div>
<script>var io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){io.unobserve(x.target);x.target.classList.add('in')}})});
[].forEach.call(document.querySelectorAll('.pic'),function(p){io.observe(p)});</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(500);
  await scrollReveals(page);
  const got = Object.fromEntries(await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal'))])));
  assert.deepEqual(Object.keys(got).sort(), ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'], 'every tile is kept: ' + Object.keys(got));
  for (const [id, o] of Object.entries(got)) assert.ok(o.f > -0.05 && o.f < 0.1, `${id} starts as it comes into the window, whichever row it is in: ${o.f}`);
  // The copy: saved shown, the site's code gone. Each row shows as it comes in, and not before.
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); document.querySelectorAll('.pic').forEach((p) => p.classList.add('in')); return document.documentElement.outerHTML; });
  copy = '<!doctype html>' + html.replace('</body>', REVEAL_SCRIPT + '</body>');
  const p2 = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await p2.goto(base + '/copy', { waitUntil: 'load' }); await sleep(300);
  const shown = () => p2.evaluate(() => [...document.querySelectorAll('.pic')].map((p) => +getComputedStyle(p).opacity > 0.9 ? 1 : 0).join(''));
  const to = async (y) => { await p2.evaluate((v) => scrollTo(0, v), y); await sleep(400); };
  assert.equal(await shown(), '000000', 'nothing shows before the wall is reached');
  await to(500); assert.equal(await shown(), '110000', 'the first row shows as it comes in: ' + await shown());
  await to(1200); assert.equal(await shown(), '111100', 'the second row as it comes in, the wall\'s top still in the window: ' + await shown());
  await to(1900); assert.equal(await shown(), '111111', 'and the third: ' + await shown());
  console.log('ok');
} finally { await browser.close(); srv.close(); }
