// A part that shows on the live page as you scroll and stays blank in the copy is a miss; words that only reach into
// the edge of a cell on the live page are not (an address line longer than the stand-in that replaces it in the copy;
// Haddonfield Chiropractic, 2026-12-12). Usage: node test-motion-blank-edge.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-motion-edge-'));
const page = (live) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;position:relative}
.b{position:absolute;top:300px;height:60px;background:repeating-linear-gradient(90deg,#222 0 6px,#fff 6px 12px)}</style>
<section><div class="b" style="left:500px;width:300px"></div></section>
<section><div class="b" style="left:${live ? 325 : 380}px;width:${live ? 375 : 320}px"></div></section>
<section>${live ? '<div class="b" style="left:80px;width:200px;height:200px"></div>' : ''}<div class="b" style="left:800px;width:300px"></div></section>
<section><div class="b" style="left:500px;width:300px"></div></section>`;
for (const [name, m] of [['live', 1], ['copy', 0]]) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), page(m)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const live = await probeMotion(browser, at('live'), 'desktop'), copy = await probeMotion(browser, at('copy'), 'desktop', { isCopy: true });
  const empty = Object.keys(live.__shown).filter((k) => live.__shown[k] && copy.__shown[k] === false).map((k) => live.__shownAt[k]);
  assert.ok(empty.length >= 1 && empty.every((a) => Math.abs(a.pageY - 2200) < 350 && a.x < 0.25), 'only the part that is gone reads as blank: ' + JSON.stringify(empty));
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: a missing part reads as blank, words reaching into a cell do not');
