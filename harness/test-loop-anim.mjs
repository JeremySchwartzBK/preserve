// Block animations that loop on the clock (Squarespace's "Loop" trigger: Kosa's stickers spin, pulse and swing all the
// time) play in the copy as on the live page: capture reads each running one the browser holds and checks that it
// starts again when it ends (capture.mjs markViewTimelines), and our stand-in plays the same keyframes for ever
// (build.mjs VIEW_FX_SCRIPT). One that plays once and stops is left alone. Usage: node test-loop-anim.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markViewTimelines, VIEW_INIT } from './capture.mjs';
import { VIEW_FX_SCRIPT } from './build.mjs';

// The live page, made the way Squarespace's script makes it: animated properties registered, each loop played once and
// started again from its finish; one with a repeat count of for ever; one entrance that plays once, still running.
const body = `<style>body{margin:0}div{width:120px;height:120px;margin:40px;background:#c33}
.m{transform:translate(var(--m-0-x),0) rotate(calc(15deg + var(--m-0-rot))) scale(var(--m-0-s))}</style>
<div id="spin" class="m"></div><div id="pulse" class="m"></div><div id="ever"></div><div id="once"></div><div id="still"></div><div id="nap" class="m" style="margin-top:3000px"></div><div id="held"></div>`;
const live = `<!doctype html>${body}<script>
for (const [n, s, i] of [['--m-0-rot', '<angle>', '0deg'], ['--m-0-x', '<length-percentage>', '0px'], ['--m-0-s', '<number>', '1']]) CSS.registerProperty({ name: n, syntax: s, inherits: false, initialValue: i });
const $ = (id) => document.getElementById(id);
function loop(el, k, o) { const a = el.animate(k, o); a.onfinish = () => loop(el, k, o); }
loop($('spin'), [{ '--m-0-rot': '0deg' }, { '--m-0-rot': '360deg' }], { duration: 4000, easing: 'linear' });
loop($('pulse'), [{ '--m-0-s': '1' }, { '--m-0-s': '1.3', offset: 0.5 }, { '--m-0-s': '1' }], { duration: 1500, easing: 'cubic-bezier(0.78, 0, 0.22, 1)' });
$('ever').animate([{ opacity: 1 }, { opacity: 0.2 }], { duration: 2000, iterations: Infinity, direction: 'alternate' });
$('once').animate([{ transform: 'translateX(-200px)' }, { transform: 'none' }], { duration: 2500, fill: 'forwards' });
// Out of the window: the page pauses a loop there and plays it again once it is back in view (Kosa's teal star), and
// an entrance waits paused.
loop($('nap'), [{ '--m-0-rot': '0deg' }, { '--m-0-rot': '360deg' }], { duration: 15000, easing: 'linear' });
new IntersectionObserver((es) => { for (const e of es) for (const a of e.target.getAnimations()) e.isIntersecting ? a.play() : a.pause(); }).observe($('nap'));
{ const h = $('held').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 3000 }); h.pause(); h.currentTime = 500; }
</script>`;

const browser = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const cap = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await cap.addInitScript(VIEW_INIT); await cap.goto('about:blank');
await cap.setContent(live); await cap.waitForTimeout(700);
const n = await cap.evaluate(markViewTimelines);
assert.equal(n, 4, 'the four loops are read, the paused one too; the entrances that play once are not');
const marks = await cap.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-pv-view]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-view'))])));
assert.deepEqual(Object.keys(marks).sort(), ['ever', 'nap', 'pulse', 'spin']);
assert.equal(marks.nap[0].d, 15000);
assert.deepEqual(await cap.evaluate(() => { const a = document.getElementById('held').getAnimations()[0]; return [a.playState, Math.round(a.currentTime)]; }), ['paused', 500], 'a paused entrance is put back as it was');
assert.equal(await cap.evaluate(() => scrollY), 0, 'the page is scrolled back where it was');
assert.equal(marks.spin[0].tl, 'time'); assert.equal(marks.spin[0].d, 4000); assert.equal(marks.spin[0].t.ease, 'linear');
assert.equal(marks.pulse[0].d, 1500); assert.equal(marks.pulse[0].t.ease, 'cubic-bezier(0.78, 0, 0.22, 1)'); assert.equal(marks.pulse[0].k.length, 3);
assert.equal(marks.ever[0].t.dir, 'alternate');
assert.deepEqual(marks.spin[0].reg['--m-0-rot'], ['<angle>', 0, '0deg'], 'an animated property\'s type, inheritance and starting value');
{ const use = await cap.evaluate(() => JSON.parse(document.getElementById('spin').getAttribute('data-pv-view-use')));
  assert.equal(use.transform.replace(/\s+/g, ''), 'translate(0px,0)rotate(calc(15deg+var(--m-0-rot)))scale(1)', 'the rule that turns its animated property into a look is kept with the element, every other variable filled in'); }

// The copy: no page script, the page's rule frozen as plain values (own-css.mjs), plus ours.
const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove());
  const st = document.querySelector('style'); st.textContent = st.textContent.replace(/\.m\{[^}]*\}/, '.m{transform:rotate(77deg)}');
  return '<!doctype html>' + document.documentElement.outerHTML; });
const copy = saved.replace('</body>', VIEW_FX_SCRIPT + '</body>');

// Same moment of each loop, live and copy: the same look.
const at = (p, id, t) => p.evaluate(([id, t]) => { const el = document.getElementById(id); const a = el.getAnimations().find((x) => x.constructor.name === 'Animation'); if (!a) return null; a.pause(); a.currentTime = t; return getComputedStyle(el)[id === 'ever' ? 'opacity' : 'transform']; }, [id, t]);
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } }); await page.setContent(copy); await page.waitForTimeout(200);
const ref = await browser.newPage({ viewport: { width: 1200, height: 900 } }); await ref.setContent(live); await ref.waitForTimeout(200);
for (const [id, ts] of [['spin', [0, 1000, 2500, 3900]], ['pulse', [0, 300, 750, 1200]], ['ever', [500, 1500]]]) for (const t of ts) {
  const a = await at(ref, id, t), b = await at(page, id, t);
  assert.ok(b != null, `${id} plays in the copy`);
  assert.equal(b, a, `${id} at ${t} ms looks as live`);
}
// It keeps going: a moment later than its length, still running, from the start again.
{ const p = await browser.newPage({ viewport: { width: 1200, height: 900 } }); await p.setContent(copy); await p.waitForTimeout(1800);
  const st = await p.evaluate(() => { const a = document.getElementById('pulse').getAnimations()[0]; return [a.playState, a.effect.getComputedTiming().currentIteration]; });
  assert.deepEqual(st, ['running', 1], 'the pulse has started its second round'); }
// While our tools read the copy, and for visitors who ask for less motion: at rest.
{ const p = await browser.newPage(); await p.addInitScript(() => { window.__pvStill = true; }); await p.goto('about:blank'); await p.setContent(copy); await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0, 'nothing runs under __pvStill'); }
{ const p = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage(); await p.setContent(copy); await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0, 'nothing runs for reduced motion'); }
await browser.close();
console.log('loop animations: all passed');
