// The entrance check's first look at a page is taken by the page itself, a moment after its content is ready. Asked
// for from outside, it came late on a busy machine, after an opening on the first screen had already played, and a
// copy that plays the opening was held as having lost it (one check in five of the same saved copy, 2026-12-14).
// Here the answer to "is the content ready" reaches the check a second and a half late; the opening still counts.
// And the page looks more than once in those first moments: an opening that starts the instant the page does and is
// quick (a copy's own replay) was mostly played by a single look 150 ms in, and held as lost in about half the looks
// when three checks ran side by side (2026-12-15).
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
fs.mkdirSync(path.join(root, 'q'));
fs.writeFileSync(path.join(root, 'q', 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}
@keyframes come{from{opacity:0;transform:translateY(30px)}to{opacity:1;transform:none}}
#open{width:400px;height:200px;background:#36c;animation:come .3s cubic-bezier(0,0,.2,1) both}</style>
<section><div id="open">Opens at once, quickly</div></section><section>More</section>`);
const srv = await serve(root), real = await launch();
// A browser whose "the page is ready" answer arrives late, as on a machine with other work.
const late = { newContext: async (o) => { const ctx = await real.newContext(o); const np = ctx.newPage.bind(ctx); ctx.newPage = async () => { const p = await np(); const g = p.goto.bind(p); p.goto = async (...a) => { const r = await g(...a); await sleep(1500); return r; }; return p; }; return ctx; } };
try {
  const url = `http://127.0.0.1:${srv.address().port}/p/desktop`;
  const m = await probeMotion(late, url, 'desktop');
  const keys = Object.keys(m.__entrances || {});
  assert.ok(keys.some((k) => /^in:[0-3]:/.test(k)), 'the opening on the first screen is seen though the check heard late: ' + JSON.stringify(m.__entrances));
  const q = await probeMotion(real, `http://127.0.0.1:${srv.address().port}/q/desktop`, 'desktop');
  assert.ok(Object.keys(q.__entrances || {}).some((k) => /^in:[0-3]:/.test(k)), 'a quick opening that starts with the page is seen: ' + JSON.stringify(q.__entrances));
  console.log('motion first look: ok');
} finally { await real.close(); srv.close(); }
