// A shorthand that changes at another width must not wipe out a longhand that stays the same: Sisu Bar's sign-up note
// has margin:1rem 0 then margin-bottom:0 (last paragraph); under 364 wide the margin becomes 14px 0, and our stylesheet
// wrote only that changed shorthand into the width rule, so the paragraph gained a 14px bottom margin and the block
// came out 14px taller than live (58-site run, 2026-12-07).
// And the other way round: a longhand set only from some width up, under a shorthand set at every width (Element
// Matcha's menu: gap:10px 20px, and column-gap:40px from 1150 px up), must fall back to the shorthand's value below
// that width, not to nothing: its menu links ran together under 1150 px (first Shopify round, 2026-12-09).
// And a shorthand written with var() and followed by one of its own longhands (Girlfriend Collective's hero:
// animation:var(--d) var(--e) zoomOut; animation-fill-mode:forwards) keeps its other values: the browser lists
// them empty, so the animation was gone and the hero stayed at its zoomed-in start.
// And a property whose name only begins like another's is no longhand of it (Penny Skateboards' icons:
// stroke-width:var(--w); stroke:currentColor lost the width, and the icons came out a fifth as heavy).
// And a hint that names a stylesheet file under a made-up kind (rel=preload as="stylesheet", Ciele Athletics) goes
// with the stylesheets, and its file with it.
// And a block shorthand (padding-block) that changes at another width keeps the sides a later rule sets at every
// width (datagoat.io's hero, 41 px taller than live at 1024, 2026-12-25).
// And keyframes named only by a part's own style attribute (a drawing's paths, with the @keyframes in a <style> inside
// the <svg>) stay in the copy, so the part goes on moving (first copies, 2026-12-26).
// Usage: node test-own-css-shorthand.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';
import { launch } from './lib.mjs';

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocs-'));
fs.mkdirSync(path.join(stage, 'a'));
const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link href="a/t.css" as="stylesheet" type="text/css" rel="preload"><style>body{margin:0;font:16px sans-serif;background:#fff}
.note p{margin:1rem 0;background:#c33}.note p:last-child{margin-bottom:0}
@media (max-width:363px){.note p{margin:14px 0}}
.box{border:3px solid #333;border-bottom:0}
@media (max-width:363px){.box{border:5px solid #333}}
.menu{display:flex;gap:10px 20px}.menu a{display:block;width:40px;height:20px;background:#36c}
@media (min-width:380px){.menu{column-gap:40px}}
.ico path{fill-opacity:.5;stroke-width:var(--w);stroke:currentColor;fill:none}:root{--w:5px}
:root{--d:.01s;--e:linear;--pad:12px;--t:.4s}
.lead{padding-block:40px 60px;background:#cc9}
@media (max-width:363px){.lead{padding-block:20px 30px}}
.lead{padding-top:13px;padding-bottom:17px}
.hero{transition:opacity var(--t) linear;transition-delay:0s}
.hero{width:100px;height:60px;background:#693;transform:scale(1.2);animation:var(--d) var(--e) zoomOut;animation-fill-mode:forwards;padding:var(--pad);padding-top:0}
@keyframes zoomOut{0%{transform:scale(1.2)}to{transform:scale(1)}}</style></head><body>
<div class="lead">lead</div><div class="note"><p>one</p><p>two</p></div><div class="box">x</div><p>after</p>
<nav class="menu"><a href="#a">a</a><a href="#b">b</a></nav><div class="hero">h</div><svg class="ico" width="30" height="30" viewBox="0 0 64 64"><path d="M7 15h51M7 32h43"></path></svg>
<svg class="spin" width="30" height="30" viewBox="0 0 64 64"><style>@keyframes spk{0%{opacity:.2}to{opacity:1}}</style><path d="M7 15h51" style="animation: spk 9s linear infinite alternate"></path></svg>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
fs.writeFileSync(path.join(stage, 'a', 't.css'), '.unused{color:red}');
const orig = path.join(stage, 'orig.html'); fs.writeFileSync(orig, page);
const look = (p) => p.evaluate(() => { const s = (e) => getComputedStyle(e); const ps = document.querySelectorAll('.note p'); return { sw: s(document.querySelector('.ico path')).strokeWidth, fo: s(document.querySelector('.ico path')).fillOpacity, mt: s(ps[1]).marginTop, mb: s(ps[1]).marginBottom, mb0: s(ps[0]).marginBottom, bb: s(document.querySelector('.box')).borderBottomWidth, gap: s(document.querySelector('.menu')).columnGap, hero: s(document.querySelector('.hero')).transform, tr: s(document.querySelector('.hero')).transitionDuration, pad: s(document.querySelector('.hero')).paddingLeft + ' ' + s(document.querySelector('.hero')).paddingTop }; });
const lead = (p) => p.evaluate(() => { const c = getComputedStyle(document.querySelector('.lead')); return [c.paddingTop, c.paddingBottom]; });
const b = await launch();
const want = {};
for (const w of [340, 390]) { const p = await b.newPage({ viewport: { width: w, height: 600 } }); await p.goto('file://' + orig); await p.waitForTimeout(300); want[w] = await look(p); await p.close(); }
assert.equal(want[340].gap, '20px'); assert.equal(want[390].sw, '5px'); assert.equal(want[390].fo, '0.5'); assert.equal(want[390].gap, '40px'); assert.equal(want[390].hero, 'matrix(1, 0, 0, 1, 0, 0)'); assert.equal(want[390].pad, '12px 0px'); assert.equal(want[390].tr, '0.4s');
const r = await ownCss(stage);
for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
for (const w of [340, 390]) {
  const p = await b.newPage({ viewport: { width: w, height: 600 } });
  await p.goto('file://' + path.join(stage, 'mobile.html')); await p.waitForTimeout(300);
  assert.deepEqual(await look(p), want[w], `at ${w} wide`);
  assert.deepEqual(await lead(p), ['13px', '17px'], `at ${w} wide the sides written after a block shorthand still stand`);
  assert.equal(await p.evaluate(() => document.querySelector('.spin path').getAnimations().length), 1, 'an animation a part names in its own style attribute keeps its keyframes');
  await p.close();
}
assert.ok(!/<link\b/.test(fs.readFileSync(path.join(stage, 'mobile.html'), 'utf8')), 'no hint to a stylesheet is left');
assert.ok(!fs.existsSync(path.join(stage, 'a', 't.css')), 'its file is gone');
await b.close();
console.log('own-css shorthand: ok');
process.exit(0);
