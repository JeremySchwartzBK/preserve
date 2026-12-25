// The check's two looks at the live page (desktop and phone) run side by side, each in a browser of its own: one after
// the other they were a third of the whole check (2026-12-23). Both layouts come back whole, each part's time is kept
// under its own layout's name, and the two looks overlap in time (the whole takes less than its parts added up).
// With PRESERVE_OFF=liveLooksTogether they run one after the other, as before, with the same results.
// Usage: node test-gate-live-together.mjs   (needs Playwright's Chromium)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { liveSelfDiff } from './gate.mjs';

const PAGE = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font:16px sans-serif}section{height:700px;padding:40px}section:nth-child(odd){background:#dde}
@keyframes spin{to{transform:rotate(360deg)}}.spin{width:80px;height:80px;background:#c33;animation:spin 2s linear infinite}</style>
<section data-section-id="a1"><h1>Welcome</h1></section><section data-section-id="a2"><div class="spin"></div></section>
<section data-section-id="a3"><p>More words</p></section>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(PAGE); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const url = `http://127.0.0.1:${srv.address().port}/`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvlive-')), parts = {};
  let at = Date.now(); const lap = (name) => { const now = Date.now(); if (name) parts[name] = (parts[name] || 0) + (now - at) / 1000; at = now; };
  const t0 = Date.now();
  const out = await liveSelfDiff(url, dir, lap, (name, secs) => { parts[name] = (parts[name] || 0) + secs; });
  const wall = (Date.now() - t0) / 1000; delete process.env.PRESERVE_OFF;
  fs.rmSync(dir, { recursive: true, force: true });
  return { out, parts, wall, sum: Object.values(parts).reduce((a, b) => a + b, 0) };
};
try {
  const now = await run();
  for (const prof of ['desktop', 'mobile']) {
    assert.ok(now.out[prof] && !now.out[prof].error, `${prof} comes back whole: ${JSON.stringify(now.out[prof]).slice(0, 200)}`);
    assert.ok(now.out[prof].motion && now.out[prof].behavior, `${prof} has its motion and behaviour looks`);
    assert.ok(now.parts[`live ${prof}: motion`] > 0 && now.parts[`live ${prof}: behavior`] > 0, `${prof}'s parts are timed under its own name: ${JSON.stringify(now.parts)}`);
  }
  assert.deepEqual(Object.keys(now.out).sort(), ['desktop', 'mobile'], 'nothing but the two layouts in the result');
  assert.ok(now.wall < now.sum * 0.8, `the two looks overlap: ${now.wall.toFixed(1)} s for ${now.sum.toFixed(1)} s of parts`);
  const was = await run('liveLooksTogether');
  for (const prof of ['desktop', 'mobile']) assert.ok(was.out[prof] && !was.out[prof].error && was.out[prof].motion, `${prof} one after the other: ${JSON.stringify(was.out[prof]).slice(0, 200)}`);
  assert.ok(was.wall >= was.sum * 0.9, `one after the other the whole is its parts added up: ${was.wall.toFixed(1)} s for ${was.sum.toFixed(1)} s`);
  assert.deepEqual(Object.keys(now.out.desktop.motion).sort(), Object.keys(was.out.desktop.motion).sort(), 'the same parts are seen moving either way');
  console.log(`gate live together: ok (${now.wall.toFixed(0)} s side by side, ${was.wall.toFixed(0)} s one after the other)`);
} finally { srv.close(); }
process.exit(0);
