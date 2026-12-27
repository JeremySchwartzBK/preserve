// A widget's script sets position relative on its box with no offsets as it loads (top and left go from auto to 0px)
// and widens it from its placeholder: nothing moved by design, but the entrance check read the box's place values as
// changed and held Sendwave's phone copy every round for its Trustpilot widget "sliding in" (custom-built sites,
// 2026-12-26). Top and left of 0 count as auto (check.mjs probeMotion LOOK, PRESERVE_OFF=placeAutoZero).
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
fs.writeFileSync(path.join(root, 'live', 'desktop.html'), `<!doctype html><style>body{margin:0;font:20px sans-serif}section{height:900px}#w{margin:0 auto;width:71px;height:24px;background:#0a6}</style>
<section>Top</section><section><div style="text-align:center"><div id="w"></div></div></section><section></section><section></section>
<script>new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting||x.target.__go)return;x.target.__go=1;setTimeout(function(){var e=x.target;e.style.position='relative';e.style.top='0px';e.style.left='0px';e.style.right='0px';e.style.width='300px'},150)})}).observe(document.getElementById('w'));</script>`);
const srv = await serve(root), browser = await launch();
try {
  const at = `http://127.0.0.1:${srv.address().port}/live/desktop`;
  const on = (await probeMotion(browser, at, 'desktop', { isCopy: true })).__entrances || {};
  assert.ok(!Object.values(on).some((e) => Math.abs(e.at.pageY - 912) < 200), 'the widened widget is not an entrance: ' + JSON.stringify(on));
  process.env.PRESERVE_OFF = 'placeAutoZero';
  const off = (await probeMotion(browser, at, 'desktop', { isCopy: true })).__entrances || {};
  assert.ok(Object.values(off).some((e) => e.how === 'slides' && Math.abs(e.at.pageY - 912) < 200), 'with the switch off it reads as sliding in: ' + JSON.stringify(off));
  console.log('motion place auto zero: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
