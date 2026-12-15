// Text highlights (build.mjs SHAPES_SCRIPT, gap row 140, Her Healing Hub in the Dec 7 audit): a marker sits a quarter
// of its stroke in from the ends of its words on each line, never counting the space where a line wraps; an underline
// saved mid-redraw with a box far narrower than its stroke is drawn at its stroke's own size, not stretched to the
// window's edge.
// A mark saved for a highlight that wraps no text is hidden (shared-fix cause our-script:preserve-shapes, 2026-12-14).
// A shape keeps the size it was captured at (data-pv-tsw, data-pv-tsh) when a build step rewrote its style (row 173).
// Usage: node test-text-highlight-fit.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { SHAPES_SCRIPT } from './build.mjs';
const node = (shape, i, w, d, extra = '') => `<div class="TextShape-node" data-shape="${shape}" data-index="${i}" style="position:absolute;font-size:27px;width:${w}px;height:28px;left:0;top:0${extra}"><svg style="overflow:visible;width:100%;height:100%"><path d="${d}" style="stroke:pink;stroke-width:13.5px;fill:none"></path></svg></div>`;
const page = `<style>body{margin:0;font:27px/32px serif}.h{position:relative;width:300px;margin:20px}</style>
<div class="h" id="m" style="width:190px"><p>on <span class="sqsrte-text-highlight">Her Healing Hub</span></p>${node('marker', 0, 50, 'M 0,15.4 c 10,0 20,0 50,0')}${node('marker', 1, 179, 'M 0,15.4 c 40,0 80,0 179,0')}</div>
<div class="h" id="u" style="width:700px"><p><span class="sqsrte-text-highlight">Not sure what service</span></p>${node('underlineCurve', 0, 97.32, 'M 0,27.72 c 70,-0.77 140,-2.38 280,-3.08 c 140,-0.7 212.8,0 284,0.28', ';display:none')}</div>
<div class="h" id="s" style="width:700px"><p><span class="sqsrte-text-highlight">Speech Therapy</span></p>${node('underline', 0, 120, 'M0,25.2 L200,25.2', ';height:18px;display:none').replace('<div ', '<div data-pv-tsw="200" data-pv-tsh="28" ')}</div>
<div class="h" id="e" style="width:700px"><p>A heading <span class="sqsrte-text-highlight"></span>with an empty highlight</p>${node('marker', 0, 120, 'M 0,15.4 c 40,0 80,0 120,0')}</div>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
  await p.setContent(page + SHAPES_SCRIPT); await p.waitForTimeout(200);
  const r = await p.evaluate(() => {
    const sp = document.querySelector('#m span'), words = [], rg = document.createRange(), t = sp.firstChild, re = /\S+/g; let m;
    while ((m = re.exec(t.nodeValue))) { rg.setStart(t, m.index); rg.setEnd(t, m.index + m[0].length); words.push(rg.getBoundingClientRect()); }
    const byLine = []; for (const q of words) { const l = byLine.find((x) => Math.abs(x.top - q.top) < 2); if (l) { l.left = Math.min(l.left, q.left); l.right = Math.max(l.right, q.right); } else byLine.push({ top: q.top, left: q.left, right: q.right }); }
    const nodes = [...document.querySelectorAll('#m .TextShape-node')].map((n) => n.getBoundingClientRect());
    const u = document.querySelector('#u .TextShape-node svg');
    return { byLine, nodes: nodes.map((q) => ({ left: q.left, right: q.right })), uvb: u.getAttribute('viewBox'), uw: u.getBoundingClientRect().width, uspan: document.querySelector('#u span').getBoundingClientRect().width };
  });
  assert.equal(r.byLine.length, 2, 'the highlighted words wrap onto two lines');
  r.byLine.forEach((l, i) => {
    assert.ok(Math.abs(r.nodes[i].left - (l.left + 3.375)) < 0.6, `line ${i + 1} starts a quarter stroke in: ${r.nodes[i].left} vs ${l.left}`);
    assert.ok(Math.abs(r.nodes[i].right - (l.right - 3.375)) < 0.6, `line ${i + 1} ends a quarter stroke in, not past the wrap space: ${r.nodes[i].right} vs ${l.right}`);
  });
  assert.ok(/^0 0 56[0-9.]+ 28$/.test(r.uvb), `underline drawn at its stroke's own length (${r.uvb})`);
  // A shape whose style a build step saved back at another size (gap row 173) is still drawn from its captured size.
  assert.equal(await p.evaluate(() => document.querySelector('#s .TextShape-node svg').getAttribute('viewBox')), '0 0 200 28', 'captured size kept though the style was rewritten');
  // A highlight round no text draws nothing on the live page: its saved mark is hidden, not left where it was saved.
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#e .TextShape-node')).display), 'none', 'a mark saved for a highlight with no text is hidden');
  console.log('text highlight fit: ok');
} finally { await b.close(); }
