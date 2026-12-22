// Two ways a variable in a site's style reached the copy broken (Billow, Framer sites, 2026-12-22):
// - A logo drawn as a mask whose SVG says fill="var(--…)": the var() inside the address was filled in, the address
//   broke, the picture failed to load and the logo was blank. What is inside url() is left as written.
// - A style attribute with a shorthand holding a variable and then a longhand of it ("background: linear-gradient(
//   var(--c), …); background-color: transparent"): the browser's own text for it gives each longhand of the shorthand
//   with no value, and the button lost its colour. The attribute is read as written.
// Usage: node test-own-css-var-in-url.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

const ENGINE = fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8');
const svg = `<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 10 10\\"><path d=\\"M0 0H10V10H0Z\\" fill=\\"var(--ink, rgb(1, 2, 3))\\"/></svg>`;
const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<style>:root{--ink:#00253d;--c1:rgb(0, 100, 255);--c2:rgb(20, 0, 255)}
.logo{width:100px;height:20px;background-color:var(--ink);mask:url("data:image/svg+xml,${svg}")}</style>
<div class=logo data-pz=1></div>
<a data-pz=2 style="background:linear-gradient(180deg, var(--c1) 0%, var(--c2) 100%);background-color:rgba(0, 0, 0, 0)">Start</a>`);
  await page.addScriptTag({ content: ENGINE });
  const cap = await page.evaluate(() => window.__oc.capture());
  const mask = (cap[1][''] || []).find(([k]) => /^mask(-image)?$/.test(k))?.[1] || '';
  assert.ok(mask.includes('var(--ink, rgb(1, 2, 3))'), 'the address inside url() is left as written: ' + mask.slice(-120));
  const ok = await page.evaluate((m) => new Promise((res) => { const u = m.match(/url\("((?:[^"\\]|\\.)*)"\)/); if (!u) return res('no url'); const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => res('error'); i.src = u[1].replace(/\\"/g, '"'); }), mask);
  assert.equal(ok, 'loaded', 'and the picture loads');
  const inl = await page.evaluate(() => window.__oc.inlineVars());
  assert.ok(/background:\s*linear-gradient\(180deg, rgb\(0, 100, 255\) 0%, rgb\(20, 0, 255\) 100%\)/.test(inl[2]), 'the shorthand is kept, filled in: ' + inl[2]);
  assert.ok(!/background-image:\s*;/.test(inl[2]), 'no longhand left with no value: ' + inl[2]);
  console.log('own-css var in url: ok');
} finally { await b.close(); }
process.exit(0);
