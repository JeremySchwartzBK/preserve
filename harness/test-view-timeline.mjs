// Animations the browser ties to the scroll (a view or scroll timeline handed to element.animate, as Squarespace's
// "on scroll" block animations do) play in the copy exactly as on the live page: capture reads each one as the browser
// holds it (capture.mjs markViewTimelines) and our stand-in makes it again (build.mjs VIEW_FX_SCRIPT), with the
// browser's own timelines where it has them and by hand elsewhere. Air Skydiving Club's turning badge and sliding
// words stood still in the copy (Jeremy, 2026-12-03).
// Usage: node test-view-timeline.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markViewTimelines, VIEW_INIT } from './capture.mjs';
import { VIEW_FX_SCRIPT } from './build.mjs';

// The live page: its script registers the animated properties and makes the animations, the way Squarespace's does.
// A badge that sticks while its tall section scrolls by and turns twice; words that slide sideways as they pass; a box
// that grows, eased, with nothing said about where its lines sit; a box that fades in with its lines left to the browser outright; a bar tied to the whole page's scroll; and one a
// stylesheet declares, which is the stylesheet's business.
const body = `<style>html{scroll-padding-top:60px}body{margin:0;font:16px sans-serif}header{height:60px}
section{position:relative;padding:40px}#tall{height:2600px;display:grid;grid-template-rows:repeat(12,1fr)}
#badge{position:sticky;top:120px;grid-row:2/4;width:160px;height:160px;background:#c33;align-self:start}
#words{margin:300px 0 0 200px;width:300px;height:80px;background:#36c}#grow{margin-top:500px;width:200px;height:240px;background:#3a6}
#bar{position:fixed;top:0;left:0;height:6px;width:100%;background:#000;transform-origin:0 0}
#css{margin-top:200px;width:120px;height:120px;background:#999;animation:spin linear both;animation-timeline:view()}
@keyframes spin{to{transform:rotate(90deg)}}
.m{opacity:calc(var(--m-opacity)*var(--m-0-opacity));transform:translate(var(--m-0-x),0) rotate(calc(var(--m-rot) + var(--m-0-rot))) scale(var(--m-0-s))}
#late{margin-top:300px;width:100px;height:100px;background:#a3a}#after{height:1800px}</style>
<header>Header</header>
<section id="tall"><div id="badge" class="m" style="--m-rot:180deg;--m-opacity:1"></div></section>
<section><div id="words" class="m" style="--m-rot:0deg;--m-opacity:1"></div><div id="grow"></div><div id="css"></div><div id="late"></div></section>
<div id="bar"></div><section id="after"></section>`;
const live = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">${body}<script>
for (const [n, s, i] of [['--m-0-rot', '<angle>', '0deg'], ['--m-0-x', '<length-percentage>', '0px'], ['--m-0-s', '<number>', '1'], ['--m-0-opacity', '<number>', '1']]) CSS.registerProperty({ name: n, syntax: s, inherits: false, initialValue: i });
const $ = (id) => document.getElementById(id);
$('badge').animate([{ '--m-0-rot': '0deg' }, { '--m-0-rot': '360deg' }], { timeline: new ViewTimeline({ subject: $('badge'), inset: '0px' }), rangeStart: 'cover 0%', rangeEnd: 'cover 94%', iterations: 2, fill: 'both', easing: 'linear' });
$('badge').animate([{ '--m-0-s': '1' }, { '--m-0-s': '0.6' }], { timeline: new ViewTimeline({ subject: $('badge'), inset: '0px' }), rangeStart: 'cover 0%', rangeEnd: 'cover 90%', fill: 'both' });
$('words').animate([{ '--m-0-x': '-30%', '--m-0-opacity': '0.2' }, { '--m-0-x': '30%', '--m-0-opacity': '1' }], { timeline: new ViewTimeline({ subject: $('words'), inset: '0px' }), rangeStart: 'entry-crossing 0%', rangeEnd: 'exit-crossing 0%', fill: 'both' });
$('grow').animate([{ transform: 'scale(0.5)' }, { transform: 'scale(1)', offset: 0.7 }, { transform: 'scale(1.2)' }], { timeline: new ViewTimeline({ subject: $('grow') }), rangeStart: 'entry 20%', rangeEnd: 'contain 100%', fill: 'both', easing: 'ease-in-out' });
$('late').animate([{ opacity: 0.1 }, { opacity: 1 }], { timeline: new ViewTimeline({ subject: $('late'), inset: 'auto' }), rangeStart: 'cover 0%', rangeEnd: 'cover 60%', fill: 'both' });
$('bar').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { timeline: new ScrollTimeline({ source: document.documentElement }), fill: 'both' });
</script>`;

const look = (p, y) => p.evaluate(async (y) => { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
  return ['badge', 'words', 'grow', 'bar', 'css', 'late'].map((id) => { const cs = getComputedStyle(document.getElementById(id)), m = new DOMMatrix(cs.transform === 'none' ? '' : cs.transform); return [m.a, m.b, m.c, m.d, m.e, m.f, +cs.opacity]; }); }, y);
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});

// Capture: what the page's browser holds, marked on the elements. At the capture width only.
const cap = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await cap.addInitScript(VIEW_INIT); await cap.goto('about:blank');
await cap.setContent(live); await cap.waitForTimeout(200);
const n = await cap.evaluate(markViewTimelines);
assert.equal(n, 6, 'six animations made by the script are read (the stylesheet\'s one is left to the stylesheet)');
const marks = await cap.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-pv-view]')].map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-view'))])));
assert.deepEqual(Object.keys(marks).sort(), ['badge', 'bar', 'grow', 'late', 'words']);
assert.equal(marks.badge.length, 2); assert.equal(marks.badge[0].t.it, 2); assert.deepEqual(marks.badge[0].re, ['cover', 94, '%']);
assert.equal(marks.badge[0].ins, undefined, 'lines at the window\'s edges: nothing to note');
assert.equal(marks.grow[0].ins, 'none', 'nothing said about the lines: noted as such, in any browser (what the page asked for is noted as it asks)');
assert.equal(marks.late[0].ins, 'auto', 'lines left to the browser outright: noted as that, which some browsers treat differently');
assert.deepEqual(marks.badge[0].reg['--m-0-rot'], ['<angle>', 0, '0deg'], 'an animated property\'s type, inheritance and starting value');
assert.deepEqual(marks.words[0].reg['--m-0-x'], ['<length-percentage>', 0, '0px']);
assert.equal(marks.bar[0].tl, 'scroll');
{ const use = await cap.evaluate(() => JSON.parse(document.getElementById('badge').getAttribute('data-pv-view-use')));
  assert.equal(use.transform.replace(/\s+/g, ''), 'translate(0px,0)rotate(calc(180deg+var(--m-0-rot)))scale(var(--m-0-s))', 'the rule that turns the animated properties into a look is kept with the element, every other variable filled in');
  assert.equal(use.opacity, undefined, 'a rule that reads no animated property is left to the copy\'s styles');
  const w = await cap.evaluate(() => JSON.parse(document.getElementById('words').getAttribute('data-pv-view-use')));
  assert.equal(w.opacity.replace(/\s+/g, ''), 'calc(1*var(--m-0-opacity))'); }
// The copy: the page as saved (no page script), plus ours. Its styles are rewritten as plain values (own-css.mjs), so
// the page's rule that read the animated properties is gone: frozen where it stood.
const saved = await cap.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove());
  const st = document.querySelector('style'); st.textContent = st.textContent.replace(/\.m\{[^}]*\}/, '.m{transform:rotate(180deg)}');
  return '<!doctype html>' + document.documentElement.outerHTML; });
await cap.close();
const copy = saved.replace('</body>', VIEW_FX_SCRIPT + '</body>');
assert.ok(copy.includes('preserve-view-fx'));

for (const vp of [{ width: 1440, height: 900 }, { width: 1024, height: 700 }, { width: 390, height: 844 }]) {
  for (const byHand of [false, true]) {
    // By hand (a browser with no timelines of its own), lines left to the browser are counted from the scroll padding,
    // as the standard says: held to a live page that asks for exactly that.
    const a = await browser.newPage({ viewport: vp }); await a.setContent(byHand ? live.replace("subject: $('grow') }", "subject: $('grow'), inset: '60px 0px' }").replace("inset: 'auto' }", "inset: '60px 0px' }") : live);
    const b = await browser.newPage({ viewport: vp });
    if (byHand) { await b.addInitScript(() => { window.__pvNoViewTimeline = true; }); await b.goto('about:blank'); }
    await b.setContent(copy); await b.waitForTimeout(150);
    assert.equal(await b.evaluate(() => !!window.__pvNoViewTimeline), byHand);
    const H = await a.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    assert.equal(await b.evaluate(() => document.documentElement.scrollHeight - innerHeight), H, 'same page height');
    let moved = new Set(); const first = await look(a, 0);
    for (let y = 0; y <= H; y += 173) {
      const A = await look(a, y), B = await look(b, y);
      A.forEach((v, i) => { if (v.some((x, j) => Math.abs(x - first[i][j]) > 0.01)) moved.add(i);
        v.forEach((x, j) => assert.ok(Math.abs(x - B[i][j]) <= (j === 4 || j === 5 ? 1 : 0.012), `${vp.width} wide${byHand ? ', by hand' : ''}, scrolled ${y}: piece ${i} matches live (${v.map((q) => q.toFixed(3))} vs ${B[i].map((q) => q.toFixed(3))})`)); });
    }
    assert.equal(moved.size, 6, 'every piece moved on the way down, so the comparison meant something');
    await b.close(); await a.close();
  }
}
// Less motion asked for: nothing follows the scroll, and each piece rests where its own settings put it.
{ const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage(); await p.setContent(copy); await p.waitForTimeout(100);
  const r0 = (await look(p, 0))[0], r1 = (await look(p, 1500))[0];
  assert.deepEqual(r0, r1, 'still for visitors who ask for less motion');
  assert.ok(Math.abs(r0[0] + 1) < 0.01 && Math.abs(r0[6] - 1) < 0.01, 'the badge rests half a turn round, as its own settings say (the properties are registered)'); }
await browser.close();
console.log('view-timeline: ok');
