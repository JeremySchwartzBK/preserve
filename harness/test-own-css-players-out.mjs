// The two photos that judge our own stylesheet leave out a player that our own script starts by itself in a frame
// (a muted Vimeo or YouTube film behind a first screen), keeping the still under it. The player is at another
// moment of its film in each photo: neit.io's photos differed over 3 to 16% of the page, another amount at each
// look, and the copy was held for a stylesheet that was right (Webflow clean test, 2026-12-26). Made-up page: a
// frame marked as such a player whose colour changes all the time. Usage: node test-own-css-players-out.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.box{position:relative;width:100%;height:600px;background:#345}.pad{height:900px}</style></head><body>
<div class="box"><iframe data-pv-runtime style="position:absolute;left:0;top:0;width:100%;height:100%;border:0" srcdoc="<body style='margin:0'><script>setInterval(function(){document.body.style.background='hsl('+Math.floor(Date.now()/150)%12*30+',80%,50%)'},50)</script>"></iframe></div>
<p>Words under the film</p><div class="pad"></div>
</body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvplayer-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  return ownCss(stage);
};
const r = await run();
if (process.env.SHOW) console.log(JSON.stringify(r).slice(0, 1500));
for (const [l, x] of Object.entries(r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.ok((x.diffPct ?? x.diff ?? 0) < 0.5, `${l}: the photos agree with the player left out (${JSON.stringify(x).slice(0, 200)})`); }
const was = await run('ownCssPlayersOut');
assert.ok(Object.values(was.layouts).some((x) => (x.diffPct || 0) > 5), `without the rule the player alone makes the photos differ (${Object.values(was.layouts).map((x) => x.diffPct)})`);
console.log('own css players out: ok');
process.exit(0);
