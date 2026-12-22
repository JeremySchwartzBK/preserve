// An animation that gives a property one value per background layer: a link underline drawn as two stripes, each
// sliding in to its own side. Our own keyframes are written from what a test box shows, and a test box with one
// background layer shows one value, so both stripes ended on the same side and the underline covered half the word.
// Such a motion now keeps the page's own keyframes; a plain one is still written by us.
// Usage: node test-own-motion-layers.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ownMotions } from './own-forms.mjs';
import { ownCss } from './own-css.mjs';
import { serve } from './gate.mjs';

const KF = {
  stripesIn: '@keyframes stripesIn { 0% { background-position: -200% bottom, -100% bottom; } 100% { background-position: 0% bottom, 100% bottom; } }',
  fadeUp: '@keyframes fadeUp { 0% { opacity: 0; transform: translateY(20px); } 100% { opacity: 1; transform: translateY(0px); } }',
};
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 800, height: 400 } });
  await p.setContent(`<!doctype html><style>${Object.values(KF).join('\n')}
a{display:inline-block;width:200px;height:30px;background-repeat:no-repeat;background-image:linear-gradient(red,red),linear-gradient(red,red);background-size:50% 2px,50% 2px;background-position:0% bottom,100% bottom}</style><a id="w">WORD</a>`);
  let n = 0; const m = await ownMotions(p, KF, () => 'k' + n++);
  assert.ok(m.report.kept.some((x) => /^stripesIn: .*per layer/.test(x)), `the layered motion keeps the page's words: ${JSON.stringify(m.report)}`);
  assert.ok(m.report.ours.some((x) => /^fadeUp/.test(x)), `a plain motion is still written by us: ${JSON.stringify(m.report)}`);
  // Played to its end on the link, each stripe sits on its own side: red at both ends of the underline.
  await p.addStyleTag({ content: m.css });
  const end = await p.evaluate((name) => { const e = document.getElementById('w'); e.style.animation = `${name} 1s linear -1s 1 both paused`; return getComputedStyle(e).backgroundPosition; }, m.rename.stripesIn);
  assert.equal(end.replace(/\s+/g, ' '), '0% 100%, 100% 100%', `each stripe ends on its own side: ${end}`);
  // The whole way: a made-up page through our own stylesheet step, then loaded as the copy would be.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlay-'));
  fs.mkdirSync(path.join(stage, 'a'));
  const doc = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}${KF.stripesIn}
h2 a{display:inline-block;color:#000;text-decoration:none;background-repeat:no-repeat;background-image:linear-gradient(currentColor,currentColor),linear-gradient(currentColor,currentColor);background-size:50% 2px,50% 2px;background-position:0% bottom,100% bottom;animation:stripesIn .3s linear both}</style></head><body><h2><a id="w" href="#">BUSINESS</a></h2></body></html>`;
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), doc);
  const r = await ownCss(stage);
  for (const [l, x] of Object.entries(r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
  const srv = await serve(stage);
  try {
    const q = await browser.newPage({ viewport: { width: 800, height: 400 } });
    await q.goto(`http://127.0.0.1:${srv.address().port}/desktop.html`, { waitUntil: 'load' }); await q.waitForTimeout(900);
    // The underline's ink under the word's left half and under its right half.
    const ink = await q.evaluate(() => { const e = document.getElementById('w'), b = e.getBoundingClientRect(), cs = getComputedStyle(e); return { pos: cs.backgroundPosition, w: b.width }; });
    assert.equal(ink.pos.replace(/\s+/g, ' '), '0% 100%, 100% 100%', `in the finished copy each stripe ends on its own side: ${ink.pos}`);
    await q.close();
  } finally { srv.close(); }
  console.log('own motion layers: ok');
} finally { await browser.close(); }
process.exit(0);
