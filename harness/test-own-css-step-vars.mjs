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
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvstepv-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = (await ownCss(stage)).layouts.desktop;
  return { r, css: /<style id="pv-css">([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8'))?.[1] || '' };
};
const [on, off] = [await run(), await run('stepVarsHeld')];
delete process.env.PRESERVE_OFF;
assert.ok(!on.r.error, `desktop: ${on.r.error}`);
assert.ok(/margin-top:-104px/.test(on.css) && !/margin-top:-84px/.test(on.css), 'the page keeps its place under the header in every step: ' + (on.css.match(/margin-top:[^;}]*/g) || []));
assert.ok(/margin-top:-84px/.test(off.css), 'the rule off: a step moves the page, as before: ' + (off.css.match(/margin-top:[^;}]*/g) || []));
const slim = (css) => (css.match(/:where\(html\[data-pv-spys="slim"\]\)[^{]*\{[^}]*\}/g) || []).join('\n');
assert.ok(/background/.test(slim(on.css)) && !/margin-top/.test(slim(on.css)), 'once scrolled the bar shrinks and the page stays where it is: ' + slim(on.css));
assert.ok(/margin-top:-60px/.test(slim(off.css)), 'the rule off: the page moves with the bar, as before: ' + slim(off.css));
console.log('own css step vars: ok');
process.exit(0);
