// A scroll-tied move that the live page wrote as a share of the part's own size (translate(-50%, -50%) plus a few
// pixels of drift) is recorded in pixels at one window size. In a narrower window the part is smaller and the same
// pixels put it past the window's edge (Vino Disco's bottle picture, 77 px off at 1024 px; Shopify working set,
// 2026-12-22). The recorder notes the shares and the size they were read at; the scroll player shifts by the
// difference. Usage: node test-scroll-fx-share-of-size.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { SCROLL_FX_SCRIPT } = await import('./build.mjs');
const { scrollLinked } = await import('./capture.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:900px}.box{position:relative;height:400px}
#pic{position:absolute;left:50%;top:50%;width:60vw;height:20vw;background:#36c;transform:translate3d(calc(-50% + var(--dx,0px)),calc(-50% + var(--dy,0px)),0) rotate3d(1,0,0,0deg) scale(1,1)}</style>
<div class="gap"></div><div class="box"><div id="pic"></div></div><div class="gap"></div><div class="gap"></div>
<script>addEventListener('scroll',function(){pic.style.setProperty('--dx',(scrollY/50)+'px');pic.style.setProperty('--dy',(scrollY/25)+'px')},{passive:true})</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(500);
  await scrollLinked(page);
  const rec = await page.evaluate(() => [pic.getAttribute('data-pv-scroll-pc'), (pic.getAttribute('data-pv-scroll') || '').length > 10]);
  assert.deepEqual(rec, ['-50,-50,840,280', true], 'the shares and the size they were read at go with the record: ' + JSON.stringify(rec));
  // The copy: the same page without its script, with our player, in a narrower window.
  const marks = await page.evaluate(() => ({ s: pic.getAttribute('data-pv-scroll'), pc: pic.getAttribute('data-pv-scroll-pc') }));
  const copy = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await copy.setContent(live.replace(/<script>[\s\S]*<\/script>/, '').replace('<div id="pic">', `<div id="pic" data-pv-scroll='${marks.s}' data-pv-scroll-pc="${marks.pc}">`) + SCROLL_FX_SCRIPT); await sleep(300);
  const box = await copy.evaluate(() => { const r = pic.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; });
  assert.equal(box[1], 600); assert.ok(Math.abs(box[0] - 200) <= 2, 'centred in the narrower window (left 200 of 1000), not 120 px to the left of that: ' + box[0]);
  // Past the end of its stretch, repainting (a scroll that changes nothing, a resize) leaves the part where it is:
  // the shift is not added to the record again each time.
  await copy.evaluate(() => scrollTo(0, 1e6)); await sleep(300);
  const at = () => copy.evaluate(() => { const r = pic.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; });
  const before = await at();
  for (let i = 0; i < 6; i++) { await copy.evaluate(() => dispatchEvent(new Event('resize'))); await sleep(60); }
  assert.deepEqual(await at(), before, 'six repaints at the end of the stretch move nothing');
  await copy.evaluate(() => pic.removeAttribute('data-pv-scroll-pc'));
  console.log('scroll fx share of size: ok');
} finally { await browser.close(); srv.close(); }
