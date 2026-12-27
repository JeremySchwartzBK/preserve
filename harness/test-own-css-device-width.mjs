// A rule the site switches by the screen's width under its old name (min-device-width: 370px). In a phone's browser
// that is the window's width, so the rule switches as one under min-width does, but it was not seen as a switch:
// 360 to 373 were read as one range and took the look above 370, and Yellowbox's sale labels sat 3 px higher in the
// copy than on the live store below 370 (5.4% of the page at 360, copy held; Shopify working set, 2026-12-25).
// Made-up page: a tall block pulled up 60 px from 370 on.
// Usage: node test-own-css-device-width.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { ownCss } = await import('./own-css.mjs');

const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font:16px sans-serif;background:#fff}.top{height:200px;background:#246}.sale{height:300px;background:#c33}
@media screen and (min-device-width: 370px) and (max-device-width: 1180px){.sale{margin-top:-60px !important}}</style></head><body>
<div class="top"></div><div class="sale"></div><p>Words under the block</p></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvdevw-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  return (await ownCss(stage)).layouts.mobile;
};
const on = await run();
assert.ok(!on.error, `mobile: ${on.error}`);
assert.ok(on.widths.some((w) => /^370-/.test(w)), `370 is a switch: ${JSON.stringify(on.widths)}`);
assert.ok((on.widthDiffPct?.['360'] ?? 0) < 0.5, `and the narrow phone looks as the site does there: ${JSON.stringify(on.widthDiffPct)}`);
const off = await run('deviceWidthSwitch');
assert.ok(!off.widths.some((w) => /^370-/.test(w)), `the rule off: not seen as a switch, as before: ${JSON.stringify(off.widths)}`);
delete process.env.PRESERVE_OFF;
console.log('own css device width: ok');
process.exit(0);
