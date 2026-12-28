// A header whose backdrop (a pseudo-element across its width) gets a sliver narrower a moment after the page opens,
// because the page grows a scrollbar then: not something drawn in. The live page read as having an opening the copy
// had lost (Alias Mae, Shopify working set, 2026-12-22). A line that really grows across still counts.
// Usage: node test-motion-edge-width.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-edge-'));
const page = (grow) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}
#bar{position:relative;height:120px}#bar::after{content:"";position:absolute;left:0;top:0;bottom:0;width:${grow ? '10%' : '100%'};background:#dde;transition:width .6s linear}
html.late body{padding-right:14px}${grow ? 'html.late #bar::after{width:100%}' : ''}</style>
<div id="bar">Shop name</div><section>Hero</section><section>More</section><section>End</section>
<script>document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){document.documentElement.classList.add('late')},400)})</script>`;
for (const [n, g] of [['sliver', 0], ['grows', 1]]) { fs.mkdirSync(path.join(root, n)); fs.writeFileSync(path.join(root, n, 'desktop.html'), page(g)); }
// An arrow in a round button whose icon stylesheet comes late: placed in one instant, though it has a transition for the pointer.
fs.mkdirSync(path.join(root, 'icon')); fs.writeFileSync(path.join(root, 'icon', 'desktop.html'), page(0).replace('#bar::after{', '#none::after{').replace('</style>', '#go{display:block;position:relative;width:46px;height:46px;background:#36c}#go::after{content:">";transition:color .3s,transform .3s}html.late #go::after{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;transform:scale(1.01)}</style>').replace('Shop name', '<a id="go"></a>'));
const srv = await serve(root), browser = await launch();
try {
  const at = (p) => `http://127.0.0.1:${srv.address().port}/${p}/desktop`;
  const first = (m) => Object.keys(m.__entrances || {}).filter((k) => /^in:0:/.test(k));
  assert.deepEqual(first(await probeMotion(browser, at('sliver'), 'desktop')), [], 'a backdrop a sliver narrower is not drawn in');
  assert.ok(first(await probeMotion(browser, at('grows'), 'desktop')).length, 'a line that grows across still is');
  process.env.PRESERVE_PLATFORM = 'shopify';
  assert.deepEqual(first(await probeMotion(browser, at('icon'), 'desktop')), [], 'an icon placed when its styles arrive is not drawn in');
  process.env.PRESERVE_OFF = 'edgePlaced';
  assert.ok(first(await probeMotion(browser, at('icon'), 'desktop')).length, 'rule off: it was');
  delete process.env.PRESERVE_PLATFORM;
  process.env.PRESERVE_OFF = 'edgeWidthNoise';
  assert.ok(first(await probeMotion(browser, at('sliver'), 'desktop')).length, 'rule off: as before');
  console.log('motion edge width: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
