// A holder hidden as a whole until it is scrolled to (opacity 0 in the stylesheet), then switched on by its script with
// an "animation" that holds one look from start to end, while the parts inside fade and slide in one after another by
// animations of the browser's (a theme's reveal-on-scroll section; Lindsay Letters, 2026-12-22). The recorder kept the
// holder's do-nothing animation and nothing for the parts, so the copy showed the section simply there. Now the holder
// is read frame by frame and each part inside is taken up when its own animation starts.
// Usage: node test-reveal-inside-holder.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollReveals, revealAside } = await import('./capture.mjs');
const { REVEAL_SCRIPT } = await import('./build.mjs');

const live = `<!doctype html><style>body{margin:0}.gap{height:1500px}#hold{opacity:0;display:flex;gap:20px;height:400px}.part{width:300px;height:300px;background:#2a8}</style>
<div class="gap"></div><div id="hold"><div class="part" id="a"></div><div class="part" id="b"></div></div><div class="gap"></div>
<script>var h=document.getElementById('hold');var io=new IntersectionObserver(function(es){if(!es[0].isIntersecting)return;io.disconnect();
h.animate([{opacity:1},{opacity:1}],{duration:1000,fill:'forwards'});h.style.opacity=1;
['a','b'].forEach(function(i,n){var e=document.getElementById(i);var x=e.animate([{opacity:0,transform:'translateY(30px)'},{opacity:1,transform:'translateY(0px)'}],{duration:500,delay:n*200,fill:'both'});x.finished.then(function(){e.style.opacity=1;e.style.transform='translateY(0px)';x.cancel()})})},{threshold:.2});io.observe(h);</script>`;
let copy = '';
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/copy' ? copy : live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(800);
  const n = await scrollReveals(page);
  const got = Object.fromEntries(await page.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal'))])));
  assert.ok(got.a && got.b, `the parts inside are kept (got ${n}: ${Object.keys(got)})`);
  const a = got.a.a[0];
  assert.ok(a.d === 500 && +a.k[0].opacity === 0 && +a.k[a.k.length - 1].opacity === 1, 'the fade as the browser ran it: ' + JSON.stringify(a));
  assert.ok(got.b.a[0].dl === 200 || got.b.st >= 150, 'the second part starts after the first: ' + JSON.stringify(got.b).slice(0, 300));
  if (got.hold) assert.ok(got.hold.a.every((x) => new Set(x.k.map((f) => String(f.opacity))).size > 1), 'the holder is not kept with an animation that changes nothing: ' + JSON.stringify(got.hold));
  const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  copy = '<!doctype html>' + html.replace('</body>', REVEAL_SCRIPT + '</body>');
  const c = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await c.goto(base + '/copy', { waitUntil: 'load' }); await sleep(200);
  const op = () => c.evaluate(() => +getComputedStyle(document.getElementById('b')).opacity * +getComputedStyle(document.getElementById('hold')).opacity);
  await c.mouse.move(600, 400);
  for (let y = 0; y < 1000; y += 100) { await c.mouse.wheel(0, 100); await sleep(60); }
  await sleep(100); const mid = await op(); await sleep(1500); const end = await op();
  assert.ok(mid < 0.9, 'the second part is still coming in just after the section enters the window: ' + mid);
  assert.equal(end, 1, 'shown once it is over');
  // A row's part that lies out of sight to the side keeps no entrance (Augustink's small photos); the one on show, the one
  // below the window and one that belongs to the page's opening do.
  const e = (id, f) => `<img id="${id}" alt="" width="100" height="80" data-pv-reveal='${JSON.stringify({ f, a: [{ d: 500, k: [{ opacity: 0 }, { opacity: 1 }] }] })}'>`, r = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await r.setContent(`<div style="overflow:hidden;width:300px"><div style="display:flex;width:900px">${e('in', -0.1)}<div style="width:300px"></div>${e('aside', 0.7)}${e('opening', -3)}</div></div><div style="height:2000px"></div>${e('below', 0.1)}<i id="dot" style="display:block;width:8px;height:8px" data-pv-reveal='${JSON.stringify({ f: 0.76, a: [{ d: 16, k: [{ offset: 0, opacity: '0.2' }, { offset: 1, opacity: '0.9' }] }] })}'></i>`);
  assert.equal(await r.evaluate(revealAside), 2); assert.deepEqual(await r.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((x) => x.id)), ['in', 'opening', 'below']);
  // A card at the window's edge that fades something in when pointed at is not an entrance: the pointer is on nothing.
  const cards = async (off) => { if (off) process.env.PRESERVE_OFF = off; const q = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await q.setContent('<style>body{margin:0}.card{width:300px;height:300px;background:#eee}.over{height:300px;opacity:0;background:#357;transition:opacity .3s}.card:hover .over{opacity:.6}</style><div style="height:1200px"></div><div class="card"><div class="over" id="over"></div></div><div style="height:900px"></div>');
    await q.mouse.move(1, 1); await sleep(200); await scrollReveals(q); delete process.env.PRESERVE_OFF; const k = await q.evaluate(() => document.getElementById('over').hasAttribute('data-pv-reveal')); await q.close(); return k; };
  assert.deepEqual([await cards(''), await cards('revealPointerOff')], [false, true], 'the pointed-at look is no entrance');
  // A section that fades in by a transition of the stylesheet's, its words with a later fade of their own, standing still
  // below the window's foot and marked hidden as the section starts (Kerimé Ataker, 2026-12-30): the words keep theirs.
  const words = async (off, tall) => { if (off) process.env.PRESERVE_OFF = off; const q = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await q.setContent('<style>body{margin:0}.an{opacity:0;visibility:hidden}.on,.on .an{opacity:1;visibility:visible}.sec{height:600px;background:#eee;transition:.55s ease-in-out .15s}.sec .an{transition:.5s ease-in-out .35s;margin:0 100px;position:relative;top:220px;height:90px;background:#357}' + (tall ? '.sec{height:1600px}.sec .an{top:700px}' : '') + '</style><div style="height:1500px"></div><div class="sec an" id="sec"><div class="an" id="words">Leather</div></div><div style="height:900px"></div><script>new IntersectionObserver(function(l){if(l[0].isIntersecting)sec.classList.add("on")}).observe(sec)</' + 'script>');
    await sleep(200); await scrollReveals(q); delete process.env.PRESERVE_OFF; const k = await q.evaluate(() => ['sec', 'words'].map((i) => document.getElementById(i).hasAttribute('data-pv-reveal'))); await q.close(); return k; };
  assert.deepEqual([await words(''), await words('revealInsideLate')], [[true, true], [true, false]], 'the words fade in after their section');
  // …also most of a window further down, in a section taller than the window (its desktop page, 2027-01-02).
  assert.deepEqual([await words('', true), await words('revealTallHolder', true)], [[true, true], [true, false]], 'and so do words far down a tall section');
  console.log('reveal inside holder: ok');
} finally { await browser.close(); srv.close(); }
