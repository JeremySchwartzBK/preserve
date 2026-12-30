// The resize check allows on top what the live page itself moves between two openings: Minaa B.'s section under the
// portrait settles 7 lines apart from one load to the next on the live page, and the copy's fresh and resized pictures
// differed the same way (2.2% against 2% allowed; 58-site run m6, 2026-11-29). A copy that breaks on resize while the
// live page stays put is still caught. Usage: node test-resize-live-varies.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { resizeCheck } from './resize.mjs';

const body = (gap) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:22px/1.5 sans-serif;background:#fef6e8}
section{padding:40px;border-bottom:8px solid #e3f7ec}</style><section><h1>Portrait</h1><div style="height:600px;background:#876"></div></section>
<div id="gap" style="height:${gap}px"></div>${'<section><p>Through keynotes, lectures and community conversations, sharing how we form connections. Book now.</p></section>'.repeat(12)}`;
// The copy's spacer depends on the window it was opened in (so fresh and resized differ); the live page's on the load.
const copyPage = body(0).replace('<div id="gap" style="height:0px"></div>', '<div id="gap"></div><script>gap.style.height=(innerWidth>1100?100:0)+"px"</script>');
let loads = 0;
const mk = (liveVaries) => http.createServer((q, s) => {
  s.setHeader('content-type', 'text/html');
  if (q.url.startsWith('/live')) return s.end(body(liveVaries ? (loads++ % 2 ? 100 : 0) : 0));
  s.end(copyPage);
});
const run = async (liveVaries) => {
  const srv = mk(liveVaries); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); loads = 0;
  const base = `http://127.0.0.1:${srv.address().port}`;
  const r = (await resizeCheck(`${base}/live`, `${base}/c`, fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rlv-')), { widths: { desktop: [1024] } })).desktop[0];
  srv.close(); assert.ok(!r.error, r.error); return r;
};
const varies = await run(true);
assert.ok(varies.resized.pct > 2, `the copy moves on resize: ${varies.resized.pct}%`);
assert.ok(varies.resized.pct <= 2 + varies.liveNoise.resized.pct, `as much as the live page moves by itself: ${varies.resized.pct}% vs ${varies.liveNoise.resized.pct}%`);
const steady = await run(false);
assert.ok(steady.resized.pct > 2 + steady.liveNoise.resized.pct, `a steady live page still catches it: ${steady.resized.pct}% vs ${steady.liveNoise.resized.pct}%`);
// One bad photo of the resized copy does not count: opened and resized once more, the two are the same.
let copies = 0; const once = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(body(q.url.startsWith('/c') && ++copies === 3 ? 100 : 0)); });
await new Promise((r) => once.listen(0, '127.0.0.1', r)); const ob = `http://127.0.0.1:${once.address().port}`;
const bad = (await resizeCheck(`${ob}/live`, `${ob}/c`, fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rlv-')), { widths: { desktop: [1024] } })).desktop[0]; once.close();
assert.ok(bad.resizedFirst > 2 && bad.resized.pct < 0.5, `looked at again: ${bad.resizedFirst}% then ${bad.resized.pct}%`);
console.log('resize live varies: ok');
process.exit(0);
