// The two photos that judge our own stylesheet (before and after it replaces the site's) leave films out, keeping
// their space. A film shows its first frame in one photo and nothing in the other, depending on how much of its file
// had arrived: Yellowbox Shoes' photos differed over 10% of the page, all of it films, and the copy was held for a
// stylesheet that was right (Shopify held-back stores, 2026-12-22). Made-up page: a film whose still changes colour
// all the time, so no two photos of it agree. Usage: node test-own-css-films-out.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
video{display:block;width:100%;height:600px;object-fit:cover;background:#888}.pad{height:900px}</style></head><body>
<video id="v" muted playsinline></video><p>Words under the film</p><div class="pad"></div>
<script>var v=document.getElementById('v');setInterval(function(){var c=Math.floor(Date.now()/150)%12*30;v.poster='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="hsl('+c+',80%,50%)"/></svg>')},50)</script>
</body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvfilm-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  return ownCss(stage);
};
const r = await run();
if (process.env.SHOW) console.log(JSON.stringify(r).slice(0, 1500));
for (const [l, x] of Object.entries(r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.ok((x.diffPct ?? x.diff ?? 0) < 0.5, `${l}: the photos agree with the film left out (${JSON.stringify(x).slice(0, 200)})`); }
const was = await run('ownCssFilmsOut');
assert.ok(Object.values(was.layouts).some((x) => (x.diffPct || 0) > 5), `without the rule the film alone makes the photos differ (${Object.values(was.layouts).map((x) => x.diffPct)})`);
console.log('own css films out: ok');
process.exit(0);
