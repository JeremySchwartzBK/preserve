// Our own stylesheet's cascade (own-css-engine.js) on two cases that went wrong in the Nov 16 showcase re-run:
// container queries (The Dial's book box took its narrow layout on desktop) and transform-origin wiped out by a later
// transform (Margaret Rajic's turned captions sat on the pictures); and rounded corners wiped out by a later border side.
// Usage: node test-own-css-cascade.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { REPEAT_SHEETS_OFF } from './own-css.mjs';

const ENGINE = fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8');
const b = await launch();
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
await page.setContent(`<style>
.wide{container-type:inline-size;width:1300px} .narrow{container-type:inline-size;width:600px} .named{container:card/inline-size;width:800px}
.body{display:flex}
@container (max-width: 900px){.body{display:contents}}
@container (width > 1000px) and (min-width: 50em){.body{color:rgb(1,2,3)}}
@container card (max-width: 900px){.body{order:2}}
.cap{transform-origin:0 0} .cap{transform:rotate(-90deg)}
.box{height:var(--h);width:12.5px;transform:scale(1.23456789)}
.grad{--y:#fecb00;--s:#fff4df;background-image:linear-gradient(1deg,var(--y)99%,var(--s)99%);margin:0 var(--m,4px)var(--m,4px)}
.g ul{column-gap:20px} .g ul.w{gap:0} .g2{gap:0} .g2{row-gap:7px}
.esc{line-height:1.6} @media (min-width:1280px){.xl\\:esc-lg{line-height:1.7}} .menu ul a{line-height:1.5} .top-\\[2px\\]{top:2px} p.pos{top:5px}
.sp{--sp\\<deleted\\|variable-d5\\>:32px} .sp{padding-top:var(--sp\\<deleted\\|variable-d5\\>)}
.card{border-top-left-radius:30px;border-bottom-left-radius:30px} .card{border-top:5px solid red;border-bottom:5px solid red;border-left:5px solid red}
</style>
<div class=wide><div class=body data-pz=1>a</div></div>
<div class=narrow><div class=body data-pz=2>b</div></div>
<div class=named><div class=wide><div class=body data-pz=3>c</div></div></div>
<div class=body data-pz=4>d</div>
<div class=cap data-pz=5>e</div>
<div class=box data-pz=6 style="--h:104.19861042664037px">f</div>
<div class=card data-pz=7>g</div>
<div class=grad data-pz=8>h</div>
<div class=g><ul class=w data-pz=11 style="display:flex"><li>k</li></ul></div><div class=g2 data-pz=12 style="display:flex">l</div>
<div class=menu><ul><a class="esc xl:esc-lg" data-pz=9>i</a></ul></div><p class="pos top-[2px]" data-pz=10 style="position:relative">j</p><div class=sp data-pz=13>m</div>`);
await page.addScriptTag({ content: ENGINE });
const cap = await page.evaluate(() => window.__oc.capture());
const get = (pz, prop) => (cap[pz][''] || []).find(([k]) => k === prop)?.[1];
assert.equal(get(1, 'display'), 'flex', 'wide container: the narrow rule must not apply');
assert.ok(/rgb\(1,\s*2,\s*3\)/.test(get(1, 'color') || ''), 'wide container: the wide rule applies');
assert.equal(get(2, 'display'), 'contents', 'narrow container: the narrow rule applies');
assert.equal(get(2, 'color'), undefined);
assert.equal(get(3, 'order'), '2', 'named container: found past the nearer unnamed one');
assert.equal(get(3, 'display'), 'flex', 'unnamed query: nearest container is the wide one');
assert.equal(get(4, 'display'), 'flex', 'no container: size queries do not apply');
assert.ok(/^0(px)? 0(px)?$/.test(get(5, 'transform-origin') || ''), 'transform must not wipe out transform-origin');
// Lengths a script worked out are kept to a thousandth of a pixel, so two builds of one capture are the same file.
assert.equal(get(6, 'height'), '104.199px');
assert.equal(get(6, 'width'), '12.5px', 'short lengths are left as written');
assert.ok(/^scale\(1\.2345\d+\)$/.test(get(6, 'transform') || ''), 'only lengths are touched');
// A border side keeps its rounded corners (Marine Federal's slide-out cards, 2026-12-05).
assert.equal(get(7, 'border-top-left-radius'), '30px', 'border-top must not wipe out border-top-left-radius');
assert.equal(get(7, 'border-bottom-left-radius'), '30px', 'border-bottom must not wipe out border-bottom-left-radius');
assert.ok(/^5px solid/.test(get(7, 'border-top') || ''), 'the side itself still applies');
// A variable's value stays a word of its own when the stylesheet is written without spaces (Webflow's are).
assert.ok(/#fecb00 99%,\s*#fff4df 99%/.test(get(8, 'background-image') || ''), 'a value is not run into what follows it: ' + get(8, 'background-image'));
assert.ok(await page.evaluate((v) => CSS.supports('background-image', v), get(8, 'background-image')), 'and the browser takes the result');
// An escaped sign in a class name (".xl\\:esc-lg", ".top-\\[2px\\]") is part of the name: such a rule weighs one class.
assert.equal(get(9, 'line-height'), '1.5', 'a rule with two more type names outweighs one class with an escaped colon');
assert.equal(get(10, 'top'), '5px', 'escaped brackets are not an attribute test');
// A longhand overruled by a later shorthand of another name ("gap" over "column-gap") is not written out; one written after it is.
assert.equal(get(11, 'column-gap'), undefined, 'the overruled column-gap is gone'); assert.ok(/^0(px)?$/.test(get(11, 'gap') || ''), 'gap stays: ' + get(11, 'gap'));
assert.equal(get(12, 'row-gap'), '7px', 'a longhand after the shorthand stays');
// The same styles written out again further down are read once, the last time; a layered sheet is left alone, as its
// first copy sets the order of the layers (Shopify's repeated section styles, 2027-01-01).
{
  const p = await b.newPage();
  await p.setContent('<style>.a{color:red}</style><style>.a{color:blue}</style><style>.a{color:red}</style><style>@layer x{.b{color:red}}</style><style>@layer y{.b{color:blue}}</style><style>@layer x{.b{color:red}}</style><p class="a">a</p><p class="b">b</p>');
  const look = () => p.evaluate(() => ['.a', '.b'].map((s) => getComputedStyle(document.querySelector(s)).color).join(' '));
  const was = await look(); assert.equal(await p.evaluate(REPEAT_SHEETS_OFF), 1); assert.equal(await look(), was);
  assert.deepEqual(await p.evaluate(() => [...document.styleSheets].map((s) => s.cssRules.length)), [0, 1, 1, 1, 1, 1]);
}
await b.close();
// A variable whose name holds escaped signs (Webflow's "\\<deleted\\|variable-…\\>") is read like any other.
assert.equal(get(13, 'padding-top'), '32px', 'a variable with escaped signs in its name gives its value: ' + get(13, 'padding-top'));
console.log('own-css cascade: ok');
