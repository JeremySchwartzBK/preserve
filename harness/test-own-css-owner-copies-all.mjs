// The same rule on a Squarespace site (own-css.mjs, PRESERVE_OFF=pzNotCopiedAll): copies the owner's kept code makes of
// parts of the page do not lend their look to the parts they were copied from. It was held back from Squarespace
// "until a site check"; a Squarespace site's own carousel (in a code block) makes its loop copies the same way, and
// the cards beside the middle one lost their own layer and shadow to their copies' (gap row 294, 2026-12-25). Five
// other saved Squarespace sites came out the same with it. The stand-in page is the one of
// test-own-css-owner-copies.mjs. Usage: node test-own-css-owner-copies-all.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
// No platform named: a Squarespace site.
delete process.env.PRESERVE_PLATFORM;
const { ownCss } = await import('./own-css.mjs');

const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.row{overflow:hidden;width:100%}.track{display:flex;width:max-content}
.tile{flex:0 0 auto;width:120px;height:120px;margin-right:16px;background:#c00}
@media (prefers-reduced-motion:reduce){.track{flex-wrap:wrap;width:100%}.copy{display:none!important}}
p{margin:20px}</style></head><body><h1>Logos</h1>
<div class="row"><div class="track"><div class="tile"></div><div class="tile"></div><div class="tile"></div><div class="tile"></div></div></div><p>Words under the strip</p>
<script data-pv-owner="0">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
var tr=document.querySelector('.track'),orig=[].slice.call(tr.children);
for(var c=0;c<3;c++)orig.forEach(function(n){var k=n.cloneNode(true);k.className+=' copy';tr.appendChild(k)});
}catch(e){}}</script>
</body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvcopies-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = await ownCss(stage);
  const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
  fs.rmSync(stage, { recursive: true, force: true });
  return { r, html };
};
const hidesAll = (html) => { const cls = (html.match(/<div class="tile ([^"]*)"/) || [, ''])[1].split(/\s+/); const m = /@media \(prefers-reduced-motion:reduce\)\{([\s\S]*?)\n\}/.exec(html); return !!m && cls.some((c) => new RegExp(`\\.${c}\\{[^}]*display:none`).test(m[1])); };
const on = await run();
for (const [l, x] of Object.entries(on.r.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.ok((x.diffPct ?? 0) < 0.5 && x.height[0] === x.height[1], `${l}: the photos agree (${JSON.stringify({ d: x.diffPct, h: x.height })})`); }
assert.ok(!hidesAll(on.html), 'the tiles themselves are not hidden for visitors who ask for less motion');
const was = await run('pzNotCopiedAll');
assert.ok(hidesAll(was.html), 'without the rule a copy lends its hidden look to the tile it was made from');
delete process.env.PRESERVE_OFF;
console.log('own css owner copies, every platform: ok');
process.exit(0);
