// A setting written by direction (padding-inline) that a later, more specific "padding" overrules is dead, and must
// not come back at another width. Hikeep's theme gives every page-width box "padding-inline: var(--page-padding)",
// its Deals banner's own rule then says "padding: 0 12.5px", and from 1536 px up the variable grows with the window.
// Our stylesheet wrote both at rest and, in the wide rule, only the dead one, after the live one: the banner stood
// 960 px wide in a 1920 px window where the live store's is 1375 (own-stylesheet-mismatch 1.9% at 1920, copy held;
// Shopify working set, 2026-12-26).
// Made-up page: a dark banner in a 1400 px frame with the same three rules.
// Usage: node test-own-css-sides-over-logical.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { ownCss } = await import('./own-css.mjs');

const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>:root{--pp:3rem}@media (min-width:1536px){:root{--pp:max(3rem, calc(50vw - 500px))}}
body{margin:0;font:16px sans-serif;background:#fff}.frame{max-width:1400px;margin:0 auto;padding-inline:var(--pp);box-sizing:border-box}
.deals .frame{padding:0 12px}.banner{height:500px;background:#123}</style></head><body>
<section class="deals"><div class="frame"><div class="banner"></div></div></section><p>Words under the banner</p></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsides-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const r = (await ownCss(stage)).layouts.desktop;
  return { r, css: /<style id="pv-css">([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8'))?.[1] || '' };
};
const on = await run();
assert.ok(!on.r.error, `desktop: ${on.r.error}`);
assert.ok((on.r.widthDiffPct?.['1920'] ?? 0) < 0.5, `the banner is as wide as the site's in a wide window: ${JSON.stringify(on.r.widthDiffPct)}`);
assert.ok(!/padding-inline/.test(on.css), 'the overruled setting is not written at all');
const off = await run('sidesOverLogical');
assert.ok((off.r.widthDiffPct?.['1920'] ?? 0) > 2, `the rule off: narrower in a wide window, as before: ${JSON.stringify(off.r.widthDiffPct)}`);
delete process.env.PRESERVE_OFF;
console.log('own css sides over logical: ok');
process.exit(0);
