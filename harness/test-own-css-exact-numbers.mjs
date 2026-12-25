// A size that scales with the window keeps its digits in our stylesheet. cim.io (Webflow, 2026-12-22) sets its root
// size as calc(0.5000000000000001rem + 0.5208333333333333vw) and sizes everything in rem. The browser writes a rule's
// numbers back with six digits (0.520833vw) and our own form of the formula kept four (0.5208vw): the root came out
// 15.4995px for 15.5px, a few boxes rounded a pixel shorter, the page was 4px shorter over 14,000 and 2.8% of it read
// as different from the site's own styles, the copy's only hold. Read as numbers and written with ten places, the
// formula gives the same root size to the browser's last digit, and a plain long number (.9032258064516129rem) keeps
// its digits too. With PRESERVE_OFF=exactNumbers the numbers come as the browser writes them.
// Usage: node test-own-css-exact-numbers.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { ownCss } from './own-css.mjs';

const page = `<!doctype html><html><head><style>
html{font-size:calc(0.5000000000000001rem + 0.5208333333333333vw)}
body{margin:0;font-family:sans-serif;background:#fff}
h1{font-size:3.096774193548387rem;margin:0 0 1rem}
.card{font-size:.9032258064516129rem;padding:2rem;margin-bottom:1.5rem;background:#dde;width:min(60rem, calc(100vw - 4.123456789rem))}
.plain{padding:12px;font-size:1.25rem}
</style></head><body>
<h1>Scaled</h1>${'<div class="card">A card whose every length is in rem, so the root size reaches all of it.</div>'.repeat(12)}<p class="plain">Plain</p>
</body></html>`;
const build = async () => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocx-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = await ownCss(stage);
  const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
  return { r, css: (html.match(/<style id="pv-css">([\s\S]*?)<\/style>/) || [])[1] || '' };
};

if (process.env.PV_TEST_CHILD) {
  const { css } = await build();
  assert.ok(/0\.520833vw/.test(css) && !/0\.5208333333vw/.test(css), 'with the rule off, the browser\'s six digits: ' + (css.match(/font-size:calc[^;}]*/) || [])[0]);
  console.log('child ok'); process.exit(0);
}
const { r, css } = await build();
for (const [l, x] of Object.entries(r.layouts)) {
  assert.ok(!x.error, `${l}: ${x.error}`);
  assert.equal(x.diffPct, 0, `${l}: the two stylesheets look the same (${x.diffPct}%)`);
  assert.equal(x.height[0], x.height[1], `${l}: and the page is as tall`);
  for (const [w, d] of Object.entries(x.widthDiffPct || {})) assert.equal(d, 0, `${l} at ${w} wide: ${d}%`);
}
assert.ok(/font-size:calc\(0\.5208333333vw \+ 0\.5rem\)/.test(css), 'the root size keeps ten places: ' + (css.match(/font-size:calc[^;}]*/) || [])[0]);
assert.ok(/font-size:0?\.9032258064516129rem/.test(css), 'a long plain number keeps its digits: ' + (css.match(/font-size:0?\.9[^;}]*/) || [])[0]);
assert.ok(/font-size:3\.096774193548387rem/.test(css), (css.match(/font-size:3\.[^;}]*/) || [])[0]);
assert.ok(/4\.123456789rem/.test(css), 'inside min() too: ' + (css.match(/width:[^;}]*/) || [])[0]);
assert.ok(/padding:12px/.test(css) && /font-size:1\.25rem/.test(css), 'short numbers are as they were');
const child = spawnSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, PV_TEST_CHILD: '1', PRESERVE_OFF: 'exactNumbers' }, encoding: 'utf8' });
assert.equal(child.status, 0, 'with the rule off: ' + (child.stderr || '').slice(-400));
console.log('ok: sizes that scale with the window keep their digits in our stylesheet');
