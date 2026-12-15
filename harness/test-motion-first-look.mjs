// The entrance check's first look at a page is taken by the page itself, a moment after its content is ready. Asked
// for from outside, it came late on a busy machine, after an opening on the first screen had already played, and a
// copy that plays the opening was held as having lost it (one check in five of the same saved copy, 2026-12-14).
// Here the answer to "is the content ready" reaches the check a second and a half late; the opening still counts.
// Usage: node test-motion-first-look.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, sleep } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-first-look-'));
fs.mkdirSync(path.join(root, 'p'));
fs.writeFileSync(path.join(root, 'p', 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}
#open{width:400px;height:200px;background:#36c;opacity:0;transform:translateY(60px);transition:opacity .3s,transform .3s}#open.in{opacity:1;transform:none}</style>
<section><div id="open">Opens with the page</div></section><section>More</section>
<script>document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){document.getElementById('open').classList.add('in')},400)})</script>`);
const srv = await serve(root), real = await launch();
// A browser whose "the page is ready" answer arrives late, as on a machine with other work.
const late = { newContext: async (o) => { const ctx = await real.newContext(o); const np = ctx.newPage.bind(ctx); ctx.newPage = async () => { const p = await np(); const g = p.goto.bind(p); p.goto = async (...a) => { const r = await g(...a); await sleep(1500); return r; }; return p; }; return ctx; } };
try {
  const url = `http://127.0.0.1:${srv.address().port}/p/desktop`;
  const m = await probeMotion(late, url, 'desktop');
  const keys = Object.keys(m.__entrances || {});
  assert.ok(keys.some((k) => /^in:[0-3]:/.test(k)), 'the opening on the first screen is seen though the check heard late: ' + JSON.stringify(m.__entrances));
  console.log('motion first look: ok');
} finally { await real.close(); srv.close(); }
