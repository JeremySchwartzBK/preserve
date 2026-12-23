// The other-widths check opens each width four times (the live page twice, the copy, the copy resized). Two at a time,
// one of the live page beside one of the copy, it takes about half as long (2026-12-23). The owner's site still gets
// one visitor at a time, in the same order (the two live pictures an opening apart, so what the live page moves between
// loads is still seen and allowed), the result is the same as one after the other, and each opening is timed under its
// own name. With PRESERVE_OFF=widthsTogether, or without a per-opening clock, they run one after the other as before.
// Usage: node test-resize-together.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { resizeCheck } from './resize.mjs';

const body = (gap) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:22px/1.5 sans-serif;background:#fef6e8}
section{padding:40px;border-bottom:8px solid #e3f7ec}</style><section><h1>Portrait</h1><div style="height:600px;background:#876"></div></section>
<div id="gap" style="height:${gap}px"></div>${'<section><p>Through keynotes, lectures and community conversations, sharing how we form connections. Book now.</p></section>'.repeat(12)}`;
// The copy's spacer depends on the window it was opened in (fresh and resized differ); the live page's on the load.
const copyPage = body(0).replace('<div id="gap" style="height:0px"></div>', '<div id="gap"></div><script>gap.style.height=(innerWidth>1100?100:0)+"px"</script>');
let loads = 0, open = 0, most = 0;
const srv = http.createServer((q, s) => {
  s.setHeader('content-type', 'text/html');
  if (!q.url.startsWith('/live')) return s.end(copyPage);
  // Every live page takes a second to arrive, so two visits at once would be seen here.
  open++; most = Math.max(most, open); const page = body(loads++ % 2 ? 100 : 0);
  setTimeout(() => { open--; s.end(page); }, 1000);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const run = async (off, clock = true) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  loads = 0; most = 0; const parts = {};
  let at = Date.now(); const lap = (name) => { const now = Date.now(); if (name) parts[name] = (parts[name] || 0) + (now - at) / 1000; at = now; };
  const t0 = Date.now();
  const r = (await resizeCheck(`${base}/live`, `${base}/c`, fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rtg-')), { widths: { desktop: [1024] }, lap, ...(clock ? { addTime: (name, secs) => { parts[name] = (parts[name] || 0) + secs; } } : {}) })).desktop[0];
  lap(null); delete process.env.PRESERVE_OFF;
  assert.ok(!r.error, r.error);
  const four = ['live', 'live again', 'copy', 'copy resized'].map((n) => parts[`widths desktop 1024: ${n}`]);
  return { r, parts, four, wall: (Date.now() - t0) / 1000, most };
};
try {
  const now = await run();
  assert.ok(now.four.every((t) => t > 0), `each opening is timed under its own name: ${JSON.stringify(now.parts)}`);
  assert.equal(now.most, 1, 'the live site gets one visitor at a time');
  assert.ok(now.r.resized.pct > 2, `the copy moving on resize is seen: ${now.r.resized.pct}%`);
  assert.ok(now.r.liveNoise.resized.pct > 2 && now.r.resized.pct <= 2 + now.r.liveNoise.resized.pct, `and so is the live page moving between its two loads: ${now.r.liveNoise.resized.pct}%`);
  const sum = now.four.reduce((a, b) => a + b, 0), pairs = Math.max(now.four[0], now.four[3]) + Math.max(now.four[1], now.four[2]);
  assert.ok(pairs < sum * 0.75, `the openings overlap two by two: ${pairs.toFixed(1)} s for ${sum.toFixed(1)} s of openings`);
  const was = await run('widthsTogether');
  assert.ok(was.four.every((t) => t > 0), `one after the other, each still timed: ${JSON.stringify(was.parts)}`);
  for (const k of ['firstScreen', 'fullPage', 'resized']) assert.equal(was.r[k].pct, now.r[k].pct, `${k} reads the same either way`);
  assert.deepEqual(was.r.liveNoise, now.r.liveNoise, 'what the live page moves by itself reads the same either way');
  assert.deepEqual(Object.keys(was.r).sort(), Object.keys(now.r).sort(), 'the result has the same fields either way');
  const plain = await run(null, false);
  assert.ok(plain.four.every((t) => t > 0) && plain.r.resized.pct === now.r.resized.pct, 'without a per-opening clock it runs one after the other');
  console.log(`resize together: ok (${now.wall.toFixed(0)} s two at a time, ${was.wall.toFixed(0)} s one after the other)`);
} finally { srv.close(); }
process.exit(0);
