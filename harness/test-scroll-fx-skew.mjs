// A slanted part kept as tied to the scroll stood upright in the copy: our scroll script (build.mjs SCROLL_FX_SCRIPT)
// takes a 2D transform apart into move, turn and size to set the look between two places, and left the slant out
// (CRREO's "Contactez-nous" buttons, skewed 29 degrees, a Webflow site; 2026-12-23). The slant is kept: a part slanted
// at every place stays slanted, one that goes from slanted to straight is half way at half way, and a transform with
// a turn, a slant and two sizes comes back as the same matrix.
// Usage: node test-scroll-fx-skew.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const SK = 'matrix(1, 0, -0.554309, 1, 0, 0)';
const html = `<!doctype html><body style="margin:0"><div style="height:300px"></div>
<a id="a" style="display:block;width:200px;height:60px;background:#e50;transform:skew(-29deg, 0deg)" data-pv-scroll='[[-900,"${SK}",1],[0,"${SK}",1],[900,"${SK}",1]]'>Button</a>
<a id="b" style="display:block;width:200px;height:60px;background:#05e" data-pv-scroll='[[0,"${SK}",1],[400,"matrix(1, 0, 0, 1, 0, 0)",1]]'>Straightens</a>
<div id="c" style="width:200px;height:60px;background:#5a5" data-pv-scroll='[[0,"MIXED",1],[400,"MIXED",1]]'>Mixed</div>
<div style="height:3000px"></div>${SCROLL_FX_SCRIPT}</body>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  // rotate(30deg) skewX(20deg) scale(1.2, 0.8), as the browser writes it.
  const mixed = await page.evaluate(() => { const d = document.createElement('div'); d.style.transform = 'rotate(30deg) skewX(20deg) scale(1.2, 0.8)'; document.body.append(d); const m = getComputedStyle(d).transform; d.remove(); return m; });
  await page.setContent(html.replaceAll('MIXED', mixed)); await sleep(200);
  const nums = (m) => (m.match(/-?[\d.e-]+/g) || []).map(Number);
  const at = async (y) => { await page.evaluate((v) => scrollTo(0, v), y); await sleep(250); return page.evaluate(() => Object.fromEntries(['a', 'b', 'c'].map((id) => [id, getComputedStyle(document.getElementById(id)).transform]))); };
  let v = await at(100);
  assert.ok(Math.abs(nums(v.a)[2] + 0.5543) < 0.002 && Math.abs(nums(v.a)[0] - 1) < 0.001 && Math.abs(nums(v.a)[1]) < 0.001, 'slanted at every place, it stays slanted: ' + v.a);
  const want = nums(mixed), got = nums(v.c);
  assert.ok(want.every((x, i) => Math.abs(x - got[i]) < 0.002), `a turn, a slant and two sizes come back the same: ${v.c} for ${mixed}`);
  v = await at(200);   // places are measured from the top of the box around the part, here the page
  assert.ok(Math.abs(nums(v.b)[2] + 0.277) < 0.02, 'from slanted to straight it is half way at half way: ' + v.b);
  console.log('scroll fx skew: ok');
} finally { await browser.close(); }
