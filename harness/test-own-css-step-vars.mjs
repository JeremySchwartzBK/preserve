// While our stylesheet step reads how each step of a slideshow looks, a height the copy keeps measured in a style
// variable can be worked out again for a reason of its own. Aruwant's page starts under its header (margin -104px);
// one step of its slideshow was written with -83.7px, the step its phone page opens on, and everything sat 20 px too
// low (Shopify working set, 2026-12-26). While steps are read the variables keep their values at rest.
// The same with the look a page takes once scrolled: read here at the top of the page, where the copy measures its
// header again; scrolled down it does not, and Aruwant's page jumped 43 px as its top bar shrank.
// Made-up page: a header that shrinks when the slideshow has left its first look, and again once scrolled.
// Usage: node test-own-css-step-vars.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { ownCss } = await import('./own-css.mjs');
const { GALLERY_SCRIPT, MEASURED_VARS_SCRIPT } = await import('./build.mjs');

const step = (k) => [0, 1].map((j) => [`slide${j === k ? ' on' : ''}`, '', '']);
const gal = JSON.stringify({ id: 0, auto: 0, steps: [step(0), step(1)] }).replace(/"/g, '&quot;');
const spy = JSON.stringify({ s0: [], v: ['slim'], b: [[0, 0, ['slim'], 300]] }).replace(/"/g, '&quot;');
const page = `<!doctype html><html style="--nav-height: 104px" data-pv-mvars='[{"n":"--nav-height","o":"r","t":"e","ids":[1]}]'><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font:16px sans-serif}header{position:relative;z-index:2;height:104px}body:has(.b.on) header{height:84px}header.slim{height:60px;background:#c33}
main{margin-top:calc(-1 * var(--nav-height))}.box{position:relative;height:400px}.slide{position:absolute;inset:0;opacity:0;background:#246}.b{background:#a42}.slide.on{opacity:1}</style></head><body>
<header data-pv-mv="1" data-pv-spy="${spy}">menu</header><main><div class="box" data-pv-gal="${gal}"><div class="slide a on" data-pv-gi="0">one</div><div class="slide b" data-pv-gi="1">two</div></div><p>Words</p><div style="height:2000px"></div></main>
${MEASURED_VARS_SCRIPT}${GALLERY_SCRIPT}</body></html>`;
const run = async (off, page_ = page) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvstepv-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page_);
  const r = (await ownCss(stage)).layouts.desktop;
  return { r, css: /<style id="pv-css">([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8'))?.[1] || '' };
};
const [on, off] = [await run(), await run('stepVarsHeld,measuredKept')];
delete process.env.PRESERVE_OFF;
assert.ok(!on.r.error, `desktop: ${on.r.error}`);
const named = 'margin-top:calc(-1 * var(--pvm-nav-height, 104px))';
assert.ok(on.css.includes(named) && !/margin-top:-84px/.test(on.css), 'the page keeps its place under the header in every step: ' + (on.css.match(/margin-top:[^;}]*/g) || []));
assert.ok(/margin-top:-84px/.test(off.css), 'the rule off: a step moves the page, as before: ' + (off.css.match(/margin-top:[^;}]*/g) || []));
const slim = (css) => (css.match(/:where\(html\[data-pv-spys="slim"\]\)[^{]*\{[^}]*\}/g) || []).join('\n');
assert.ok(/background/.test(slim(on.css)) && !/margin-top/.test(slim(on.css)), 'once scrolled the bar shrinks and the page stays where it is: ' + slim(on.css));
assert.ok(/margin-top:-60px/.test(slim(off.css)), 'the rule off: the page moves with the bar, as before: ' + slim(off.css));
// The header glides to its other height, and the copy measures it again at every frame, right after we hold the value:
// a place on the way was written (75.03 px of 104 on Aruwant's phone page, 2026-12-28). What holds the slideshow is
// read with the value held.
// (Here the page asks for a new measure the moment the value is written, so the order is the same on every run.)
const glides = page.replace('</body>', `<script>new MutationObserver(function(){if(document.documentElement.style.getPropertyValue('--nav-height')==='104px'&&document.querySelector('header').offsetHeight!==104)dispatchEvent(new Event('load'))}).observe(document.documentElement,{attributes:true,attributeFilter:['style']})</script></body>`);
const margins = async (off) => ((await run(off, glides)).css.match(/margin-top:-[\d.]+px/g) || []).filter((x) => !/-104px/.test(x));
assert.deepEqual(await margins(), [], 'no place on the way is written'); assert.notDeepEqual(await margins('heldVarsKept,measuredKept'), [], 'the rule off: one is, as before');
delete process.env.PRESERVE_OFF;
// A row whose step hands its place on in a style variable, while the row itself is only marked "forwards" at every step
// (Dorina's product rows, 2026-12-27): each step's rule must name the variable, or the last step's place wins.
const rowStep = (k) => [['row', `--pos: ${k ? -(k * 100 / 3) : 0}%; --cols: 3`, `data-first=${!k}`], ['strip', '', k ? 'data-state=forwards' : ''], ...[0, 1, 2].map((j) => ['card', '', j === k ? '' : 'inert='])];
const rowGal = JSON.stringify({ id: 0, auto: 0, fin: 1, steps: [0, 1, 2].map(rowStep) }).replace(/"/g, '&quot;');
const rowPage = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}.row{overflow:hidden;width:300px}.strip{display:flex;width:900px;transform:translateX(var(--pos))}
.strip[data-state]{transition:transform .1s;transform:translateX(var(--pos))}.card{width:300px;height:200px;background:#246}</style></head><body>
<div class="row" data-first="true" style="--pos: 0%; --cols: 3" data-pv-gal="${rowGal}" data-pv-gi="0"><div class="strip" data-pv-gi="1">${[0, 1, 2].map((j) => `<div class="card" data-pv-gi="${j + 2}"${j ? ' inert' : ''}>card ${j}</div>`).join('')}</div></div>
<button data-pv-gal-next="0">next</button><div style="height:1500px"></div>${GALLERY_SCRIPT}</body></html>`;
// What the pointer does to the current dot belongs to the mark, which moves on with the slideshow: the ring round Robags'
// current dot came on the first one only (2027-01-01). Three links that are no dots keep theirs.
const dots = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>.d{display:inline-block;width:9px;height:9px;background:#000}.d-active:hover{box-shadow:0 0 0 7px red}.d:hover{opacity:.5}a.on:hover{color:red}</style></head><body><p><i class="d d-active"></i><i class="d"></i><i class="d"></i></p><p><a href="/a" class="l on">Home</a><a href="/b" class="l">About</a></p><div style="height:1500px"></div></body></html>`;
const rings = async (off) => ((await run(off, dots)).css.match(/[^{}]*:hover\{[^}]*box-shadow:[^}]*7px[^}]*\}/g) || []).map((x) => x.trim());
const byMark = await rings(), byDot = await rings('hoverOfMark');
assert.ok(byMark.length && byMark.every((x) => x.split('{')[0].split(',').every((q) => /\.d-active:hover/.test(q))), 'the ring goes by the mark: ' + byMark); assert.ok(byDot.length && !byDot.some((x) => /d-active/.test(x)), 'the rule off: by the dot, as before: ' + byDot);
delete process.env.PRESERVE_OFF;
const { launch } = await import('./lib.mjs');
const browser = await launch();
for (const off of [false, true]) {
  if (off) process.env.PRESERVE_OFF = 'stepVarsKept'; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvstepr-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), rowPage);
  await ownCss(stage);
  const p = await browser.newPage(); await p.goto('file://' + path.join(stage, 'desktop.html')); await p.waitForTimeout(300);
  const at = []; for (let i = 0; i < 2; i++) { await p.click('button'); await p.waitForTimeout(900); at.push(await p.evaluate(() => Math.round(document.querySelector('[data-pv-gi="1"]').getBoundingClientRect().left))); }
  await p.close();
  if (off) assert.notDeepEqual(at, [-300, -600], 'the rule off: a press goes to the wrong place, as before'); else assert.deepEqual(at, [-300, -600], 'each press moves the row on by one card');
}
delete process.env.PRESERVE_OFF; await browser.close();
// The look of a top bar pinned with other class names (data-pv-dir "hold") is such a look too: the bar is lower then, and
// it changes to a second logo whose picture the page has not asked for yet. The page keeps its place, and the logo is
// measured at its picture's own shape, not at its width and height attributes (Lobie, 2026-12-28).
const pinPage = `<!doctype html><html style="--nav-height: 104px" data-pv-mvars='[{"n":"--nav-height","o":"r","t":"e","ids":[1]}]'><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}header{position:relative;z-index:2;height:104px}header.slim{height:auto;background:#c33}header img{display:none;width:80px;height:auto}header.slim img{display:block}main{margin-top:calc(-1 * var(--nav-height));height:2500px;background:#246}</style></head><body>
<header data-pv-mv="1" data-pv-dir="${JSON.stringify({ hold: { on: ['slim'], off: [], y: 50 } }).replace(/"/g, '&quot;')}"><img src="a/l.svg" width="80" height="170" loading="lazy" alt=""></header><main>Words</main>${MEASURED_VARS_SCRIPT}</body></html>`;
const pin = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvstepp-')); fs.mkdirSync(path.join(stage, 'a'));
  fs.writeFileSync(path.join(stage, 'a', 'l.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="24" viewBox="0 0 80 24"><rect width="80" height="24"/></svg>');
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), pinPage);
  await ownCss(stage);
  return (fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8').match(/[^{}]*\.slim[^{}]*\{[^}]*\}/g) || []).join('\n');
};
// (A held value is left alone by the measuring until the next state since heldVarsKept, so both are off here.)
const [held, loose] = [await pin(), await pin('pinnedVarsHeld,heldVarsKept,measuredKept')];
delete process.env.PRESERVE_OFF;
assert.ok(/background/.test(held) && !/margin-top/.test(held), 'the pinned bar changes and the page stays where it is: ' + held);
assert.ok(/margin-top:-\d/.test(loose), 'the rule off: the page moves with the bar, as before: ' + loose);
// A part "as tall as the window less the header" follows the header of a narrower window (Skinolift's first photo, 2026-12-30),
// and at the width it was made at it does not move as the header changes.
const tall = `<!doctype html><html style="--nav-height: 57px" data-pv-mvars='[{"n":"--nav-height","o":"r","t":"e","ids":[1]}]'><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}header{height:14.6154vw;background:#c33}#t{height:calc(100vh - var(--nav-height));background:#246}</style></head><body><header data-pv-mv="1">menu</header><div id="t">Photo</div><p>Words</p>${MEASURED_VARS_SCRIPT}</body></html>`;
const b2 = await launch();
for (const off of [false, true]) {
  if (off) process.env.PRESERVE_OFF = 'measuredKept'; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvstept-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), tall);
  await ownCss(stage);
  const at = async (w) => { const p = await b2.newPage({ viewport: { width: w, height: 800 } }); await p.goto('file://' + path.join(stage, 'mobile.html')); await p.waitForTimeout(300); const h = () => p.evaluate(() => document.querySelector('header').nextElementSibling.offsetHeight); const one = await h(); await p.evaluate(() => document.querySelector('header').style.setProperty('height', '20px', 'important')); await p.waitForTimeout(300); const two = await h(); await p.close(); return [one, two]; };
  assert.deepEqual(await at(390), [743, 743], 'the width it was made at'); assert.deepEqual(await at(360), off ? [743, 743] : [747, 747], off ? 'the rule off: the other phone\'s header, as before' : 'a narrower phone with a lower header');
}
delete process.env.PRESERVE_OFF; await b2.close();
// A row that says "at_end" after every move, in a slideshow that says it is at its end at the last slide only: the "next"
// arrow goes at the last slide, not from the first press on (Homebred, 2027-01-01).
const endStep = (k) => [['show', '', `data-at-end=${k === 2}`], ['strip', `transform: translateX(${-k * 300}px);`, `data-move=${k ? 'at_end' : 'at_start'}`], ...[0, 1, 2].map(() => ['card', '', ''])];
const endPage = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}.show{overflow:hidden;width:300px}.strip{display:flex;width:900px}.card{width:300px;height:200px;background:#246}.show[data-at-end="true"] .arrow{opacity:.1}</style></head><body>
<div class="show" data-at-end="false" data-pv-gal="${JSON.stringify({ id: 0, auto: 0, fin: 1, steps: [0, 1, 2].map(endStep) }).replace(/"/g, '&quot;')}" data-pv-gi="0"><div class="strip" data-move="at_start" style="transform: translateX(0px);" data-pv-gi="1">${[0, 1, 2].map((j) => `<div class="card" data-pv-gi="${j + 2}">card ${j}</div>`).join('')}</div><div class="nav"><button class="arrow" data-pv-gal-next="0">next</button></div></div><div style="height:1500px"></div>${GALLERY_SCRIPT}</body></html>`;
const b3 = await launch();
for (const off of [false, true]) {
  if (off) process.env.PRESERVE_OFF = 'stepMarksBoth'; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvstepe-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), endPage);
  await ownCss(stage);
  const p = await b3.newPage(); await p.goto('file://' + path.join(stage, 'desktop.html')); await p.waitForTimeout(300);
  const look = () => p.evaluate(() => +getComputedStyle(document.querySelector('button')).opacity), seen = [await look()];
  for (let i = 0; i < 2; i++) { await p.click('button'); await p.waitForTimeout(900); seen.push(await look()); }
  await p.close(); assert.deepEqual(seen, off ? [1, 0.1, 0.1] : [1, 1, 0.1], `the arrow goes at the last slide${off ? ' (rule off: from the first press)' : ''}`);
}
delete process.env.PRESERVE_OFF; await b3.close();
const { asStepVar } = await import('./own-css.mjs');
assert.equal(asStepVar('translate(-33.33333333%)', [['g', '--pos', '-33.33333333333333%'], ['g', '--h', '467px']]), 'translate(var(--pos))');
assert.equal(asStepVar('0px 467px', [['g', '--a', '467px'], ['g', '--b', '467px']]), '0px 467px', 'two variables hold it: left as it is');
console.log('own css step vars: ok');
process.exit(0);
