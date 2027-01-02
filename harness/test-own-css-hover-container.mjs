// A hover rule inside @container holds only for an element whose own container is the size the rule asks for, in the
// hover state as at rest (own-css-engine.js captureHover). A theme hides its "add to cart" button when a product
// card's picture is pointed at in cards under 70 px wide; the rule was taken to hold for every card, so in the copy
// the button vanished on the very card being pointed at, where the live store shows it (Vino Disco, Shopify round 4,
// 2026-12-22). Usage: node test-own-css-hover-container.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

const ENGINE = fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8');
const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<style>
.card{width:310px;position:relative} .tiny{width:60px;position:relative} .form{container-type:inline-size}
.add{display:flex;opacity:0} .card:hover .add,.tiny:hover .add{opacity:1}
@container (max-width: 70px){.gallery:hover .add{display:none}}
</style>
<div class="card" data-pz=1><div class="gallery" data-pz=2><div class="form" data-pz=3><button class="add" data-pz=4>add to cart</button></div></div></div>
<div class="tiny" data-pz=5><div class="gallery" data-pz=6><div class="form" data-pz=7><button class="add" data-pz=8>add</button></div></div></div>`);
  await page.addScriptTag({ content: ENGINE });
  await page.evaluate(() => window.__oc.hoverTargets(400));
  const at = (t, pz) => page.evaluate(([t, pz]) => Object.fromEntries(((window.__oc.captureHover(t)[pz] || {})[''] || []).map(([k, v]) => [k, v])), [t, pz]);
  const wide = await at(2, 4), narrow = await at(6, 8);
  assert.equal(wide.display, 'flex', 'in a card 310 px wide the button stays when the picture is pointed at: ' + JSON.stringify(wide));
  assert.equal(wide.opacity, '1', 'and shows, by the rule outside the container query: ' + JSON.stringify(wide));
  assert.equal(narrow.display, 'none', 'in a card 60 px wide the rule holds: ' + JSON.stringify(narrow));
  // Read once for all the parts (hoverIndex), every part gives what it gives read afresh: rules at rest, ":not(:hover)",
  // a sibling's hover, media rules, !important, a pseudo-element and a variable set by the hover (Minimad Things'
  // 16,700 rules ran the step out of its twenty minutes, 2026-12-28).
  await page.setContent(`<style>
:root{--c:red} .m a{color:var(--c);opacity:.5} .m a:hover{--c:blue;opacity:1} .m:hover a:not(:hover){opacity:.2} .m a:hover ~ i{color:green!important} .m i{color:gray}
.m a::after{content:"x";width:0} .m a:hover::after{width:9px} @media (max-width:500px){.m a:hover{color:pink}} @media (min-width:900px){.m a:hover b{font-weight:300}} .box{container-type:inline-size}
@container (max-width:200px){.m:hover b{display:none}}
</style><div class="m" data-pz=1><a data-pz=2>one<b data-pz=3>b</b></a><a data-pz=4>two</a><i data-pz=5>i</i><div class="box" style="width:100px" data-pz=6><b data-pz=7>c</b></div></div>`);
  await page.evaluate(() => { delete window.__oc; window.__ocHoverChanged = true; });
  await page.addScriptTag({ content: ENGINE });
  const all = (ix) => page.evaluate((ix) => { window.__ocHoverIndex = ix; window.__oc.hoverTargets(400); const o = {}; for (const t of [1, 2, 3, 4, 5, 6, 7]) o[t] = Object.entries(window.__oc.captureHover(t)).sort(); return o; }, ix);
  const afresh = await all(false), once = await all(true);
  assert.deepEqual(once, afresh);
  assert.ok(JSON.stringify(once[2]).includes('green') && JSON.stringify(once[1]).includes('none') && JSON.stringify(once[2]).includes('9px'), 'the hovers are there at all: ' + JSON.stringify(once));
  // What pointing at a part changes in the box around it (has-hover.mjs; the line under Dorina's open menu, 2026-12-29).
  const { hasHoverRead } = await import('./has-hover.mjs');
  await page.setContent(`<style>ul::after{content:"";display:none;height:2px;transition:opacity 1s} ul:has(li:is([aria-expanded=true],:hover,:focus-visible))::after{display:block}
