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
  console.log('scroll-linked clip share: ok');
} finally { await browser.close(); }
process.exit(0);
