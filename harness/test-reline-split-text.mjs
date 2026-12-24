// Text the site's code split into lines is laid out again in the copy when the window is another width
// (own-css.mjs relineMark, RELINE_SCRIPT). Saved one box a line at the width the copy was made at, such a heading
// wrapped inside each box in a narrower window (Gylden Resources' headings, 2026-12-23). Checked here on a made-up
// page: the text is marked and decoys are not (rules drawn as "line" boxes, a list of "line" rows holding
// paragraphs); at the saved width the saved lines stand; narrower, every line box is one line tall and the words
// are all there in order; wider, fewer boxes; word boxes inside lines are moved, not rebuilt; rule off: as before.
// Usage: node test-reline-split-text.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import { relineMark } from './own-css.mjs';

const line = (t, i) => `<span class="split_line-mask split_line${i}-mask" style="display:block;overflow:clip"><span class="split_line split_line${i}" style="display:block" data-pv-reveal="{}">${t}</span></span>`;
const words = (t) => t.split(' ').map((w) => `<span class="word" style="display:inline-block">${w}</span>`).join(' ');
const TEXT = 'Operating one of the most strategically located processing facilities anywhere';
const SRC = `<!doctype html><html><head><style>body{margin:0}h2,h3{font:20px/30px monospace;margin:0;padding:0 10px}</style></head><body>
<h2 id="a">${line('Operating one of the most strategically', 1)}${line('located processing facilities anywhere', 2)}</h2>
<h3 id="b"><div class="line" style="display:block">${words('Operating one of the most strategically')}</div><div class="line" style="display:block">${words('located processing facilities anywhere')}</div></h3>
<div style="display:flex;flex-direction:column;align-items:flex-start;width:60%"><h2 id="c">${line('Operating one of the most strategically', 1)}${line('located processing facilities anywhere', 2)}</h2></div>
<div id="rules"><div class="line" style="height:1px;background:#000"></div><div class="line" style="height:1px;background:#000"></div></div>
<div id="rows"><div class="row-line"><p>First row</p></div><div class="row-line"><p>Second row</p></div></div>
<div id="one"><div class="review-line-shortener">A review that is one box with line in its name</div></div>
<p id="plain">Plain text with a <span class="underline">word</span> in it</p>
</body></html>`;
const $ = cheerio.load(SRC);
assert.equal(relineMark($, 800), 3, 'the three split texts are marked, the decoys are not');
assert.deepEqual($('[data-pv-lines]').toArray().map((e) => e.attribs.id), ['a', 'b', 'c']);
assert.equal($('#preserve-reline').length, 1, 'the script is put in once');
assert.equal(relineMark($, 800), 0, 'a second pass marks nothing more');
const html = $.html();
const browser = await launch();
try {
  const read = (p) => p.evaluate(() => ['a', 'b', 'c'].map((id) => { const e = document.getElementById(id); return { n: e.children.length, hs: [...e.children].map((c) => Math.round(c.getBoundingClientRect().height)), text: [...e.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' '), words: e.querySelectorAll('.word').length, rv: e.querySelectorAll('[data-pv-reveal]').length }; }));
  const open = async (w, off) => { const p = await browser.newPage({ viewport: { width: w, height: 600 } }); await p.setContent(off ? html.replace('<head>', '<head><script>window.__pvNoReline=1</script>') : html); await p.waitForTimeout(300); return p; };
  let p = await open(800);
  let [a, b] = await read(p);
  assert.deepEqual([a.n, b.n, a.hs, b.hs], [2, 2, [30, 30], [30, 30]], 'at the saved width the saved lines stand');
  await p.setViewportSize({ width: 340, height: 600 }); await p.waitForTimeout(400);
  [a, b] = await read(p);
  assert.ok(a.n > 2 && a.hs.every((h) => h === 30), 'narrower: more line boxes, each one line tall: ' + JSON.stringify(a));
  assert.equal(a.text, TEXT); assert.equal(a.rv, a.n, 'a new line box is like the last, entrance mark and all');
  assert.ok(b.n > 2 && b.hs.every((h) => h === 30) && b.words === 10 && b.text === TEXT, 'word boxes are moved between lines: ' + JSON.stringify(b));
  let c; [a, b, c] = await read(p);
  assert.ok(c.n > 2 && c.hs.every((h) => h === 30) && c.text === TEXT, 'a text only as wide as its words (in a column that hugs it) is laid out in the room the page gives it: ' + JSON.stringify(c));
  await p.setViewportSize({ width: 1400, height: 600 }); await p.waitForTimeout(400);
  [a, b] = await read(p);
  [, , c] = await read(p);
  assert.deepEqual([c.n, c.hs, c.text], [2, [30, 30], TEXT], 'and takes that room back when there is more of it');
  assert.deepEqual([a.n, b.n, a.text, b.text, b.words], [1, 1, TEXT, TEXT, 10], 'wider: one box holds it all');
  await p.setViewportSize({ width: 800, height: 600 }); await p.waitForTimeout(400);
  [a] = await read(p);
  assert.ok(a.hs.every((h) => h === 30) && a.text === TEXT, 'back at the first width the lines fit again');
  await p.close();
  p = await open(340);
  [a] = await read(p);
  assert.ok(a.n > 2 && a.hs.every((h) => h === 30), 'opened narrow: laid out at once');
  await p.close();
  p = await open(340, true);
  [a] = await read(p);
  assert.ok(a.n === 2 && a.hs.some((h) => h > 30), 'with the rule off the saved boxes wrap inside themselves, as before');
  await p.close();
  console.log('ok: line-split text is laid out again at other widths');
} finally { await browser.close(); }
process.exit(0);
