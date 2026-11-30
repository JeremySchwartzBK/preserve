// A pointer follower takes the classes it took live over a link (build.mjs POINTER_SCRIPT, c.hov.add): Naughty Nancy's
// dot cursor gets "active" from the owner's code over links and buttons, and the owner's stylesheet doubles it
// (Jeremy 2026-11-30). Usage: node test-pointer-hover-class.mjs
import assert from 'node:assert/strict';
import { POINTER_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const c = { dx: 0, dy: 0, cur: 'none', cx: 8, cy: 8, hov: { w: '0px', h: '0px', bg: 'x', lw: '0px', lh: '0px', lbg: 'x', add: ['active'] } };
const html = `<!doctype html><html><head><style>.dot{position:fixed;top:0;left:0;pointer-events:none}.dot span{display:block;width:16px;height:16px;background:#000;transform:scale(1)}.dot.active span{transform:scale(2)}</style></head>
<body style="margin:0;height:900px"><a id="l" href="#" style="position:absolute;left:300px;top:300px;width:200px;height:40px;display:block">copywriting</a>
<span class="dot" data-pv-pointer='${JSON.stringify(c)}'><span></span></span>${POINTER_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 1000, height: 800 } }); await p.setContent(html);
  const look = () => p.evaluate(() => { const d = document.querySelector('.dot'); return [d.classList.contains('active'), d.firstElementChild.getBoundingClientRect().width, d.style.width]; });
  await p.mouse.move(100, 600, { steps: 3 }); const rest = await look();
  await p.mouse.move(400, 320, { steps: 3 }); const over = await look();
  await p.mouse.move(100, 600, { steps: 3 }); const back = await look();
  assert.deepEqual([rest[0], over[0], back[0]], [false, true, false], 'the class comes over the link and goes after');
  assert.ok(over[1] > rest[1] * 1.8, `the dot doubles over the link (${rest[1]} -> ${over[1]})`);
  assert.equal(over[2], '', 'its size is left to its own rules when only a class changed live');
  console.log('pointer hover class: ok');
} finally { await browser.close(); }
