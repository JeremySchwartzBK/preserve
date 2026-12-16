// The check hides the live page's bars and pop-ups, as a copy has them dropped. What sits below a bar then moves up by
// the bar's height, by our own doing; a part whose position a script had also just set (so its styles read differently
// in the first look) was taken to have slid in, and a matching copy was held for a lost entrance (2026-12-16).
// A real opening under the same bar must still be seen. Made-up pages.
// Usage: node test-motion-bar-shift.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-bar-shift-'));
const page = (name, body) => { fs.mkdirSync(path.join(root, name)); fs.writeFileSync(path.join(root, name, 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}.mc-banner{height:60px;background:#222;color:#fff}#blk{width:500px;height:200px;background:#36c;color:#fff}</style>
<div class="mc-banner">Free delivery this week</div>${body}<section>More</section>`); };
// A block whose script sets its position a moment after the content is ready: nothing a visitor sees move.
page('still', `<section><div id="blk">A heading with a drawn underline</div></section>
<script>document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){var b=document.getElementById('blk');b.style.position='relative';b.style.top='0px'},40)})</script>`);
// The same bar, over a block that really slides in.
page('opens', `<style>#blk{opacity:0;transform:translateY(60px);transition:opacity .3s,transform .3s}#blk.in{opacity:1;transform:none}</style><section><div id="blk">Opens with the page</div></section>
<script>document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){document.getElementById('blk').classList.add('in')},400)})</script>`);
const srv = await serve(root), browser = await launch();
try {
  const base = `http://127.0.0.1:${srv.address().port}`;
  const a = await probeMotion(browser, `${base}/still/desktop`, 'desktop');
  assert.deepEqual(Object.keys(a.__entrances || {}).filter((k) => /^in:[0-3]:/.test(k)), [], 'a block the hidden bar let move up has not slid in: ' + JSON.stringify(a.__entrances));
  const b = await probeMotion(browser, `${base}/opens/desktop`, 'desktop');
  assert.ok(Object.keys(b.__entrances || {}).some((k) => /^in:[0-3]:/.test(k)), 'a real opening under the bar is still seen: ' + JSON.stringify(b.__entrances));
  console.log('motion bar shift: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
