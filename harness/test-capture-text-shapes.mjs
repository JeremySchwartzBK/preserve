// Text highlights the capture caught with no shapes drawn (Ontario Lacrosse's slideshow captions, Jeremy 2026-12-10: the
// white box behind two of three captions was missing): capture.mjs restoreTextShapes gives each highlighted phrase in a
// block with no shapes one copied from the same highlight drawn elsewhere, or made from the block's settings; and the
// copy's SHAPES_SCRIPT places shapes in a block that was hidden at load once it shows.
// Usage: node test-capture-text-shapes.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { restoreTextShapes } from './capture.mjs';
import { SHAPES_SCRIPT } from './build.mjs';

const props = (id) => `<script class="TextAttributes-props" type="application/json">[{"type":"highlight","id":"${id}","shape":"marker","isFront":false,"color":{"type":"SITE_PALETTE_COLOR","sitePaletteColor":{"colorName":"lightAccent","alphaModifier":1}},"thickness":{"unit":"em","value":1},"linecap":"square"}]</script>`;
const block = (bid, id, drawn) => `<div class="c" id="${bid}">${props(id)}<div class="t"><h2><span class="sqsrte-text-highlight" data-text-attribute-id="${id}">Caption ${bid} goes here</span></h2></div>${drawn ? `<div class="TextShape-node" data-text-attribute-id="${id}" data-shape="marker" data-index="0" style="font-size: 30px; --stroke: hsla(var(--lightAccent-hsl),1); --stroke-width: 1em; left: 0px; top: 0px; width: 200px; height: 36px;"><svg><path d="M 0,20 c 50,0 100,0 200,0"></path></svg></div>` : ''}</div>`;
const page = `<style>:root{--lightAccent-hsl:0,0%,100%}body{margin:0;font:30px/36px sans-serif;background:#24c}.c{position:relative;width:500px;margin:20px}h2{margin:0;font-size:30px}
.TextShape-node{position:absolute;z-index:-1;pointer-events:none}.TextShape-node svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}.TextShape-node path{fill:none;stroke:var(--stroke);stroke-width:var(--stroke-width)}.t{position:relative;z-index:1}</style>
${block('a', 'h1', true)}${block('b', 'h1', false)}<div id="hid" style="display:none">${block('c', 'h2', false)}</div>
<div class="sqs-block" id="block-d"><div class="bc"><div class="c" id="d">${props('h1')}<div class="t"><h2><span class="sqsrte-text-highlight" data-text-attribute-id="h1">Drawn one level up</span></h2></div></div><div class="TextShape-node" data-text-attribute-id="h1" data-shape="marker" data-index="0"><svg><path d="M 0,0"></path></svg></div></div></div>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  await p.setContent(page);
  assert.equal(await p.evaluate(restoreTextShapes), 2, 'a shape added for each caption that had none, none where the block drew one a level up');
  assert.equal(await p.evaluate(() => document.querySelectorAll('#block-d .TextShape-node').length), 1, 'the block whose shape sits a level up keeps just that one');
  assert.equal(await p.evaluate(restoreTextShapes), 0, 'run again, nothing more added');
  const st = await p.evaluate(() => ({ b: document.querySelector('#b .TextShape-node').getAttribute('style'), c: document.querySelector('#c .TextShape-node').getAttribute('style') }));
  assert.match(st.b, /--stroke: hsla\(var\(--lightAccent-hsl\),1\)/, 'copied from the shape drawn for the same highlight');
  assert.match(st.c, /--stroke: hsla\(var\(--lightAccent-hsl\),1\); --stroke-width: 1em/, 'made from the block settings');
  // Saved and opened as a copy: shapes sit on the words, including the block that shows later.
  const html = await p.evaluate(() => document.documentElement.outerHTML);
  const q = await b.newPage({ viewport: { width: 1000, height: 800 } });
  await q.setContent(html.replace('</body>', `${SHAPES_SCRIPT}</body>`)); await q.waitForTimeout(200);
  await q.evaluate(() => { document.getElementById('hid').style.display = ''; }); await q.waitForTimeout(300);
  const fit = await q.evaluate(() => ['b', 'c'].map((k) => { const s = document.querySelector(`#${k} span`).getBoundingClientRect(), n = document.querySelector(`#${k} .TextShape-node`).getBoundingClientRect(); return { sl: s.left, sr: s.right, st: s.top, nl: n.left, nr: n.right, nt: n.top, nw: n.width }; }));
  for (const f of fit) {
    assert.ok(f.nw > 50 && f.nl >= f.sl - 1 && f.nr <= f.sr + 1 && Math.abs(f.nt - f.st) < 2, `shape on its words: ${JSON.stringify(f)}`);
  }
  console.log('capture text shapes: ok');
} finally { await b.close(); }
