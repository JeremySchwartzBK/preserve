// Rows that open as the mouse comes over them and push the rows below down (Merchantxporter's four "solutions" rows,
// Webflow working set, 2026-12-25). The recorder's pointer came to each row from above, crossed the row before it,
// that row opened and pushed the target out from under the pointer, and the row above's opening was saved as this
// row's doing: in the copy the third row opened the second and the fourth the third. The pointer now follows a part
// that has moved away from under it. PRESERVE_OFF=hoverLands
// Usage: node test-acts-hover-lands.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

// (The rows sit in the middle of a tall centred column, so one opening moves every other row, half its growth up or
// down: whichever side the pointer comes from, the row it crosses moves the target out from under it.)
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;min-height:3200px;display:flex;flex-direction:column;justify-content:center}
.row{margin:0 40px;border-top:1px solid #999;cursor:pointer}.head{height:140px;line-height:140px}.panel{height:0;overflow:hidden;opacity:0;transition:height .25s,opacity .25s;background:#cde}
.row.open .panel{height:170px;opacity:1}.row.moved{margin-top:240px}</style></head><body>
${[1].map((i) => `<div class="row" id="r${i}"><div class="head">Solution ${i}</div><div class="panel" id="p${i}">What solution ${i} is about, at some length.</div></div>`).join('')}
<script src="https://theme.test/site.js"></script></body></html>`;
// (The test's rows do the same in the plainest way: a row the pointer comes over first moves down out from under
// it, and opens once the pointer is over it where it now stands.)
const THEME = `document.addEventListener('DOMContentLoaded', function () { document.querySelectorAll('.row').forEach(function (r) {
  r.addEventListener('mouseenter', function () { if (r.classList.contains('moved')) r.classList.add('open'); else setTimeout(function () { r.classList.add('moved'); }, 60); });
  r.addEventListener('mouseleave', function () { if (r.classList.contains('open')) { r.classList.remove('open'); r.classList.remove('moved'); } }); }); });`;

const browser = await launch();
const record = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'hoverLands'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(600);
  const rec = await recordInteractions(page, 'desktop');
  // What was saved for the row: whether its opening is in it.
  const map = await page.evaluate(() => { const d = JSON.parse((document.getElementById('preserve-acts-data') || {}).textContent || '[]'); return { n: d.length, open: d.some((x) => /open/.test(JSON.stringify(x.ch || {}))) }; });
  await ctx.close(); return { rec, map };
};
try {
  const { rec, map } = await record(false);
  assert.ok(map.open && rec.hoverFollowed >= 1, 'the pointer follows the row and its opening is saved: ' + JSON.stringify(map) + ' ' + JSON.stringify(rec.states));
  const old = await record(true);
  assert.ok(!old.map.open, 'with the rule off the row is never seen open: ' + JSON.stringify(old.map));
  console.log('ok: a hover is saved for the part the pointer was sent to');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
