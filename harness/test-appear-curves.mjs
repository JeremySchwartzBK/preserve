// Block animations that play as the block comes into view move on the live page's own curves, the same ones a hover
// uses: read on Air Skydiving Club's opening picture (bounce 0.2 over 1 s, Dec 4). The copy plays them with those
// curves, and a scroll-following one follows the owner's curve along the way (linear here) rather than our old ease-out.
// Usage: node test-appear-curves.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markBlockAppears } from './capture.mjs';
import { APPEAR_SCRIPT } from './build.mjs';

const LIVE = '0 0%, 0.0283 2.7025%, 0.09864 5.405%, 0.5093 16.216%, 0.68767 21.6215%, 0.82087 27.027%, 0.87085 29.73%, 0.94234 35.135%, 0.96628 37.838%, 0.99663 43.243%, 1.0137 51.351%, 0.99999 100%';
const block = (a, h = 200) => `<div class="fe-block" style="height:${h}px;margin:0 0 40px"><script type="application/json" data-block-animations>${JSON.stringify({ animations: [{ trigger: 'appear', transforms: [{ offset: { x: { value: 0, unit: 'px' }, y: { value: 100, unit: 'px' } }, opacity: { value: 0 } }], ...a }] })}</script></div>`;
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1000, height: 800 } });
await page.setContent(`<body style="margin:0">${block({ ease: 'spring', bounce: 0.2, duration: { value: 1, unit: 's' } })}<div style="height:1500px"></div>${block({ ease: 'linear', action: 'scrolls', duration: { value: 1, unit: 's' }, rangeStart: { mode: 'entry', value: { value: 0, unit: '%' } }, rangeEnd: { mode: 'entry', value: { value: 100, unit: '%' } } })}<div style="height:2000px"></div></body>`);
assert.equal(await page.evaluate(markBlockAppears), 2);
const c = await page.evaluate(() => [...document.querySelectorAll('[data-pv-appear]')].map((e) => JSON.parse(e.getAttribute('data-pv-appear'))));
assert.equal(c[0].fc, 'cubic-bezier(0.2,0.9,0.375,1.04)', 'the fade curve read live for bounce 0.2');
const pts = LIVE.split(', ').map((x) => x.split(' ')).map(([v, p]) => [+v, parseFloat(p)]);
const at = await page.evaluate(({ e, ps }) => { const d = document.createElement('i'); const a = d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000, easing: e, fill: 'both' }); a.pause(); return ps.map((p) => { a.currentTime = p * 10; return a.effect.getComputedTiming().progress; }); }, { e: c[0].tc, ps: pts.map((p) => p[1]) });
const err = Math.max(...pts.map(([v], j) => Math.abs(at[j] - v)));
assert.ok(err < 0.01, `the spring is within 1% of live at every point (worst ${err.toFixed(4)})`);
// Played in the copy: the first-screen block takes the spring; the scroll-following one moves evenly with the scroll.
const html = await page.content();
const copy = await b.newPage({ viewport: { width: 1000, height: 800 } });
await copy.setContent(html.replace('</body>', `${APPEAR_SCRIPT}</body>`));
await copy.waitForTimeout(100);
const tr = await copy.evaluate(() => document.querySelector('[data-pv-appear]').style.transition);
assert.match(tr, /translate 1s linear\(/, `the first block plays its spring: ${tr.slice(0, 80)}`);
const second = async (y) => { await copy.evaluate((y) => scrollTo(0, y), y); await copy.waitForTimeout(80); return copy.evaluate(() => parseFloat(document.querySelectorAll('[data-pv-appear]')[1].style.translate.split(' ')[1])); };
const top = await copy.evaluate(() => document.querySelectorAll('[data-pv-appear]')[1].getBoundingClientRect().top + scrollY);
// Halfway through its range (entering by half its height), a linear curve has it halfway: 50 of its 100 px left to go.
const mid = await second(top - 800 + 100);
assert.ok(Math.abs(mid - 50) < 4, `halfway along, halfway moved (linear): ${mid}`);
await b.close();
console.log('appear curves: ok');
process.exit(0);
