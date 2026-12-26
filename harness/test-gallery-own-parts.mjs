// A gallery's player keeps to its own parts (build.mjs GALLERY_SCRIPT). Where one slide of a gallery was itself saved
// as a small gallery (homeup.nl's row of house cards: the row a drifting strip, and one card a strip of its picture
// and its heading; second Webflow clean test, 2026-12-26), the inner gallery's parts carry numbers from 0 too and took
// the places of the row's first two cards: those two never came by, and the first card's picture was moved as if it
// were a card. window.__pvNoOwnGi = as before. Made-up page. Usage: node test-gallery-own-parts.mjs
import assert from 'node:assert/strict';
import { GALLERY_SCRIPT } from './build.mjs';
import { launch } from './lib.mjs';

const inner = { id: 1, auto: 0, w: 465, strip: { sl: [0, 1], gap: 0, al: 's', x0: 0, pw: 465, by: 1, inf: true, cur: [0], max: 0, drift: 0, vh: 300 }, steps: [[['', '', '', 0], ['', '', '', 1]]] };
const slides = Array.from({ length: 6 }, (_, j) => `<li id="c${j}" data-pv-gi="${j}"${j === 0 ? ` data-pv-gal='${JSON.stringify(inner)}'` : ''} style="position:absolute;left:${j * 480}px;width:465px;height:300px;background:#${j % 2 ? 'c33' : '33c'}">${
  j === 0 ? '<div id="pic" data-pv-gi="0" style="height:200px;background:#393"></div><div id="head" data-pv-gi="1" style="height:100px">Card</div>' : ''}</li>`).join('');
const cfg = { id: 0, auto: 0, w: 1440, strip: { sl: [0, 1, 2, 3, 4, 5], gap: 15, al: 's', x0: 0, pw: 1440, by: 1, inf: true, cur: [0], max: 0, drift: 400, vh: 300 }, steps: [Array.from({ length: 6 }, () => ['', '', '', 0])] };
const html = (off) => `<!doctype html><html><body style="margin:0">${off ? '<script>window.__pvNoOwnGi=1</script>' : ''}<div id="row" data-pv-gal='${JSON.stringify(cfg)}'><div style="position:relative;overflow:hidden;height:300px"><ul style="margin:0;padding:0;list-style:none;position:relative">${slides}</ul></div></div>${GALLERY_SCRIPT}</body></html>`;
const browser = await launch();
const run = async (off) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  await p.setContent(html(off)); await p.waitForTimeout(400);
  // Over one round and a bit (2880 px at 400 px a second): which cards were seen inside the window, and how far the
  // first card's picture ever stood from its card.
  const seen = new Set(); let off0 = 0;
  for (let k = 0; k < 40; k++) {
    const s = await p.evaluate(() => { const o = []; for (let j = 0; j < 6; j++) { const r = document.getElementById('c' + j).getBoundingClientRect(); if (r.right > 0 && r.left < innerWidth) o.push(j); }
      return [o, Math.abs(document.getElementById('pic').getBoundingClientRect().left - document.getElementById('c0').getBoundingClientRect().left)]; });
    s[0].forEach((j) => seen.add(j)); off0 = Math.max(off0, s[1]); await p.waitForTimeout(200);
  }
  await p.close(); return { seen: [...seen].sort(), off0, errors };
};
try {
  const on = await run(false);
  assert.deepEqual(on.errors, [], 'the player runs without errors');
  assert.deepEqual(on.seen, [0, 1, 2, 3, 4, 5], 'every card of the row comes by: ' + JSON.stringify(on.seen));
  assert.ok(on.off0 < 1, 'the first card\'s picture stays in its card: ' + on.off0);
  const off = await run(true);
  assert.ok(off.seen.length < 6 || off.off0 > 1, 'switched off: the inner parts take the first cards\' places, as before: ' + JSON.stringify(off));
  console.log('gallery own parts: ok');
} finally { await browser.close(); }
process.exit(0);
