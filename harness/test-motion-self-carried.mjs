// A card carried along by an endless row keeps its own look while the row's transform changes: the check's "moves by
// itself" watch compared each part's own transform, so it never found such a card moving, and a sticker on one read as
// an entrance lost wherever the copy's row stood elsewhere in its round (homeup.nl's hero house cards, Webflow clean
// test, 2026-12-26). What moves the boxes holding a part counts too (check.mjs movesByItself, PRESERVE_OFF=selfCarried).
// Usage: node test-motion-self-carried.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { movesByItself, opensInView, textFlickers } = await import('./check.mjs');
const { serve } = await import('./gate.mjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-self-carried-'));
const cards = Array.from({ length: 30 }, (_, j) => `<div style="flex:0 0 280px;height:200px;margin-right:16px;background:#ddd"><span style="display:block;width:120px;height:30px;background:#c33">New ${j}</span></div>`).join('');
fs.writeFileSync(path.join(root, 'desktop.html'), `<!doctype html><style>body{margin:0}</style><div style="height:120px"></div><div style="overflow:hidden"><div id="row" style="display:flex;width:max-content">${cards}</div></div><div style="height:2000px"></div>
<script>var r=document.getElementById('row'),t0=performance.now();(function f(now){r.style.transform='translate3d('+(-((now-t0)*0.07)%8880).toFixed(2)+'px,0,0)';requestAnimationFrame(f)})(t0)</script>`);
const srv = await serve(root), browser = await launch();
try {
  const at = `http://127.0.0.1:${srv.address().port}/desktop`;
  const on = await movesByItself(browser, at, 'desktop', ['in:0:1'], { ms: 4000, settle: 500 });
  assert.ok(on.has('in:0:1'), 'a card carried by the drifting row moves by itself');
  process.env.PRESERVE_OFF = 'selfCarried';
  const off = await movesByItself(browser, at, 'desktop', ['in:0:1'], { ms: 4000, settle: 500 });
  assert.ok(!off.has('in:0:1'), 'with the switch off it is not found');
  // Words a fitting script never stops resizing by under a pixel are no movement; words that grow, or drift, are
  // (check.mjs textFlickers, 2027-01-01).
  { const word = (id, js) => `<div id="${id}" style="height:90px"><span style="font-size:44px">Our Mission</span></div><script>(function(){var s=document.querySelector('#${id} span'),n=0;setInterval(function(){n++;${js}},20)})()</script>`;
    fs.writeFileSync(path.join(root, 'desktop.html'), `<!doctype html><body style="margin:0">${word('fit', "s.style.fontSize=[44.6,44.9,45.3][n%3]+'px'")}${word('grow', "s.style.fontSize=(44+n%30)+'px'")}${word('drift', "s.style.fontSize=[44.6,44.9][n%2]+'px';s.style.marginLeft=(n%60)+'px'")}${word('still', '')}</body>`);
    assert.deepEqual([...await textFlickers(browser, at, 'desktop', ['fit', 'grow', 'drift', 'still'], { ms: 1200, settle: 300 })], ['fit'], 'only the words that flicker in place'); }
  // The opening of a copy seen from inside the page (check.mjs opensInView; Kidznbaby's opening words, 2026-12-27): a part
  // that fades in counts, one that is there in one instant and one that never changes do not.
  process.env.PRESERVE_OFF = '';
  const box = (id, x, y) => `<div id="${id}" style="position:absolute;left:${x}px;top:${y}px;width:200px;height:60px;background:#c33">Words</div>`;
  fs.writeFileSync(path.join(root, 'mobile.html'), `<!doctype html><style>body{margin:0;height:3000px}#a{opacity:0;transition:opacity .5s}#b{opacity:0}.go #a,.go #b{opacity:1}</style>${box('a', 20, 20)}${box('b', 1200, 20)}${box('c', 20, 760)}
<script>setTimeout(function(){document.body.className='go'},150)</script>`);
  const seen = await opensInView(browser, `http://127.0.0.1:${srv.address().port}/mobile`, 'desktop', ['in:0:0', 'in:0:3', 'in:2:0', 'in:5:0'], { ms: 1500 });
  assert.deepEqual([...seen], ['in:0:0'], 'only the part that fades in');
  // A page that fades in as a whole (Kerimé Ataker, 2027-01-02) brings every part of its first screen in, below it nothing.
  fs.writeFileSync(path.join(root, 'whole.html'), `<!doctype html><style>body{margin:0;height:4000px;opacity:0;transition:opacity .6s}.go{opacity:1}</style>${box('a', 20, 20)}${box('b', 1200, 700)}<script>setTimeout(function(){document.body.className='go'},150)</script>`);
  const at3 = `http://127.0.0.1:${srv.address().port}/whole`, W = ['in:0:0', 'in:2:3', 'in:9:0'];
  assert.deepEqual([...await opensInView(browser, at3, 'desktop', W, { ms: 1500 })], ['in:0:0', 'in:2:3'], 'the whole page fades in');
  process.env.PRESERVE_OFF = 'entranceWholePage';
  assert.deepEqual([...await opensInView(browser, at3, 'desktop', W, { ms: 1500 })], [], 'rule off');
  process.env.PRESERVE_OFF = '';
  // A row at the foot of the first screen that slides in on the first turn of the wheel counts; one that is simply there
  // beside it does not, nor one further down (Ecostrong's product row, 2026-12-28).
  fs.writeFileSync(path.join(root, 'edge.html'), `<!doctype html><style>body{margin:0;height:4000px}#e{opacity:0;transform:translateY(20px);transition:all .5s}.go #e{opacity:1;transform:none}</style>
${['e', 'f'].map((id, i) => `<div id="${id}" style="position:absolute;left:${20 + i * 900}px;top:880px;width:300px;height:400px;background:#36c">Card</div>`).join('')}
<script>addEventListener('scroll',function(){document.body.className='go'})</script>`);
  const down = ['in:3:0', 'in:3:3', 'in:7:0'], at2 = `http://127.0.0.1:${srv.address().port}/edge`;
  assert.deepEqual([...await opensInView(browser, at2, 'desktop', down, { ms: 800 })], ['in:3:0'], 'only the card that slides in at the edge');
  process.env.PRESERVE_OFF = 'entranceEdge';
  assert.deepEqual([...await opensInView(browser, at2, 'desktop', down, { ms: 800 })], [], 'rule off');
  process.env.PRESERVE_OFF = '';
  console.log('motion self carried: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
