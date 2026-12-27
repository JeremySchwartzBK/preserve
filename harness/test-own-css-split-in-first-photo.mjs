// The own-styles step photographs the page before and after and holds the copy when they differ. Text the build set
// back to how the page was sent, which nothing in the copy splits again, gets its saved lines back first thing in
// that step, so the first photo must show those lines too: a heading the site's code had split while its typeface was
// still arriving stood on three lines as saved and on two as sent, the first photo was a line shorter than the copy
// and the live page alike, and 17% of Sapporo's desktop page read as changed by our stylesheet (Webflow held-back
// set, 2026-12-26). PRESERVE_OFF=origSplitBack
// Usage: node test-own-css-split-in-first-photo.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { splitText } from './build.mjs';
import { ownCss } from './own-css.mjs';

// As saved by the capture: two line boxes, the second wider than the heading (room for five letters), so it stands
// on two lines (three in all); as sent, the words fit on two. The copy keeps a small script of the site's, not one that splits.
const saved = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
h1{width:190px;margin:20px;font:700 60px/90px monospace} .word-line{display:block} .word{display:inline-block}
.rest{height:1400px;background:repeating-linear-gradient(#246 0 20px,#eee 20px 40px)}</style></head><body>
<h1 data-pv-split0="AA BB CC DD"><div class="word-line"><div class="word">AA</div></div><div class="word-line"><div class="word">BB</div> <div class="word">CC</div> <div class="word">DD</div></div></h1>
<div class="rest"></div><p class="year" style="margin:0;height:20px"></p><script>document.querySelector('.year').textContent = '2026';</script></body></html>`;
const $ = cheerio.load(saved);
assert.equal(splitText($), 1, 'the heading starts as sent');
const page = $.html();
const run = async (off) => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocs-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  if (off) process.env.PRESERVE_OFF = 'origSplitBack'; else delete process.env.PRESERVE_OFF;
  const r = await ownCss(stage);
  const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
  fs.rmSync(stage, { recursive: true, force: true });
  return { d: r.layouts.desktop, lines: cheerio.load(html)('h1 .word-line').length };
};
const on = await run(false);
assert.ok(!on.d.error, String(on.d.error));
assert.equal(on.lines, 2, 'the copy has the heading\'s saved lines back');
assert.equal(on.d.height[0], on.d.height[1], 'the first photo shows them too: ' + JSON.stringify(on.d.height));
assert.ok(on.d.diffPct < 1, 'so our styles change nothing: ' + on.d.diffPct);
const off = await run(true);
assert.ok(off.d.height[1] - off.d.height[0] > 60, 'with the switch off the first photo is a line short (the test sees the difference): ' + JSON.stringify(off.d.height));
delete process.env.PRESERVE_OFF;
console.log('ok: the own-styles step\'s first photo shows split text as the copy will');
process.exit(0);
