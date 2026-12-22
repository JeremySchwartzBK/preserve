// A part the live page changed with the scroll in some other way than by moving it (only its opacity, say) was
// recorded with "no transform" at every place. Our scroll script (build.mjs SCROLL_FX_SCRIPT) wrote a transform that
// moves nothing instead, and any transform makes its part the box that pinned (position: fixed) parts inside it are
// placed in: a title pinned to the screen went off with its section (first-copy fix, 2026-12-18).
// Usage: node test-scroll-fx-none.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { SCROLL_FX_SCRIPT } from './build.mjs';

const html = `<!doctype html><body style="margin:0"><div style="height:300px"></div>
<section id="s" style="height:2000px;background:#eee" data-pv-scroll='[[0,"none",1],[600,"none",0.5]]'><h1 id="pin" style="position:fixed;top:20px;left:10px;margin:0">Pinned</h1></section>
<div id="m" style="height:100px;background:#8ac" data-pv-scroll='[[0,"none",1],[400,"matrix(1, 0, 0, 1, 0, 100)",1]]'>Moves</div>
<div style="height:3000px"></div>${SCROLL_FX_SCRIPT}</body>`;

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.setContent(html); await sleep(200);
  const at = async (y) => { await page.evaluate((v) => scrollTo(0, v), y); await sleep(250); return page.evaluate(() => ({ pin: Math.round(document.getElementById('pin').getBoundingClientRect().top), s: document.getElementById('s').style.transform, so: document.getElementById('s').style.opacity, m: document.getElementById('m').style.transform })); };
  let v = await at(0);
  assert.equal(v.pin, 20, 'the pinned title sits 20 px from the top of the window');
  assert.equal(v.s, 'none', 'a part with no transform anywhere gets none');
  v = await at(300);
  assert.equal(v.pin, 20, 'and stays there when the page scrolls');
  assert.equal(v.s, 'none', 'between two places without a transform there is none either');
  assert.ok(Math.abs(+v.so - 0.75) < 0.05, 'while the rest of the recorded look still follows the scroll: ' + v.so);
  // A part that does move still moves, from "none" to its transform.
  v = await at(200);
  assert.match(v.m, /^translate\(0px, ?50px\)/, 'a part that moves is half way at half way: ' + v.m);
  console.log('ok: no transform where the live page had none');
} finally { await browser.close(); }
