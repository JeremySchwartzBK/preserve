// Will Myers' mega menu in its "inset" layout (Ontario Lacrosse, Jeremy 2026-12-10): the panel is narrower than the page
// (1,324.8 of 1,440, a 4% margin each side) and its box sits that margin in. At the capture width the copy keeps that
// width, so the buttons inside stay where they were, not pushed right; at other widths it keeps the same margins. The
// small arrow shows under the open menu's name. A full-width menu still spans the page (test-megamenu.mjs).
// Usage: node test-megamenu-inset.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { MEGAMENU_SCRIPT } from './build.mjs';

const html = `<!doctype html><style>html{overflow-y:scroll}body{margin:0}::-webkit-scrollbar{width:0}nav a{display:inline-block;margin:0 30px}
.wm-mega-menu{position:absolute;top:80px;left:0;width:100%}.mega-menu-wrapper{overflow:hidden}.mega-menu-absolute{display:flex}.mega-menu-item{flex:none}
.mega-menu-arrow{position:absolute;width:10px;height:10px;top:75px}section{height:300px}</style>
<nav><a href="/a" aria-controls="r0">About</a><a href="/b" aria-controls="r1">For Players</a></nav>
<div class="wm-mega-menu" data-layout="inset"><div class="mega-menu-arrow" style="left: 400px; top: 75px; opacity: 0;"></div>
<div class="mega-menu-wrapper" style="width: 1324.8px; transform: translateX(57.6px);"><div class="mega-menu-absolute">
<div class="mega-menu-item" id="r0" style="width: 1324.8px;"><section></section></div><div class="mega-menu-item" id="r1" style="width: 1324.8px;"><section></section></div>
</div></div></div><div style="height:3000px"></div>${MEGAMENU_SCRIPT}`;
const b = await launch();
try {
  for (const w of [1440, 1024]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } });
    await p.setContent(html); await p.waitForTimeout(200);
    const r = await p.evaluate(() => { const i = document.querySelector('.mega-menu-item').getBoundingClientRect(), x = document.querySelector('.mega-menu-wrapper').getBoundingClientRect(); return { iw: i.width, xl: x.left, xw: x.width }; });
    const want = w * 0.92;
    assert.ok(Math.abs(r.iw - want) < 0.6, `${w}: panel ${r.iw} wide, want ${want}`);
    assert.ok(Math.abs(r.xw - want) < 0.6 && Math.abs(r.xl - w * 0.04) < 0.6, `${w}: box ${r.xw} wide at ${r.xl}, want ${want} at ${w * 0.04}`);
    await p.evaluate(() => { document.querySelector('.wm-mega-menu').classList.add('open'); document.getElementById('r1').classList.add('active'); });
    await p.waitForTimeout(300);
    const a = await p.evaluate(() => { const l = document.querySelector('[aria-controls=r1]').getBoundingClientRect(), q = document.querySelector('.mega-menu-arrow'); const ar = q.getBoundingClientRect(); return { lc: l.left + l.width / 2, ac: ar.left + ar.width / 2, op: getComputedStyle(q).opacity }; });
    assert.ok(Math.abs(a.lc - a.ac) < 1, `${w}: arrow under the open menu's name (${a.ac} vs ${a.lc})`);
    assert.equal(a.op, '1', `${w}: arrow shown`);
    await p.close();
  }
  console.log('megamenu inset: ok');
} finally { await b.close(); }
