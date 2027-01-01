// A window that a press opens by restyling a layer already in the page, whose close control is a plain box the site
// named "close_modal" (a div with a drawn x, no label, not a button). The capture found the window to close on
// Escape, so nothing else was looked for, and on a phone, with no Escape key, the visitor was left under a window
// over the whole page (Capital Group's film window, 2026-12-23). The copy's player (build.mjs ACT_SCRIPT) now
// lets such a box close the window. A box so named outside the window, and the window's own content, do not.
// Made-up page. Usage: node test-acts-close-box.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

const acts = [{ k: 'c', t: ['b'], ch: { w: { s: { opacity: [null, '1'], 'pointer-events': [null, 'auto'] } } }, add: [], u: { esc: true } }];
const page0 = (off) => `<!doctype html><html><body style="margin:0;height:1500px"><div data-pv-at="b" id="b" style="position:absolute;left:20px;top:20px;width:120px;height:40px;background:#dd8;cursor:pointer">Watch</div>
<div class="close-banner" id="other" style="position:absolute;left:200px;top:20px;width:40px;height:40px;background:#8dd"></div>
<style>#w{opacity:0;pointer-events:none}</style><div id="w" data-pv-at="w" style="position:fixed;inset:0;background:#000;z-index:50"><div id="body" style="position:absolute;left:100px;top:100px;width:400px;height:200px;background:#335"></div>
<div class="close_modal" id="x" style="position:absolute;right:20px;top:20px;width:40px;height:40px"><div class="close_modal--icon"><svg width="40" height="40"><path d="M5 5L35 35M35 5L5 35" stroke="#fff"/></svg></div></div></div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify(acts)}</script>${off ? '<script>window.__pvNoShutBox=1</script>' : ''}${ACT_SCRIPT}</body></html>`;
const browser = await launch();
try {
  const run = async (off, change = (h) => h) => {
    const p = await browser.newPage({ viewport: { width: 800, height: 600 } }); await p.setContent(change(page0(off))); await p.waitForTimeout(300);
    const open = () => p.evaluate(() => getComputedStyle(document.getElementById('w')).opacity === '1');
    const out = [await open()];
    await p.mouse.click(80, 40); await p.waitForTimeout(400); out.push(await open());
    await p.mouse.click(300, 200); await p.waitForTimeout(400); out.push(await open());   // the window's own content
    await p.mouse.click(760, 40); await p.waitForTimeout(400); out.push(await open());    // the x, on its drawn lines' box
    await p.close(); return out;
  };
  assert.deepEqual(await run(false), [false, true, true, false], 'the press opens the window, a press on its content leaves it open, the box named as its close control closes it');
  assert.deepEqual(await run(true), [false, true, true, true], 'with the rule off the box does nothing, as before');
  // Named in one word, "closeMenu" (Rawls' phone menu, 2026-12-30).
  const one = (h) => h.replace('class="close_modal"', 'class="closeMenu scheme-2"').replace('class="close_modal--icon"', 'class="drawn"');
  assert.deepEqual(await run(false, one), [false, true, true, false], 'a box named in one word closes it too');
  assert.deepEqual(await run(false, (h) => one(h).replace('<script type', '<script>window.__pvNoShutOneWord=1</script><script type')), [false, true, true, true], 'and does nothing with that rule off');
  // Named by its label and a mark only (Homebred's phone menu, 2026-12-30).
  const mark = (h) => h.replace('class="close_modal"', 'aria-label="close" data-off-canvas--close=""').replace('class="close_modal--icon"', 'class="drawn"');
  assert.deepEqual(await run(false, mark), [false, true, true, false], 'a box that only its label names closes it too');
  assert.deepEqual(await run(false, (h) => mark(h).replace('<script type', '<script>window.__pvNoShutMark=1</script><script type')), [false, true, true, true], 'and does nothing with that rule off');
  console.log('ok: a plain box the site named as a window\'s close control closes it in the copy');
} finally { await browser.close(); }
process.exit(0);
