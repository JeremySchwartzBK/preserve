// A page that loads itself again whenever its window changes width (a snippet site builders paste in so their own
// code starts afresh) left in the middle of the own-styles step: its looks at other widths ended with "Execution
// context was destroyed", no styles of ours were written, and the copy was held for keeping the site's own
// (greaterstudio.com and capitalgroupdc.com, Webflow, 2026-12-23). Once loaded, the step's pages stay where they are.
// PRESERVE_OFF=ownCssStay
// Usage: node test-own-css-reload-on-resize.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ownCss } from './own-css.mjs';

const page = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#fff}
.hero{height:300px;background:#246;color:#fff} .cols{display:flex} .cols div{flex:1;height:120px;background:#eee;margin:8px}
@media (max-width:800px){.cols{display:block}.hero{height:200px}}</style></head><body>
<div class="hero">Hero</div><div class="cols"><div>One</div><div>Two</div><div>Three</div></div>
<script>
document.addEventListener("DOMContentLoaded", () => {
  let lastWidth = window.innerWidth; let resizeTimer;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; location.reload(); } }, 30); });
});
</script></body></html>`;
const run = async (off) => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvocr-')); fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  if (off) process.env.PRESERVE_OFF = 'ownCssStay'; else delete process.env.PRESERVE_OFF;
  const r = await ownCss(stage).catch((e) => ({ layouts: { desktop: { error: String(e.message) } } }));
  const html = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
  fs.rmSync(stage, { recursive: true, force: true });
  return { r, own: /<style id="pv-css">/.test(html) };
};
const on = await run(false);
for (const [l, x] of Object.entries(on.r.layouts)) assert.ok(!x.error, `${l}: ${x.error}`);
assert.ok(on.own, 'the copy carries our own styles');
assert.equal(on.r.layouts.desktop.diffPct, 0, 'and looks as it did: ' + on.r.layouts.desktop.diffPct);
const off = await run(true);
assert.ok(Object.values(off.r.layouts).some((x) => x.error), 'with the switch off the step fails as it did (the test sees the difference): ' + JSON.stringify(off.r.layouts).slice(0, 300));
delete process.env.PRESERVE_OFF;
console.log('ok: the own-styles step holds a page that reloads itself on resize');
process.exit(0);