.grid:has(> .card:hover) .note{opacity:.4;color:red!important} @media (max-width:500px){ul:has(li:hover){color:pink}}</style>
<ul data-pz=1><li data-pz=2>a</li><li data-pz=3>b</li></ul><div class="grid" data-pz=4><div class="card" data-pz=5>c</div><p class="note" data-pz=6>n</p></div>`);
  const before = await page.evaluate(() => [document.documentElement.outerHTML, document.styleSheets[0].cssRules.length]);
  const got = await page.evaluate(hasHoverRead);
  assert.deepEqual(got, [{ x: 2, box: 1, sub: 1, ps: '::after', d: [['display', 'block', false]] }, { x: 3, box: 1, sub: 1, ps: '::after', d: [['display', 'block', false]] }, { x: 5, box: 4, sub: 6, ps: '', d: [['opacity', '0.4', false], ['color', 'red', true]] }]);
  assert.deepEqual(await page.evaluate(() => [document.documentElement.outerHTML, document.styleSheets[0].cssRules.length]), before, 'the page is left as it was');
  // ":where(…)" counts for nothing even with a ":has(…)" inside it: the link pointed at keeps its colour while the others fade (Cranks and Coffee, 2026-12-29).
  await page.setContent(`<style>a{color:red} .m .l:where(:hover) .k{color:blue} .m:where(:has(.l:hover)) .k{color:gray}</style><div class="m" data-pz=1><p class="l" data-pz=2><a class="k" data-pz=3>a</a></p><p class="l" data-pz=4><a class="k" data-pz=5>b</a></p></div>`);
  const colours = async (old) => { await page.evaluate((o) => { delete window.__oc; window.__ocWhereLast = o; }, old); await page.addScriptTag({ content: ENGINE }); await page.evaluate(() => window.__oc.hoverTargets(400)); return [(await at(3, 3)).color, (await at(3, 5)).color]; };
  assert.deepEqual([await colours(false), await colours(true)], [['blue', 'gray'], ['gray', 'gray']]);
  // A field being typed in (field-focus.mjs): a frame the site takes off, a line it draws, a label that makes way, the box
  // round it, and a field in a shut menu; the page is left as it was (Little Amps' search box, 2027-01-01).
  const { fieldFocus } = await import('./field-focus.mjs');
  await page.setContent(`<style>input{transition:all 1s;box-shadow:none} #a:focus-visible{outline:none} #b:focus{outline:2px solid red;outline-offset:3px;box-shadow:0 0 0 1px blue} #b:focus ~ label{font-size:9px}
label{font-size:16px} .w:focus-within{background:rgb(1,2,3)} .w:focus-within::after{opacity:1} .w::after{content:"";opacity:0} .shut{display:none}</style>
<div data-pz=1><input id="a" data-pz=2></div><div class="w" data-pz=3><input id="b" data-pz=4><label data-pz=5>Name</label></div><div class="shut" data-pz=6><input id="a" data-pz=7></div><input type="checkbox" data-pz=8>`);
  const left = await page.evaluate(() => document.documentElement.outerHTML), cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const f = await fieldFocus(page, cdp, (await cdp.send('DOM.getDocument', { depth: 0 })).root.nodeId);
  assert.deepEqual(f.map((r) => `${r.x} ${r.how} ${r.sub}${r.ps} ${r.d.map(([k, v]) => `${k}:${v}`).join(';')}`), ['2 self 2 outline-style:none',
    '4 self 4 outline-style:solid;outline-width:2px;outline-color:rgb(255, 0, 0);outline-offset:3px;box-shadow:rgb(0, 0, 255) 0px 0px 0px 1px', '4 after 5 font-size:9px',
    '4 within 3 background-color:rgb(1, 2, 3)', '4 within 3::after opacity:1', '7 self 7 outline-style:none']);
  assert.equal(await page.evaluate(() => document.documentElement.outerHTML), left, 'the page is left as it was');
  console.log('own-css hover container: ok');
} finally { await b.close(); }
