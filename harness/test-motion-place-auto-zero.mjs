// A widget's script sets position relative on its box with no offsets as it loads (top and left go from auto to 0px)
// and widens it from its placeholder: nothing moved by design, but the entrance check read the box's place values as
// changed and held Sendwave's phone copy every round for its Trustpilot widget "sliding in" (custom-built sites,
// 2026-12-26). Top and left of 0 count as auto (check.mjs probeMotion LOOK, PRESERVE_OFF=placeAutoZero).
// Nor has a slideshow's own arrow, in full view all along, when the theme's script gives it its place once it knows the
// pictures' height (Hazlewood, Shopify, 2026-12-28, PRESERVE_OFF=arrowsPlaced); a card that comes down the same way has.
// Usage: node test-motion-place-auto-zero.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'any';
const { launch } = await import('./lib.mjs');
const { probeMotion } = await import('./check.mjs');
const { serve } = await import('./gate.mjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-place-auto-'));
fs.mkdirSync(path.join(root, 'live'));
fs.writeFileSync(path.join(root, 'live', 'desktop.html'), `<!doctype html><style>body{margin:0;font:20px sans-serif}section{height:900px}button,#card{position:absolute;top:20px;width:44px;height:88px;border:0;padding:0;background:#036;transition:top .5s}#w{margin:0 auto;width:71px;height:24px;background:#0a6}</style>
<section style="position:relative">Top<button class="slider-button slider-prev-next-button previous" style="left:24px"></button><div id="card" style="left:1000px"></div></section><section><div style="text-align:center"><div id="w"></div></div></section><section></section><section></section>
<script>addEventListener('load',function(){setTimeout(function(){document.querySelector('button').style.top=document.getElementById('card').style.top='120px'},200)});new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__go)return;x.target.__go=1;setTimeout(function(){var e=x.target;e.style.position='relative';e.style.top='0px';e.style.left='0px';e.style.right='0px';e.style.width='300px'},150)})}).observe(document.getElementById('w'));</script>`);
const srv = await serve(root), browser = await launch();
try {
  const at = `http://127.0.0.1:${srv.address().port}/live/desktop`;
  const on = (await probeMotion(browser, at, 'desktop', { isCopy: true })).__entrances || {};
  assert.ok(!Object.values(on).some((e) => Math.abs(e.at.pageY - 912) < 200), 'the widened widget is not an entrance: ' + JSON.stringify(on));
  assert.ok(!on['in:0:0'], 'the arrow put in its place is not an entrance: ' + JSON.stringify(on));
  assert.equal(on['in:0:2']?.how || on['in:0:3']?.how, 'slides', 'the card is: ' + JSON.stringify(on));
  process.env.PRESERVE_OFF = 'placeAutoZero,arrowsPlaced';
  const off = (await probeMotion(browser, at, 'desktop', { isCopy: true })).__entrances || {};
  assert.ok(Object.values(off).some((e) => e.how === 'slides' && Math.abs(e.at.pageY - 912) < 200), 'with the switch off it reads as sliding in: ' + JSON.stringify(off));
  assert.equal(off['in:0:0']?.how, 'slides', 'with the switch off so does the arrow: ' + JSON.stringify(off));
  console.log('motion place auto zero: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
