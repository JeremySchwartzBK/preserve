// Three sections of words that drift in as the page scrolls (Jeremy's review of spot check 4, 2026-12-24, gap row 286):
// the site's code writes a move and a fade on each word. The first sections' words took all sixty places the recorder
// had, and the last section's words, saved see-through and never looked at, stayed so: a whole screen of the copy
// stood blank. Seventy words come before the six looked at here. Made-up page.
// Usage: node test-scroll-linked-movers-past.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html><head><style>body{margin:0;font:30px sans-serif}
.w{display:inline-block;margin:0 8px}#early{height:900px;padding:300px 40px 0}#gap{height:1500px}#late{height:400px;padding:0 40px}section{height:1800px}</style></head><body>
<div id="early">${Array.from({ length: 70 }, (_, i) => `<span class="w e">w${i}</span>`).join('')}</div>
<div id="gap"></div><div id="late">${Array.from({ length: 6 }, (_, i) => `<span class="w l" id="l${i}">late${i}</span>`).join('')}</div><section></section>
<script>(function(){var es=[].slice.call(document.querySelectorAll('.e')),ls=[].slice.call(document.querySelectorAll('.l')),late=document.getElementById('late');
function c(x){return Math.max(0,Math.min(1,x))}
function tick(){var p=c(scrollY/500);es.forEach(function(e,i){e.style.translate=((1-p)*-(40+i)).toFixed(1)+'px';e.style.opacity=(0.2+0.8*p).toFixed(3)});
var q=c((innerHeight-late.getBoundingClientRect().top-100)/400);ls.forEach(function(e,i){e.style.translate=((1-q)*(i%2?120:-120)).toFixed(1)+'px';e.style.opacity=q.toFixed(3)})}
addEventListener('scroll',tick,{passive:true});tick()})();</script></body></html>`;

const browser = await launch();
try {
  const look = (pg) => pg.evaluate(() => [0, 1, 5].map((i) => { const e = document.getElementById('l' + i); return { op: Math.round(+getComputedStyle(e).opacity * 100) / 100, x: Math.round(e.getBoundingClientRect().left) }; }));
  const at = async (pg, y) => { await pg.evaluate((y) => scrollTo(0, y), y); await pg.waitForTimeout(250); return look(pg); };
  const YS = [0, 1900, 2050, 2150, 2250, 2800];
  const live = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await live.setContent(html); await live.waitForTimeout(300);
  const L = []; for (const y of YS) L.push(await at(live, y));
  assert.ok(L[0][0].op === 0 && L[5][0].op === 1 && L[3][0].op > 0.1 && L[3][0].op < 0.9, 'the made-up page brings its late words in as meant: ' + JSON.stringify(L));

  const run = async (off) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(html); await page.waitForTimeout(300);
    if (off) process.env.PRESERVE_OFF = 'scrollMoversPast'; else delete process.env.PRESERVE_OFF;
    const n = await scrollLinked(page);
    const marks = await page.evaluate(() => ({ late: document.querySelectorAll('.l[data-pv-scroll]').length, early: document.querySelectorAll('.e[data-pv-scroll]').length }));
    const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
    await page.close();
    return { n, marks, saved };
  };
  const old = await run(true);
  assert.ok(old.marks.late === 0 && old.marks.early === 60, 'without the rule the late words are not recorded (the miss): ' + JSON.stringify(old.marks));
  const { marks, saved } = await run(false);
  assert.ok(marks.late === 6 && marks.early === 70, 'every word that moves with the scroll is recorded: ' + JSON.stringify(marks));
  const copy = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>')); await copy.waitForTimeout(300);
  for (const [k, y] of YS.entries()) {
    const c = await at(copy, y), l = L[k];
    c.forEach((v, i) => { assert.ok(Math.abs(v.op - l[i].op) <= 0.12, `at ${y} late word ${i} shows as much as on live: ${v.op} against ${l[i].op}`); assert.ok(Math.abs(v.x - l[i].x) <= 14, `at ${y} late word ${i} is where it is on live: ${v.x} against ${l[i].x}`); });
  }
  console.log('scroll-linked movers past: ok');
} finally { await browser.close(); }
