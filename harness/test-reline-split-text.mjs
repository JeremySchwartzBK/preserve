// Text the site's code split into lines is laid out again in the copy when the window is another width
// (own-css.mjs relineMark, RELINE_SCRIPT). Saved one box a line at the width the copy was made at, such a heading
// wrapped inside each box in a narrower window (Gylden Resources' headings, 2026-12-23). Checked here on a made-up
// page: the text is marked and decoys are not (rules drawn as "line" boxes, a list of "line" rows holding
// paragraphs); at the saved width the saved lines stand; narrower, every line box is one line tall and the words
// are all there in order; wider, fewer boxes; word boxes inside lines are moved, not rebuilt; rule off: as before.
// Lines the owner broke by hand are not marked; a line box hidden at the saved width is kept out; a comma after a link stays on it;
// a text that would not come out as saved at the saved width loses its mark (relineVerify).
// Usage: node test-reline-split-text.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { launch } from './lib.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { relineMark, relineVerify } from './own-css.mjs';

const line = (t, i) => `<span class="split_line-mask split_line${i}-mask" style="display:block;overflow:clip"><span class="split_line split_line${i}" style="display:block" data-pv-reveal="{}">${t}</span></span>`;
const words = (t) => t.split(' ').map((w) => `<span class="word" style="display:inline-block">${w}</span>`).join(' ');
const TEXT = 'Operating one of the most strategically located processing facilities anywhere';
const SRC = `<!doctype html><html><head><style>body{margin:0}h2,h3{font:20px/30px monospace;margin:0;padding:0 10px}</style></head><body>
<h2 id="a">${line('Operating one of the most strategically', 1)}${line('located processing facilities anywhere', 2)}</h2>
<h3 id="b"><div class="line" style="display:block">${words('Operating one of the most strategically')}</div><div class="line" style="display:block">${words('located processing facilities anywhere')}</div></h3>
<div style="display:flex;flex-direction:column;align-items:flex-start;width:60%"><h2 id="c">${line('Operating one of the most strategically', 1)}${line('located processing facilities anywhere', 2)}</h2></div>
<h3 id="e"><div class="line" style="display:block">Africa and <a href="#">Asia</a>, where the plant is found by</div><div class="line" style="display:block">(<em>most</em>) of the people who look for it</div></h3>
<div id="rules"><div class="line" style="height:1px;background:#000"></div><div class="line" style="height:1px;background:#000"></div></div>
<div id="rows"><div class="row-line"><p>First row</p></div><div class="row-line"><p>Second row</p></div></div>
<div id="one"><div class="review-line-shortener">A review that is one box with line in its name</div></div>
<p id="plain">Plain text with a <span class="underline">word</span> in it</p>
</body></html>`;
const $ = cheerio.load(SRC);
assert.equal(relineMark($, 800), 4, 'the four split texts are marked, the decoys are not');
assert.deepEqual($('[data-pv-lines]').toArray().map((e) => e.attribs.id), ['a', 'b', 'c', 'e']);
assert.equal($('#preserve-reline').length, 1, 'the script is put in once');
assert.equal(relineMark($, 800), 0, 'a second pass marks nothing more');
const html = $.html();
// Lines the owner ended by hand (a list, one item a line) are left as saved: the spoken name the splitting code
// leaves on the text has no space where the owner broke the line (hubcycle.com, 2026-12-25).
{
  const ln = (t) => `<div class="line" style="display:block">${t}</div>`;
  let xs;
  const mk = (off) => {
    if (off) process.env.PRESERVE_OFF = 'relineForced'; else delete process.env.PRESERVE_OFF;
    const $2 = cheerio.load(`<body><h4 id="list" aria-label="3 product categories300+ ingredients availableHalal certified">${ln('3 product categories')}${ln('300+ ingredients available')}${ln('Halal certified')}</h4>
<h4 id="wrapped" aria-label="More competitive. More resilient. More sustainable.">${ln('More competitive. More resilient.')}${ln('More sustainable.')}</h4>
<h4 id="twin">${ln('The certified supply')}${ln('you have been missing')}<div class="line" data-pv-hide="block" style="display: none !important">The certified supply you have been missing</div></h4>
<h4 id="born">${ln('Creating enduring value through gold')}${ln('processing and trading.')}<div class="line" data-pv-wband="0,700">trading.</div></h4>
<h4 id="here">${ln('Creating enduring value')}<div class="line" data-pv-wband="700,1000">through gold</div></h4>
<h4 id="again" aria-label="the more the more often">${ln('the more the')}${ln('more often')}</h4></body>`);
    relineMark($2, 800); delete process.env.PRESERVE_OFF;
    if (!off) xs = ['twin', 'born'].map((id) => $2('#' + id).children('[data-pv-lines-x]').length);
    return $2('[data-pv-lines]').toArray().map((e) => e.attribs.id);
  };
  assert.deepEqual(mk(false), ['wrapped', 'twin', 'born', 'again'], 'a list broken by hand is not laid out again, nor a text with a line that shows only around this width; text the window broke is');
  assert.deepEqual(mk(true), ['list', 'wrapped', 'twin', 'born', 'again'], 'with the rule off: as before');
  assert.deepEqual(xs, [1, 1], 'the hidden box and the line made for narrower windows are named as not lines');
}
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
  const eText = () => p.evaluate(() => [...document.getElementById('e').children].map((c) => c.textContent).join(' / '));
  const et = await eText();
  assert.ok(/Asia, where/.test(et) && /\(most\)/.test(et) && !/Asia ,|\( most|most \)/.test(et), 'a comma or bracket that touched its word still does: ' + et);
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
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reline-')); const f = path.join(dir, 'desktop.html');
    const ln = (t) => `<span class="line" style="display:block">${t}</span>`;
    const $3 = cheerio.load(`<!doctype html><html><head><style>body{margin:0}p{font:20px/30px monospace;margin:0;width:600px}</style></head><body>
<p id="hand">${ln('More competitive. More resilient.')}${ln('More sustainable.')}</p>
<p id="win">${ln('Operating one of the most strategically located')}${ln('processing facilities anywhere')}<span class="line" data-pv-wband="0,700" style="display:none">anywhere</span></p></body></html>`);
    assert.equal(relineMark($3, 1440), 2); fs.writeFileSync(f, $3.html());
    assert.equal(await relineVerify(pathToFileURL(f).href, f, 'desktop'), 1, 'one text would change when laid out again at the saved width');
    assert.deepEqual(cheerio.load(fs.readFileSync(f, 'utf8'))('[data-pv-lines]').toArray().map((e) => e.attribs.id), ['win'], 'the line ended by hand keeps its lines; the one the window ended is still laid out again');
    {
      const q = await browser.newPage({ viewport: { width: 420, height: 600 } });
      await q.goto(pathToFileURL(f).href); await q.addStyleTag({ content: 'p{width:auto!important}[data-pv-wband]{display:block}' }); await q.setViewportSize({ width: 400, height: 600 }); await q.waitForTimeout(400);
      const w = await q.evaluate(() => { const e = document.getElementById('win'); return [[...e.children].filter((c) => c.getClientRects().length).map((c) => c.textContent.trim()).join(' '), getComputedStyle(e.querySelector('[data-pv-lines-x]')).display]; });
      assert.deepEqual(w, ['Operating one of the most strategically located processing facilities anywhere', 'none'], 'a line made for narrower windows is kept hidden and its word is not said twice: ' + JSON.stringify(w));
      await q.close();
    }
    process.env.PRESERVE_OFF = 'relineVerify'; fs.writeFileSync(f, $3.html());
    assert.equal(await relineVerify(pathToFileURL(f).href, f, 'desktop'), 0, 'rule off: as before'); delete process.env.PRESERVE_OFF;
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log('ok: line-split text is laid out again at other widths');
} finally { await browser.close(); }
process.exit(0);
