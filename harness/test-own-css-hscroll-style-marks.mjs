// A header whose scrolled look is styles the copy's own script writes as the page scrolls (data-pv-hscroll marks that
// start with "~", build.mjs) has no scrolled look for our own stylesheet to carry, so own-css.mjs does not test one.
// Each mark used to be put on as if it were a class name: that changed nothing, and whatever else moved on the page
// meanwhile was read as a change our stylesheet failed to make. cybercrestcompliance.com's phone page was held for
// "1 header-scroll-class change not reproduced" (fourth Webflow clean test, 2026-12-26). A header with a class mark
// is still tested. PRESERVE_OFF=hscrollStyleMarks. Usage: node test-own-css-hscroll-style-marks.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const page = (marks) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
header{position:fixed;top:0;left:0;right:0;height:60px;background:#eee}header.solid{background:#123}.pad{height:1800px}</style></head><body>
<header data-pv-hscroll='${JSON.stringify(marks)}'>Site</header><p style="margin-top:80px">Words on the page</p><div class="pad"></div>
</body></html>`;
const run = async (marks, off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvhs-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page(marks));
  return ownCss(stage);
};
const STYLE = [['~background-color=rgba(4, 4, 16, 0.6)', 85], ['~backdrop-filter=blur(10px)', 85]];
const a = await run(STYLE);
for (const [l, x] of Object.entries(a.layouts)) { assert.ok(!x.error, `${l}: ${x.error}`); assert.ok(!(x.states || {})['header-scroll-class'], `${l}: style marks alone give no scrolled look to test (${JSON.stringify(x.states)})`); }
const b = await run([['solid', 85], ...STYLE]);
for (const [l, x] of Object.entries(b.layouts)) { const st = (x.states || {})['header-scroll-class']; assert.ok(st && st.rules >= 1 && !st.orphans, `${l}: a class mark is still tested and carried (${JSON.stringify(x.states)})`); }
const c = await run(STYLE, 'hscrollStyleMarks');
assert.ok(Object.values(c.layouts).every((x) => (x.states || {})['header-scroll-class']), 'switched off: the look is tested as before');
console.log('own css, header style marks: ok');
process.exit(0);
