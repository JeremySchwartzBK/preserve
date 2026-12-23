// A drawing an animation player keeps redrawing (a Lottie) plays in the copy, from the owner's own data file.
// The site's code is dropped, so such a drawing stood still at whatever frame it was saved at (Advalo's five animated
// figures, Jucas's ten: Webflow round f3, 2026-12-22). Here a page plays one the way sites do, and each part of the
// fix is tried: the capture step finds it and names its file, and leaves one that does not play by itself; the data
// file is read whether it is plain or the zipped kind with its pictures inside; and the copy's own script plays it.
// Usage: node test-lottie.mjs
import http from 'node:http';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { drawnAnimations, animationData, unzip, playerSource, LOTTIE_SCRIPT } from './lottie.mjs';

// A square that slides across in one second.
const anim = (extra = {}) => ({ v: '5.7.0', fr: 30, ip: 0, op: 30, w: 200, h: 100, nm: 't', ddd: 0, assets: [], layers: [{ ddd: 0, ind: 1, ty: 4, nm: 'sq', sr: 1, ks: { o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 1, k: [{ t: 0, s: [20, 50, 0], e: [180, 50, 0], i: { x: 0.5, y: 0.5 }, o: { x: 0.5, y: 0.5 } }, { t: 29, s: [180, 50, 0] }] }, a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] } }, ao: 0, shapes: [{ ty: 'gr', it: [{ ty: 'rc', d: 1, s: { a: 0, k: [30, 30] }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: 0 } }, { ty: 'fl', c: { a: 0, k: [0.1, 0.3, 0.8, 1] }, o: { a: 0, k: 100 }, r: 1 }, { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } }] }], ip: 0, op: 30, st: 0, bm: 0 }], ...extra });

// A zip as a .lottie file is: stored entries, then the directory.
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = Buffer.from(name), deflated = zlib.deflateRawSync(body), crc = zlib.crc32 ? zlib.crc32(body) : 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(deflated.length, 18); h.writeUInt32LE(body.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(deflated.length, 20); c.writeUInt32LE(body.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, n, deflated); dir.push(c, n); at += 30 + n.length + deflated.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 8); end.writeUInt16LE(dir.length / 2, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, d, end]);
}

// 1. The data file, plain and zipped.
{
  const plain = await animationData(Buffer.from(JSON.stringify(anim())));
  assert.equal(plain.op, 30, 'a plain file is read');
  assert.equal(await animationData(Buffer.from('{"not":"an animation"}')), null, 'other JSON is not taken for one');
  assert.equal(await animationData(Buffer.from('<html>')), null, 'nor is a page');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const withPic = anim({ assets: [{ id: 'image_0', w: 1, h: 1, u: '/images/', p: 'image_0.png', e: 0 }] });
  const z = zip({ 'manifest.json': Buffer.from(JSON.stringify({ animations: [{ id: 'one' }] })), 'animations/one.json': Buffer.from(JSON.stringify(withPic)), 'images/image_0.png': png });
  assert.deepEqual(Object.keys(unzip(z)).sort(), ['animations/one.json', 'images/image_0.png', 'manifest.json'], 'the zip is opened');
  const zipped = await animationData(z);
  assert.equal(zipped.op, 30, 'the zipped kind is read');
  assert.ok(/^data:image\/png;base64,iVBOR/.test(zipped.assets[0].p) && zipped.assets[0].e === 1 && zipped.assets[0].u === '', 'its picture is written into the animation');
  const beside = await animationData(Buffer.from(JSON.stringify(withPic)), async (rel) => (rel === '/images/image_0.png' ? png : null));
  assert.ok(/^data:image\/png/.test(beside.assets[0].p), 'a plain file\'s picture beside it is written in too');
}

