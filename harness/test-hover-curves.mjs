// Block hover animations move on the live page's own curves (read from the live page's running animations with other
// settings swapped in, Dec 4): a spring's turn, size and shift follow the same damped spring, its fade the curve the
// bounce bends, the named curves their fixed numbers, and a delay holds back the hover but not the way out.
// Usage: node test-hover-curves.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markBlockHovers } from './capture.mjs';

// Read on Air Skydiving Club with bounce 0.5 over 0.5 s, and with bounce 0.3 over 0.35 s.
const LIVE = {
  '0.5 0.5': '0 0%, 0.06821 2.7025%, 0.23333 5.405%, 0.84149 13.514%, 0.98752 16.216666666666665%, 1.08738 18.91933333333333%, 1.14338 21.622%, 1.16272 24.324666666666666%, 1.15491 27.02733333333333%, 1.12984 29.73%, 1.03017 37.838%, 1.00524 40.541%, 0.97761 45.946%, 0.97432 51.351%, 1.00346 70.27%, 0.9993 100%',
  '0.3 0.35': '0 0%, 0.04486 2.7025%, 0.15305 5.405%, 0.58075 13.514%, 0.80878 18.919%, 0.95181 24.324%, 0.99473 27.026666666666667%, 1.02245 29.729333333333336%, 1.03821 32.432%, 1.04563 37.838%, 1.01154 54.054%, 1.00133 62.162%, 0.99997 100%',
};
const block = (a) => `<div class="fe-block"><script type="application/json" data-block-animations>${JSON.stringify({ animations: [{ trigger: 'hover', transforms: [{ scale: { x: 110, y: 110 } }], ...a }] })}</script></div>`;
const cases = [
  { ease: 'spring', bounce: 0.5, duration: { value: 0.5, unit: 's' } },
  { ease: 'spring', bounce: 0.3, duration: { value: 0.35, unit: 's' } },
  { ease: 'ease', duration: { value: 0.5, unit: 's' }, delay: { value: 0.2, unit: 's' } },
  { ease: 'ease-out', duration: { value: 0.5, unit: 's' } },
  { ease: 'custom', customEase: '0.5, 0.1, 0.2, 0.9', duration: { value: 0.5, unit: 's' } },
];
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage();
await page.setContent(cases.map(block).join(''));
assert.equal(await page.evaluate(markBlockHovers), cases.length);
const got = await page.evaluate(() => [...document.querySelectorAll('.fe-block')].map((e) => ({ hd: e.style.getPropertyValue('--pv-hd'), hod: e.style.getPropertyValue('--pv-hod'), hdl: e.style.getPropertyValue('--pv-hdl') })));
// The spring at the live page's own points, through the browser's own reading of our curve.
for (const [k, i] of [['0.5 0.5', 0], ['0.3 0.35', 1]]) {
  const ours = got[i].hd.replace(/^[\d.]+s /, '');
  const pts = LIVE[k].split(', ').map((x) => x.split(' ')).map(([v, p]) => [+v, parseFloat(p)]);
  const at = await page.evaluate(({ ours, ps }) => { const d = document.createElement('div'); document.body.appendChild(d); const a = d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1000, easing: ours, fill: 'both' }); a.pause(); return ps.map((p) => { a.currentTime = p * 10; return a.effect.getComputedTiming().progress; }); }, { ours, ps: pts.map((p) => p[1]) });
  const err = Math.max(...pts.map(([v], j) => Math.abs(at[j] - v)));
  assert.ok(err < 0.01, `spring bounce ${k.split(' ')[0]}: within 1% of live at every point (worst ${err.toFixed(4)})`);
}
assert.equal(got[0].hod, '0.5s cubic-bezier(0.1354,0.9646,0.2619,1.1)', 'a spring fades on the live curve for its bounce');
assert.equal(got[2].hd, '0.5s cubic-bezier(.4,.2,.2,1)', 'ease');
assert.equal(got[2].hdl, '0.2s', 'the delay is kept');
assert.equal(got[3].hd, '0.5s cubic-bezier(.22,.6,.36,1)', 'ease out');
assert.equal(got[4].hd, '0.5s cubic-bezier(0.5,0.1,0.2,0.9)', "the owner's own curve");
await b.close();
console.log('hover curves: ok');
process.exit(0);
