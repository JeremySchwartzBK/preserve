// A small photo set in a line of text that opens from its middle as the page scrolls (spot check 4 rerun, 2026-12-23):
// the site's code writes one named value on the photo's box ("--o: 0.4") and the stylesheet cuts the box by a share of
// its own size ("inset(-20% calc(50% - 50% * var(--o)))") and sizes the picture inside. Only a cut in pixels was read,
// and the pictures inside the first such pieces on the page took every place there was for looking inside, so the
// copy kept the photo shut for good. Twelve such pieces, two pictures in each, come before the photo here. Made-up page.
// Usage: node test-scroll-linked-clip-share.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><html><head><style>body{margin:0;font:40px sans-serif}
.early{height:60px;display:flex;opacity:calc(0.5 + 0.5 * var(--e))}.early b{display:block;width:60px;height:30px;background:#888;transform:scale(calc(1 + var(--e)))}
#gap{height:1400px}p{margin:0 100px}
#ip{--o:0;position:relative;display:inline-block;width:200px;height:100px;vertical-align:middle;clip-path:inset(-20% calc(50% - 50% * var(--o)) -20% calc(50% - 50% * var(--o)))}
#pic{position:absolute;inset:0;background:#c63;transform:scale(calc(1.25 - 0.25 * var(--o)))}
section{height:1800px}</style></head><body>
${Array.from({ length: 12 }, () => '<div class="early" style="--e:0"><b></b><b></b></div>').join('')}
<div id="gap"></div><p>Led by one person. <span id="ip" style="--o: 0.000;"><span id="pic"></span></span> We build things.</p><section></section>
<script>(function(){var ip=document.getElementById('ip'),es=[].slice.call(document.querySelectorAll('.early'));
function c(x){return Math.max(0,Math.min(1,x))}
function tick(){var r=ip.getBoundingClientRect();ip.style.setProperty('--o',c((innerHeight-r.top-100)/400).toFixed(3));
es.forEach(function(e){e.style.setProperty('--e',c(scrollY/600).toFixed(3))})}
addEventListener('scroll',tick,{passive:true});tick()})();</script></body></html>`;

const browser = await launch();
try {
  const look = (pg) => pg.evaluate(() => { const ip = document.getElementById('ip'), cp = getComputedStyle(ip).clipPath.match(/-?[\d.]+%/g) || [];
    return { side: cp.length ? parseFloat(cp[1]) : null, pic: Math.round(document.getElementById('pic').getBoundingClientRect().width) }; });
  const at = async (pg, y) => { await pg.evaluate((y) => scrollTo(0, y), y); await pg.waitForTimeout(250); return look(pg); };
  const YS = [0, 1400, 1520, 1620, 1720, 2300];
  const live = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await live.setContent(html); await live.waitForTimeout(300);
  const L = []; for (const y of YS) L.push(await at(live, y));
  assert.ok(L[0].side === 50 && L[5].side === 0 && L[0].pic === 250 && L[5].pic === 200 && L[3].side > 5 && L[3].side < 45, 'the made-up page opens its photo as meant: ' + JSON.stringify(L));

  const run = async (off) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.setContent(html); await page.waitForTimeout(300);
    if (off) await page.evaluate(() => { window.__pvNoClipShare = 1; });
    await scrollLinked(page);
    const marks = await page.evaluate(() => ({ clip: document.getElementById('ip').getAttribute('data-pv-scroll-clip'), pic: document.getElementById('pic').getAttribute('data-pv-scroll') }));
    const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
    await page.close();
    return { marks, saved };
  };
  const old = await run(true);
  assert.ok(!old.marks.clip && !old.marks.pic, 'without the rule the photo is not recorded (the miss): ' + JSON.stringify(old.marks));
  const { marks, saved } = await run(false);
  assert.ok(marks.clip && /"-20 50 -20 50"/.test(marks.clip) && /"-20 0 -20 0"/.test(marks.clip), 'a cut written as a share of the box is recorded, shut and open: ' + marks.clip);
  assert.ok(marks.pic && /matrix\(1\.25/.test(marks.pic), 'the picture inside a late piece gets its turn: ' + marks.pic);
  const copy = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await copy.setContent('<!doctype html>' + saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>')); await copy.waitForTimeout(300);
  for (const [k, y] of YS.entries()) {
    const c = await at(copy, y), l = L[k];
    assert.ok(c.side != null && Math.abs(c.side - l.side) <= 4, `at ${y} the copy's photo is as far open as live: ${c.side} against ${l.side}`);
    assert.ok(Math.abs(c.pic - l.pic) <= 6, `at ${y} the picture inside is the size it is on live: ${c.pic} against ${l.pic}`);
  }
  // The same cut with round corners, as Hikeep's film has it (Shopify working set, 2026-12-26): "inset(20% 35% 0% round
  // 16px)" at first, "inset(0%)" when open. Platforms other than Squarespace.
  const film = `<!doctype html><html><body style="margin:0"><div style="height:1400px"></div><div id="f" style="width:1000px;height:600px;background:#c63"></div><div style="height:1800px"></div>
<script>(function(){var f=document.getElementById('f');function tick(){var k=1-Math.max(0,Math.min(1,(800-f.getBoundingClientRect().top)/700));f.style.clipPath=k?'inset('+20*k+'% '+35*k+'% 0% round '+16*k+'px)':'inset(0%)'}
addEventListener('scroll',tick,{passive:true});tick()})();</script></body></html>`;
  const cut = async (pg, y) => { await pg.evaluate((y) => scrollTo(0, y), y); await pg.waitForTimeout(250); return pg.evaluate(() => { const c = getComputedStyle(document.getElementById('f')).clipPath, r = / round ([\d.]+)px/.exec(c); return [parseFloat((c.match(/-?[\d.]+(%|px)/g) || [])[1] ?? 0), r ? +r[1] : 0, c]; }); };
  const rec = async (off) => {
    process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = 'scrollClipRound';
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); await page.setContent(film); await page.waitForTimeout(300);
    const L = []; if (!off) for (const y of [600, 900, 1100, 1700]) L.push(await cut(page, y));
    await page.evaluate(() => scrollTo(0, 0)); await scrollLinked(page); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF;
    const mark = await page.evaluate(() => document.getElementById('f').getAttribute('data-pv-scroll-clip'));
    const saved = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.documentElement.outerHTML; }); await page.close();
    return { L, mark, saved };
  };
  assert.ok(!(await rec(true)).mark, 'without the rule the round cut is not recorded (the miss)');
  const R = await rec(false); assert.ok(R.mark, 'the round cut is recorded');
  const c2 = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await c2.setContent('<!doctype html>' + R.saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>')); await c2.waitForTimeout(300);
  for (const [k, y] of [600, 900, 1100, 1700].entries()) { const c = await cut(c2, y), l = R.L[k];
    assert.ok(Math.abs(c[0] - l[0]) <= 2 && Math.abs(c[1] - l[1]) <= 1.5, `at ${y} the copy's round cut is as live's: ${c} against ${l}`); }
  // Two full-window pictures, the second coming up over the first (My Cure Store, 2026-12-28): the script writes the cut
  // by its four corners, only while the section passes and one scroll late, and holds each picture in the window
  // meanwhile. It leaves the cut above the box going down and at its edge coming up. Platforms other than Squarespace.
  const HOLD = `(function(){var S=document.getElementById('s'),m=[].slice.call(document.querySelectorAll('.m'));addEventListener('scroll',function(){var t=S.getBoundingClientRect().top;m.forEach(function(x,i){var on=t<=0&&t>-innerHeight*1.5;x.style.position=on?'fixed':'absolute'})},{passive:true})})()`;
  const two = `<!doctype html><html><body style="margin:0"><div style="height:200px"></div><div id="s"><div class="i"><div class="m"><div class="w" style="background:#c63"></div></div></div><div class="i"><div class="m"><div class="w" id="w2" style="background:#36c"></div></div></div></div><div style="height:2600px"></div>
<style>.i{position:relative;height:100vh}.m{position:absolute;top:0;left:0;width:100%;height:100vh}.w{height:100%}</style><script id="hold">${HOLD}</script>
<script>(function(){var w=document.getElementById('w2'),i=w.closest('.i'),late=null;addEventListener('scroll',function(){var t=i.getBoundingClientRect().top;if(late!=null)w.style.clipPath='polygon(0px '+late+'px, 100% '+late+'px, 100% 100%, 0% 100%)';late=t>innerHeight?innerHeight+1:Math.max(-140,Math.round(t))},{passive:true})})();</script></body></html>`;
  const top2 = async (pg, y) => { for (const q of [y - 8, y - 4, y]) { await pg.evaluate((q) => scrollTo(0, q), q); await pg.waitForTimeout(60); } await pg.waitForTimeout(200); return pg.evaluate(() => { const w = document.getElementById('w2'), m = getComputedStyle(w).clipPath.match(/-?[\d.]+(px|%)/g) || [], v = m[0] === '0px' ? m[1] : m[0]; return Math.max(0, !v ? 0 : v.endsWith('%') ? parseFloat(v) / 100 * w.offsetHeight : parseFloat(v)); }); };
  const Y2 = [200, 400, 650, 850, 1400];
  const rec2 = async (off) => {
    process.env.PRESERVE_PLATFORM = 'shopify'; if (off) process.env.PRESERVE_OFF = off;
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); await page.setContent(two); await page.waitForTimeout(300);
    const L = []; if (!off) for (const y of Y2) L.push(await top2(page, y));
    await scrollLinked(page); delete process.env.PRESERVE_PLATFORM; delete process.env.PRESERVE_OFF;
    const mark = await page.evaluate(() => document.getElementById('w2').getAttribute('data-pv-scroll-clip'));
    const saved = await page.evaluate(() => { document.querySelectorAll('script:not(#hold)').forEach((s) => s.remove()); return document.documentElement.outerHTML; }); await page.close();
    return { L, mark, saved };
  };
  const [miss, two2] = [await rec2('scrollClipCorners'), await rec2()];
  assert.ok(!miss.mark, 'without the rule the cut by corners is not recorded (the miss): ' + miss.mark);
  assert.ok(two2.mark && two2.L[1] > 500 && two2.L[4] === 0, 'the cut by corners is recorded: ' + two2.mark + ' ' + two2.L);
  const c3 = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await c3.setContent('<!doctype html>' + two2.saved.replace('</body>', () => SCROLL_FX_SCRIPT + '</body>')); await c3.waitForTimeout(300);
  for (const [k, y] of Y2.entries()) { const c = await top2(c3, y); assert.ok(Math.abs(c - two2.L[k]) <= 12, `at ${y} the second picture is uncovered as far as live: ${c} against ${two2.L[k]}`); }
  console.log('scroll-linked clip share: ok');
} finally { await browser.close(); }
process.exit(0);
