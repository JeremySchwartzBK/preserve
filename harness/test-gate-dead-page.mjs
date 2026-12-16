// A copy whose page takes no clicks is held (check.mjs deadControls, gate.mjs pageTakesNoClicks). A site's full-page
// window marks the page behind it "inert" while it is open; with the window dropped and the mark left, nothing on the
// page can be pressed and no other check noticed (gap row 210). Made-up pages only.
// Usage: node test-gate-dead-page.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { deadControls } from './check.mjs';
import { pageTakesNoClicks } from './gate.mjs';

const links = '<nav><a href="/a">One</a> <a href="/b">Two</a> <button>Menu</button></nav><p style="height:900px">Words</p><a href="/c">Three</a>';
const pages = {
  alive: `<main>${links}</main>`,
  dead: `<main inert>${links}</main>`,
  // The window is still there: the page behind it is meant to be out of reach.
  windowOpen: `<main inert>${links}</main><div style="position:fixed;inset:10%;background:#fff"><button>Close</button></div>`,
  bodyOff: `<style>body{pointer-events:none}</style><main>${links}</main>`,
  // A closed menu's links let the pointer through by design; the rest of the page works.
  closedMenu: `<main>${links}<div style="pointer-events:none;opacity:0">${links}${links}</div></main>`,
  few: '<main inert><a href="/a">One</a></main>',
};
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const out = {};
  for (const [k, body] of Object.entries(pages)) {
    await page.setContent(`<!doctype html><body style="margin:0">${body}`);
    out[k] = await page.evaluate(deadControls);
  }
  assert.equal(out.dead.controls, 4); assert.equal(out.dead.dead, 4);
  assert.equal(pageTakesNoClicks(out.alive), false, 'a working page passes');
  assert.equal(pageTakesNoClicks(out.dead), true, 'a page left inert is held');
  assert.equal(pageTakesNoClicks(out.windowOpen), false, 'an open window over an inert page is the page as it stands');
  assert.equal(pageTakesNoClicks(out.bodyOff), true, 'so is a whole page that lets the pointer through');
  assert.equal(pageTakesNoClicks(out.closedMenu), false, 'a closed menu is not a dead page');
  assert.equal(pageTakesNoClicks(out.few), false, 'too few controls to judge');
  assert.equal(pageTakesNoClicks(null), false);
  console.log('ok');
} finally { await browser.close(); }
process.exit(0);
