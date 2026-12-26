// A longhand that is !important in the wide layout and gone in the narrow one, under a shorthand both have: the
// narrow rule writes the shorthand again, and it has to carry the mark or the wide rule's longhand still wins. A sale
// label with margin:0 at every width and margin-top:-3px !important from 370 px up kept the -3 px under 370
// (Yellowbox, held by 5.5% of the page at 360 on every copy; Shopify round 5, 2026-12-26).
// Made-up page: a tall block pulled up 60 px from 370 on, its other margins kept.
// Usage: node test-own-css-again-important.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const { ownCss } = await import('./own-css.mjs');

const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font:16px sans-serif;background:#fff}.top{height:200px;background:#246}.sale{height:300px;background:#c33;margin:0;margin-left:40px}
@media (min-width: 370px){.sale{margin-top:-60px !important}}</style></head><body>
<div class="top"></div><div class="sale"></div><p>Words under the block</p></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvagi-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = (await ownCss(stage)).layouts.mobile;
  return { r, css: /<style id="pv-css">([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(stage, 'mobile.html'), 'utf8'))?.[1] || '' };
};
const on = await run();
assert.ok(!on.r.error, `mobile: ${on.r.error}`);
assert.ok((on.r.widthDiffPct?.['360'] ?? 0) < 0.5, `the narrow phone looks as the site does there: ${JSON.stringify(on.r.widthDiffPct)}`);
assert.ok(/max-width:369px\)\{[^@]*margin:0px0px0px40px!important/.test(on.css.replace(/\s+/g, '')), 'the margins written again carry the mark');
const off = await run('againImportant');
assert.ok((off.r.widthDiffPct?.['360'] ?? 0) > 2, `the rule off: the block stays pulled up, as before: ${JSON.stringify(off.r.widthDiffPct)}`);
delete process.env.PRESERVE_OFF;
console.log('own css again important: ok');
process.exit(0);
