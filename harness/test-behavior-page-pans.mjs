// A page a little wider than a phone's screen slides sideways as a whole under a swipe (Detour Coffee's is 6 px too
// wide, Shopify round 1: three "moves when dragged on the live page, not in the copy", the page itself among them).
// The check notes that the page slid, and doesn't count it as a strip the copy lost; a strip that really moves on a
// page that stays put still counts. Since 2026-12-30 the live page is given the copy's sideways clip first
// (phoneRootClip), so it holds still like the copy; noting the slide is what is left for a page the clip can't hold,
// and is tested with that clip off. Usage: node test-behavior-page-pans.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { probeBehavior, compareBehavior } from './behavior.mjs';
import { launch } from './lib.mjs';

const page = (extra) => `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}
.carousel{width:360px;height:260px;margin:40px 15px;background:linear-gradient(90deg,#c33 0 25%,#3c3 25% 50%,#33c 50% 75%,#cc3 75%)}
.tall{height:1400px;background:repeating-linear-gradient(90deg,#eee 0 40px,#bbb 40px 80px)}</style></head>
<body><section id="s1" data-section-id="s1"><div class="carousel"></div></section>${extra}<div class="tall"></div></body></html>`;
const pages = { '/wide': page('<div style="width:520px;height:30px;background:repeating-linear-gradient(90deg,#000 0 20px,#fff 20px 40px)"></div>'), '/fits': page('') };
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(pages[q.url] || ''); }).listen(0);
const base = `http://localhost:${srv.address().port}`;
const browser = await launch();
try {
  const held = await probeBehavior(browser, base + '/wide', 'mobile');
  assert.ok(!Object.values(held.drag).some((d) => d.pan || d.dragged > 0.01), 'with the clip the wide page holds still: ' + JSON.stringify(held.drag));
  process.env.PRESERVE_OFF = 'phoneRootClip';
  const live = await probeBehavior(browser, base + '/wide', 'mobile');
  delete process.env.PRESERVE_OFF;
  const copy = await probeBehavior(browser, base + '/fits', 'mobile', { isCopy: true });
  const pans = Object.values(live.drag).filter((d) => d.pan);
  assert.ok(pans.length > 0, 'the wide page is seen to slide: ' + JSON.stringify(live.drag));
  assert.ok(!Object.values(copy.drag).some((d) => d.pan), 'the page that fits stays put');
  assert.deepEqual((compareBehavior(live, copy, 'mobile')['drag-lost'] || []), [], 'a page that slides is not a strip the copy lost');
  assert.deepEqual((compareBehavior(held, copy, 'mobile')['drag-lost'] || []), [], 'nor is a page the clip holds');
  // A strip that moves on a page that stays put still counts.
  const lost = compareBehavior({ drag: { s1: { idle: 0, dragged: 0.4 } }, at: {} }, { drag: { s1: { idle: 0, dragged: 0 } }, at: {} }, 'mobile');
  assert.ok((lost['drag-lost'] || []).length === 1, JSON.stringify(lost));
  console.log('behavior page pans: ok');
} finally { await browser.close(); srv.close(); }
