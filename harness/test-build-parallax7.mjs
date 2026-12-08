// Squarespace's older parallax sections keep covering their sections at any width and window height: the picture's layer
// is laid over its section, the picture taller by half the difference between the window's height and the layer's
// (build.mjs PARALLAX7_SCRIPT; One Mag's top picture left a black band on a narrower phone, 2026-11-28).
// Usage: node test-build-parallax7.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { PARALLAX7_SCRIPT } from './build.mjs';

// As captured on a 390-wide phone: the layer fixed at that width and the section's height then.
const page = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}header{height:54px}section{min-height:calc(100vh - 46px);position:relative}section p{font-size:40px;margin:0;padding:20px}
.host{position:absolute;top:0;left:0;width:100%;z-index:-1}.item{position:absolute;overflow:hidden;background:#000}.item figure{position:absolute;top:0;left:0;width:100%;margin:0}</style>
<header>Header</header>
<section data-parallax-original-element data-parallax-id="a"><p>Top</p></section>
<section data-parallax-original-element data-parallax-id="b"><p>${'Words that wrap differently at other widths. '.repeat(30)}</p></section>
<div class="host"><div class="item" data-parallax-item data-parallax-id="a" style="top: 54px; left: 0px; width: 390px; height: 798px;"><figure data-parallax-image-wrapper style="bottom: -23px;"></figure></div>
<div class="item" data-parallax-item data-parallax-id="b" style="top: 852px; left: 0px; width: 390px; height: 2000px;"><figure data-parallax-image-wrapper style="bottom: 578px;"></figure></div></div>
${PARALLAX7_SCRIPT}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
for (const vp of [{ width: 360, height: 780 }, { width: 430, height: 932 }, { width: 1024, height: 768 }]) {
  const p = await browser.newPage({ viewport: vp });
  await p.setContent(page);
  const set = async () => p.evaluate(() => [...document.querySelectorAll('[data-parallax-item]')].map((it) => {
    const s = document.querySelector(`[data-parallax-original-element][data-parallax-id="${it.getAttribute('data-parallax-id')}"]`).getBoundingClientRect();
    const r = it.getBoundingClientRect(), f = it.querySelector('figure').getBoundingClientRect();
    return { s: [s.top, s.left, s.width, s.height].map(Math.round), r: [r.top, r.left, r.width, r.height].map(Math.round), f: Math.round(f.height) };
  }));
  const check = async (vh) => {
    for (const [k, o] of (await set()).entries()) {
      assert.deepEqual(o.r, o.s, `${vp.width}: layer ${k} lies over its section`);
      assert.ok(Math.abs(o.f - (o.s[3] + (vh - o.s[3]) / 2)) <= 1, `${vp.width}: picture ${k} is taller by half the window's extra height (${o.f})`);
    }
  };
  await check(vp.height);
  await p.setViewportSize({ width: vp.width - 40, height: vp.height + 60 }); await p.waitForTimeout(200);
  await check(vp.height + 60);
  await p.close();
}
// The body starts below a fixed phone header and nothing above the layers is placed, so they are laid out from the top
// of the page, not the body (uCANRise, gap row 133: measured from the body they sat 59 px high, a white band under the top picture).
{
  const p = await browser.newPage({ viewport: { width: 390, height: 664 } });
  await p.setContent(`<!doctype html><style>body{margin:59px 0 0}header{position:fixed;top:0;left:0;right:0;height:59px}section{height:605px}.item{position:absolute;overflow:hidden}.item figure{position:absolute;top:0;left:0;width:100%;margin:0}</style>
<header>Header</header><div class="host"></div><section data-parallax-original-element data-parallax-id="a"></section><section style="height:800px"></section>
<div class="host"><div class="item" data-parallax-item data-parallax-id="a" style="top: 0px; left: 0px; width: 390px; height: 605px;"><figure data-parallax-image-wrapper></figure></div></div>${PARALLAX7_SCRIPT}`);
  for (const y of [0, 200]) {
    await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(100);
    const [s, r] = await p.evaluate(() => [document.querySelector('section'), document.querySelector('.item')].map((e) => Math.round(e.getBoundingClientRect().top)));
    assert.equal(r, s, `layer lies over its section below the header (scrolled ${y})`);
  }
  await p.close();
}
await browser.close();
console.log('build-parallax7: ok');
