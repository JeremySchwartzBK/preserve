// The two photos that judge our own stylesheet are taken taller than the window, and the browser tells the page its
// window changed as each is taken. Under the site's stylesheet an entrance can start over on that message where
// under ours it does not: Dash Brand's pictures (a one-second wipe) were empty boxes in the first photo and shown in
// the second, 6.45% of the page, and a copy that was right was held (Shopify held-back stores, 2026-12-23). On other
// platforms the photos are now taken as the check takes its own, with such an entrance at its end. Made-up page: a
// card whose entrance is named differently in a very tall window, so the photo itself starts it again.
// Usage: node test-own-css-photo-resize.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { ownCss } = await import('./own-css.mjs');

const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
@keyframes in{from{opacity:0}to{opacity:1}}@keyframes in2{from{opacity:0}to{opacity:1}}
#card{width:90%;height:700px;margin:40px auto;background:#c00;animation:in 1.5s both}
@media (min-height:1800px){#card{animation-name:in2;animation-duration:8s}}
.pad{height:1900px}</style></head><body><div id="card"></div><p>Words under the card</p><div class="pad"></div></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvphoto-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  return ownCss(stage);
};
const r = await run();
if (process.env.SHOW) console.log(JSON.stringify(r).slice(0, 1500));
for (const [l, x] of Object.entries(r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.ok((x.diffPct ?? 0) < 0.5, `${l}: the photos agree with the entrance at its end (${JSON.stringify(x).slice(0, 200)})`); }
// Both rules off: an entrance that has ended is also kept ended in these photos (ownCssEndedStay), and either rule
// alone keeps this card shown.
const was = await run('ownCssPhotoResize,ownCssEndedStay');
assert.ok(Object.values(was.layouts).some((x) => (x.diffPct || 0) > 5), `without the rule the card starting over makes the photos differ (${Object.values(was.layouts).map((x) => x.diffPct)})`);
delete process.env.PRESERVE_OFF;
console.log('own css photo resize: ok');
process.exit(0);
