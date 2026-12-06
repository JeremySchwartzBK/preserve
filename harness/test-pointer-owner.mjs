// A pointer follower the site's own code still moves in the copy is left to that code (build.mjs POINTER_SCRIPT):
// Colour Brave's cursor plugin moves the dot's box to the pointer, and ours moved the dot inside it again, so the dot
// sat off the pointer (gap row 117, Dec 5). A follower nothing else moves is still moved by ours.
// Usage: node test-pointer-owner.mjs
import assert from 'node:assert/strict';
import { POINTER_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const c = { dx: -16, dy: -19, cur: 'none', cx: 0, cy: 0 };
const page = (owner) => `<!doctype html><html><head><style>#box{position:fixed;top:1px;left:1px;width:0;height:0;pointer-events:none}
.dot{position:absolute;top:0;left:0;width:32px;height:32px;transform:translate(-16px,-16px);pointer-events:none}.dot i{display:block;width:32px;height:32px;border-radius:50%;background:#000}</style></head>
<body style="margin:0;height:900px"><div id="box"><div class="dot" data-pv-pointer='${JSON.stringify(c)}'><i></i></div></div>
${owner ? `<script>document.onmousemove=function(e){var b=document.getElementById('box');b.style.top=e.clientY+'px';b.style.left=e.clientX+'px'}</script>` : ''}${POINTER_SCRIPT}</body></html>`;
const browser = await launch();
try {
  for (const owner of [true, false]) {
    const p = await browser.newPage({ viewport: { width: 1000, height: 800 } }); await p.setContent(page(owner));
    const off = [], vis = [];
    for (const [x, y] of [[300, 200], [700, 500], [150, 650]]) {
      await p.mouse.move(x, y, { steps: 4 }); await p.waitForTimeout(80);
      const r = await p.evaluate(() => { const b = document.querySelector('.dot i').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
      off.push(Math.round(Math.hypot(r[0] - x, r[1] - y))); vis.push(await p.evaluate(() => getComputedStyle(document.querySelector(".dot")).visibility));
    }
    assert.ok(off.every((d) => d <= 3), `${owner ? 'moved by the site’s code' : 'moved by ours'}: the dot stays on the pointer (off by ${off.join(', ')})`);
    assert.ok(vis.every((v) => v === 'visible'), `the dot shows (${vis.join(', ')})`);
    await p.close();
  }
  console.log('pointer follower the site moves: ok');
} finally { await browser.close(); }
