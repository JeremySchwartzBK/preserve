// A declaration its variables make into no value at all is "unset" to the browser (the inherited value, or the starting
// one). Our stylesheet writes values out with the variables filled in, where the browser would throw such a declaration
// away and show its own default for that kind of element: Goondiwindi Cotton's header icons, links coloured
// rgb(var(--c)) with --c a hex colour, turned link blue in the copy (Shopify round 2, 2026-12-11).
// Usage: node test-own-css-invalid-var.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

const ENGINE = fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8');
const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<style>
:root{--hex:#0d1e35;--nums:13 30 53;--gap:12px}
.bar{color:rgb(13,30,53)} .bar a{color:rgb(var(--hex))} .bar a.ok{color:rgb(var(--nums))} .pad{padding:var(--gap);display:var(--hex)}
*{--e1: ;--e2: }.tw{--b:blur(4px);backdrop-filter:var(--b) var(--e1) var(--e2);filter:var(--b) var(--never)}
.blur{--b:blur(25px);backdrop-filter:var(--b,) var(--none,) var(--none2,)}
</style>
<div class=bar><a href="/account" data-pz=1>account</a><a href="/x" class=ok data-pz=2>x</a><div class=pad data-pz=3>p</div><i class=blur data-pz=4></i><i class=tw data-pz=5></i></div>`);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-pz="1"]')).color), 'rgb(13, 30, 53)', 'the browser gives the link its parent\'s colour');
  await page.addScriptTag({ content: ENGINE });
  const cap = await page.evaluate(() => window.__oc.capture());
  const get = (pz, prop) => (cap[pz][''] || []).find(([k]) => k === prop)?.[1];
  assert.equal(get(1, 'color'), 'unset', 'a colour the variable makes invalid is written as unset');
  assert.ok(/^rgb\(\s*13 30 53\s*\)$/.test(get(2, 'color')), 'one the variable makes valid is written filled in: ' + get(2, 'color'));
  assert.equal(get(3, 'padding'), '12px'); assert.equal(get(3, 'display'), 'unset', 'and the same for any other property');
  assert.equal(get(4, 'backdrop-filter').trim(), 'blur(25px)', 'empty fallbacks stand for nothing: ' + get(4, 'backdrop-filter'));
  assert.equal(get(5, 'backdrop-filter'), 'unset', 'without the switch a variable set to nothing reads as one never set');
  await page.evaluate(() => { window.__pvHollowVars = true; }); const cap5 = await page.evaluate(() => window.__oc.capture()), at5 = (k) => (cap5[5][''] || []).find(([x]) => x === k)?.[1];
  assert.equal(at5('backdrop-filter').trim(), 'blur(4px)', 'a variable set to nothing stands for nothing'); assert.equal(at5('filter'), 'unset', 'one never set still makes no value');
  // Written that way, the link looks as it did.
  const copy = await b.newPage();
  await copy.setContent(`<style>.bar{color:rgb(13,30,53)}.z{color:${get(1, 'color')}}</style><div class=bar><a href="/account" class=z>account</a></div>`);
  assert.equal(await copy.evaluate(() => getComputedStyle(document.querySelector('a')).color), 'rgb(13, 30, 53)');
  console.log('own-css invalid var: ok');
} finally { await b.close(); }
process.exit(0);
