// Will Myers' mega menu panels follow the window: as wide as the page's client area and, while open, as tall as the
// open panel's section at the current width. The capture froze both at 1440 wide (Field Theory's Shop menu, Jeremy's
// review 2026-11-30). Usage: node test-megamenu.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { MEGAMENU_SCRIPT } from './build.mjs';

const html = `<!doctype html><style>body{margin:0}.mega-menu-wrapper{height:530px;overflow:hidden}.mega-menu-item{width:1440px;height:530px;overflow-x:auto}
section{width:100vw;box-sizing:border-box;padding:20px}.col{float:left;width:33vw;height:20vw;background:#ccc}</style>
<div class="wm-mega-menu"><div class="mega-menu-wrapper"><div class="mega-menu-item" style="width:1440px"><section><div class="col"></div><div style="clear:both"></div></section></div></div></div>
<div style="height:3000px"></div>${MEGAMENU_SCRIPT}`;
const b = await launch();
for (const w of [1024, 1728]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  await p.setContent(html); await p.waitForTimeout(200);
  const cw = await p.evaluate(() => document.documentElement.clientWidth);
  assert.equal(await p.evaluate(() => document.querySelector('.mega-menu-item').getBoundingClientRect().width), cw, `${w}: panel as wide as the page`);
  await p.evaluate(() => { document.querySelector('.wm-mega-menu').classList.add('open'); document.querySelector('.mega-menu-item').classList.add('active'); });
  await p.waitForTimeout(200);
  const [hh, sh] = await p.evaluate(() => [document.querySelector('.mega-menu-wrapper').getBoundingClientRect().height, Math.round(document.querySelector('section').getBoundingClientRect().height)]);
  assert.equal(hh, sh, `${w}: open panel as tall as its section`);
  await p.close();
}
await b.close();
console.log('megamenu: ok');
process.exit(0);