const live = `<!doctype html><html><head><title>t</title><style>body{margin:0}.a{width:400px;height:200px}</style></head><body>
<h1>Animated</h1>
<div class="wrap"><div class="a" id="plays" data-src="/anim.json" data-loop="1" data-duration="4"></div></div>
<div style="height:1500px"></div>
<div class="a" id="still" data-src="/anim.json?x=2" data-loop="0"></div>
<div class="a" id="nofile"></div>
<script src="/player.js"></script>
<script>
lottie.loadAnimation({container:document.getElementById('plays'),renderer:'svg',loop:true,autoplay:true,path:'/anim.json'});
lottie.loadAnimation({container:document.getElementById('still'),renderer:'svg',loop:false,autoplay:false,path:'/anim.json?x=2'});
lottie.loadAnimation({container:document.getElementById('nofile'),renderer:'svg',loop:true,autoplay:true,path:'/anim.json?x=3'});
</script></body></html>`;
// The copy: the saved frame in the box, the mark as export-static.mjs leaves it, our script; the site's code gone.
const copy = (mark) => `<!doctype html><html><head><title>t</title><style>body{margin:0}.a{width:400px;height:200px}</style></head><body>
<h1>Animated</h1>
<div class="a" id="plays" data-pv-lottie='${JSON.stringify(mark)}'><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" class="saved"><g id="__lottie_element_2"><rect width="30" height="30"/></g></svg></div>
<div style="height:3000px"></div>
<div class="a" id="far" data-pv-lottie='${JSON.stringify(mark)}'><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" class="saved"><g id="__lottie_element_9"></g></svg></div>
${LOTTIE_SCRIPT}</body></html>`;
const asked = [];
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0]; asked.push(q.url);
  const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
  if (u === '/live') return send('text/html', live);
  if (u === '/copy') return send('text/html', copy({ id: 'abc', f: 'a/abc.lottie.js', p: 'a/player.js', loop: 1, dir: 1, dur: 4 }));
  if (u === '/anim.json') return send('application/json', JSON.stringify(anim()));
  if (u === '/player.js' || u === '/a/player.js') return send('text/javascript', playerSource());
  if (u === '/a/abc.lottie.js') return send('text/javascript', `__pvLottie("abc",${JSON.stringify(anim())});`);
  r.writeHead(404); r.end();
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  // 2. The capture step on the page as a site plays it.
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto(base + '/live', { waitUntil: 'load' }); await p.waitForTimeout(600);
  const got = await drawnAnimations(p);
  assert.equal(got.found, 3, 'all three drawings are seen: ' + JSON.stringify(got));
  assert.equal(got.kept, 1, 'the one that plays by itself and names its file is kept: ' + JSON.stringify(got));
  const mark = JSON.parse(await p.getAttribute('#plays', 'data-pv-lottie'));
  assert.equal(mark.src, base + '/anim.json', 'with its file');
  assert.equal(mark.loop, 1, 'and that it goes round');
  assert.equal(mark.dur, 4, 'and how long the page says one round takes');
  assert.equal(await p.getAttribute('#still', 'data-pv-lottie'), null, 'one that does not play by itself is left');
  assert.equal(await p.getAttribute('#nofile', 'data-pv-lottie'), null, 'so is one that names no file');
  assert.deepEqual(got.left.map((x) => x.why).sort(), ['does not move by itself', 'no file named'], JSON.stringify(got.left));
  assert.equal(await p.evaluate(() => scrollY), 0, 'the page is left where it was');
  await p.close();

  // 3. The copy plays it: the saved frame is replaced and the square moves; the far one waits until it is near.
  const q = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await q.goto(base + '/copy', { waitUntil: 'load' }); await q.waitForTimeout(700);
  const where = () => q.evaluate(() => { const g = document.querySelector('#plays svg g g'); return { saved: !!document.querySelector('#plays .saved'), svgs: document.querySelectorAll('#plays svg').length, t: g ? g.getAttribute('transform') : null }; });
  const a1 = await where(); await q.waitForTimeout(300); const a2 = await where();
  assert.ok(!a1.saved && a1.svgs === 1, 'the saved frame gave way to the player\'s drawing: ' + JSON.stringify(a1));
  assert.ok(a1.t && a2.t && a1.t !== a2.t, 'and it moves: ' + JSON.stringify([a1.t, a2.t]));
  // The file's own round is 1 s; the page asked for 4 s, so it plays at a quarter of its pace.
  assert.equal(await q.evaluate(() => document.getElementById('plays').__pvAnim.playSpeed), 0.25, 'at the pace the page asked for');
  assert.equal(await q.evaluate(() => !!document.querySelector('#far .saved')), true, 'the far one still shows its saved frame');
  assert.equal(asked.filter((u) => u === '/a/abc.lottie.js').length, 1, 'the file is asked for once');
  await q.evaluate(() => document.getElementById('far').scrollIntoView()); await q.waitForTimeout(700);
  assert.equal(await q.evaluate(() => !document.querySelector('#far .saved') && document.querySelectorAll('#far svg').length === 1), true, 'and plays once it is near');
  assert.equal(asked.filter((u) => u === '/a/abc.lottie.js').length, 1, 'from the file already read');
  await q.close();
} finally { await b.close(); srv.close(); }
console.log('ok: a drawing an animation player redraws plays in the copy');
process.exit(0);
