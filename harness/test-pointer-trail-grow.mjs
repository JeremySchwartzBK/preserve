// A pointer circle the site moves by its transform, with a short transition on it so the circle trails the pointer,
// and which doubles and gains a line over links by its inline style: no class changes, its box stays the same size
// (Capital Group's #cursor-path, a Wolf and Whale build, 2026-12-23). The copy's stand-in stuck to the pointer
// rigidly and never grew. The capture now notes the trail (the transition on the property the site moves it by) and
// the growth and border over a link; the stand-in plays them. With PRESERVE_OFF=pointerLagLook nothing of this is
// noted and the stand-in behaves as before. Made-up page. Usage: node test-pointer-trail-grow.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

process.env.PRESERVE_PLATFORM = 'webflow'; process.env.PRESERVE_PLATFORMS = 'webflow';
const { pointerFollowers } = await import('./capture.mjs');
const { POINTER_SCRIPT } = await import('./build.mjs');

const html = `<!doctype html><html><head><style>body{margin:0;height:2000px}#ring{position:fixed;left:0;top:0;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:rgba(0,0,0,.2);border:0 solid #c00;pointer-events:none;transition:transform .2s linear;z-index:9}
a{position:absolute;left:500px;top:120px;width:260px;height:60px;display:block;background:#dde}</style></head>
<body><a id="l" href="#x">a link</a><p style="position:absolute;top:400px;left:80px">plain text</p><div id="ring"></div>
<script>addEventListener('mousemove', function (e) { var r = document.getElementById('ring'), o = e.target.closest && e.target.closest('a');
  r.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)' + (o ? ' scale(2)' : ''); r.style.borderWidth = o ? '1px' : '0px'; });</script></body></html>`;
const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'pointerLagLook'; else delete process.env.PRESERVE_OFF;
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const p = await ctx.newPage(); await p.setContent(html);
    const found = await pointerFollowers(p);
    const cfg = JSON.parse(await p.evaluate(() => document.getElementById('ring').getAttribute('data-pv-pointer')));
    const saved = (await p.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', POINTER_SCRIPT + '</body>');
    await p.close();
    const c = await ctx.newPage(); await c.setContent(saved);
    const at = () => c.evaluate(() => { const r = document.getElementById('ring').getBoundingClientRect(), cs = getComputedStyle(document.getElementById('ring')); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, b: cs.borderTopWidth }; });
    await c.mouse.move(100, 500); await c.waitForTimeout(500); await c.mouse.move(120, 520); await c.waitForTimeout(500);
    const rest = await at();
    await c.mouse.move(520, 520); const soon = await at(); await c.waitForTimeout(500); const later = await at();
    await c.mouse.move(600, 150, { steps: 4 }); await c.waitForTimeout(600); const over = await at();
    await c.mouse.move(120, 520, { steps: 4 }); await c.waitForTimeout(600); const back = await at();
    await ctx.close();
    return { found, cfg, rest, soon, later, over, back };
  };
  const on = await run(false);
  assert.deepEqual(on.cfg.lag, [0.2, 'linear'], 'the trail is noted: ' + JSON.stringify(on.cfg));
  assert.equal(on.cfg.hov && on.cfg.hov.sc, 2, 'so is its doubling over a link');
  assert.ok(on.cfg.hov.bd && /^0px/.test(on.cfg.hov.bd[0]) && /^1px/.test(on.cfg.hov.bd[1]), 'and its line: ' + JSON.stringify(on.cfg.hov.bd));
  assert.ok(Math.abs(on.rest.x - 120) < 2 && Math.abs(on.rest.y - 520) < 2, 'at rest the ring sits on the pointer: ' + JSON.stringify(on.rest));
  assert.ok(on.soon.x < 320, 'just after a quick move it is still on its way: ' + on.soon.x);
  assert.ok(Math.abs(on.later.x - 520) < 2, 'and it arrives: ' + on.later.x);
  assert.ok(Math.abs(on.over.w - 82) < 3 && on.over.b === '1px', 'over the link it stands twice as large with its line: ' + JSON.stringify(on.over));
  assert.ok(Math.abs(on.over.x - 600) < 2 && Math.abs(on.over.y - 150) < 2, 'still centred on the pointer: ' + JSON.stringify(on.over));
  assert.ok(Math.abs(on.back.w - 40) < 2 && on.back.b === '0px' && Math.abs(on.back.x - 120) < 2, 'and back to its plain look after: ' + JSON.stringify(on.back));
  const off = await run(true);
  assert.equal(off.cfg.lag, undefined, 'with the rule off no trail is noted'); assert.equal(off.cfg.hov, undefined, 'nor a look over links');
  assert.ok(Math.abs(off.soon.x - 520) < 2, 'and the ring sticks to the pointer as before: ' + off.soon.x);
  assert.ok(Math.abs(off.over.w - 40) < 2, 'without growing');
  console.log('ok: a pointer circle trails the pointer and grows over links as on the live page');
} finally { await browser.close(); }
process.exit(0);
