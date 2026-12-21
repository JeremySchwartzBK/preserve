// A strip whose items each move on by the strip's whole length once they have gone past its start, while the strip
// itself slides on and never jumps back (ramp.com's phone ticker and review rows, a Framer Motion ticker, 2026-12-12).
// No item repeats and nothing jumps, so it was saved frozen. The recorder now takes the length the items move by as the
// repeat (w), and our ticker moves the items round the same way: the strip keeps moving, its band never empties, and it
// stays seamless. Usage: node test-tm-items-wrap.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { timedMotion } from './capture.mjs';
import { TICKER_SCRIPT } from './build.mjs';
const b = await launch();
const W = [120, 150, 90, 130, 110], L = W.reduce((a, c) => a + c, 0); // 600
const items = W.map((w, i) => `<li style="flex:none;width:${w}px;height:40px;background:hsl(${i * 60},60%,50%)">${'ABCDE'[i]}</li>`).join('');
const site = (dir) => `<!doctype html><body style="margin:0"><div style="height:100px"></div><div style="overflow:hidden;width:360px">
<ul id="u" style="display:flex;list-style:none;margin:0;padding:0;will-change:transform">${items}</ul></div>
<script>var u=document.getElementById('u'),K=[].slice.call(u.children),t0=performance.now(),E=[],s=0;K.forEach(function(k){E.push(k.offsetLeft+k.offsetWidth)});
(function f(){var x=(performance.now()-t0)/1000*80;u.style.transform='translateX('+((${dir})*x)+'px)';
K.forEach(function(k,i){var n=Math.floor((x-E[i])/${L})+1;if((${dir})>0)n=Math.floor((x+K[i].offsetLeft-360)/${L})+1;k.style.transform=n>0?'translateX('+(-(${dir})*n*${L})+'px)':'none'});requestAnimationFrame(f)})()</script></body>`;
for (const dir of [-1, 1]) {
  const p = await b.newPage({ viewport: { width: 360, height: 500 } });
  await p.setContent(site(dir));
  // The row's own travel had been taken for an entrance by an earlier step: the ticker takes the row's place over,
  // and the entrance keeps only its fade (ramp.com's review rows shook on the spot for three seconds, 2026-12-14).
  await p.evaluate((dir) => document.getElementById('u').setAttribute('data-pv-reveal', JSON.stringify({ a: [{ k: [{ offset: 0, transform: 'matrix(1, 0, 0, 1, -15, 0)', ...(dir < 0 ? { opacity: '0' } : {}) }, { offset: 1, transform: 'matrix(1, 0, 0, 1, -2015, 0)', ...(dir < 0 ? { opacity: '1' } : {}) }], d: 16, dl: 0, e: 'linear', n: 1 }], f: -0.1, st: 0 })), dir);
  await timedMotion(p, { hover: false });
  const rv = await p.evaluate(() => document.getElementById('u').getAttribute('data-pv-reveal'));
  if (dir < 0) assert.ok(rv && !/transform/.test(rv) && /opacity/.test(rv), 'the entrance keeps its fade, not the row\'s place: ' + rv);
  else assert.equal(rv, null, 'an entrance that was only the row\'s travel is dropped');
  const c = await p.evaluate(() => JSON.parse(document.getElementById('u').getAttribute('data-pv-tick') || 'null'));
  assert.ok(c && c.k === 'x' && c.w === 1 && Math.abs(c.p - L) < 2 && Math.sign(c.v) === dir, 'recorded with its items wrapping round: ' + JSON.stringify(c));
  // The copy: the site's code gone, the strip saved where it stood, our ticker plays it.
  const html = await p.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  await p.setContent(html + TICKER_SCRIPT);
  const look = () => p.evaluate(() => { const u = document.getElementById('u'), v = u.parentElement.getBoundingClientRect();
    const seen = [...u.children].filter((k) => { const r = k.getBoundingClientRect(); return r.right > v.left && r.left < v.right; });
    // Every point of the band is covered by an item, and nothing overlaps.
    const rs = seen.map((k) => k.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    let gap = rs.length ? Math.max(0, rs[0].left - v.left) : 360; for (let i = 1; i < rs.length; i++) gap = Math.max(gap, Math.abs(rs[i].left - rs[i - 1].right));
    gap = Math.max(gap, rs.length ? v.right - rs[rs.length - 1].right : 0);
    return { first: rs.length ? Math.round(rs[0].left) : null, gap: Math.round(gap), t: new DOMMatrix(getComputedStyle(u).transform).m41 }; });
  let prev = await look(); const seenFirst = new Set();
  for (let i = 0; i < 18; i++) { await p.waitForTimeout(500); const cur = await look();
    assert.ok(cur.gap <= 1, `no gap in the band (dir ${dir}, ${i}): ` + JSON.stringify(cur));
    seenFirst.add(cur.first); prev = cur; }
  assert.ok(seenFirst.size > 5, 'it keeps moving: ' + [...seenFirst].join(','));
  await p.close();
}
await b.close();
console.log('tm items wrap: ok');
