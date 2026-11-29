// The motion check skips blocks that can't be seen (check.mjs probeMotion). Memor's closed menu is a fixed layer whose
// links sit over the home page's slideshow; with fixed parts hidden for the photos, the links' box showed the slideshow
// changing behind them, so a menu block read as "moves by itself" live and the copy was held (Nov 28 showcase re-run).
// On phones, three lines of text laid over the same slideshow were judged by its slides the same way.
// Usage: node test-motion-hidden.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-motion-hidden-')), dir = path.join(root, 'site');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0}.b{position:absolute;width:400px;height:300px}</style>
<div class="b" id="block-show" style="left:40px;top:40px"></div>
<div style="position:fixed;left:0;top:0;width:600px;height:400px"><div class="b" id="block-menu" style="left:40px;top:40px;font:20px sans-serif">Shop About</div></div>
<div class="b" id="block-gone" style="left:40px;top:40px;visibility:hidden">hidden</div>
<div class="b" id="block-own" style="left:600px;top:40px"></div>
<div class="b" style="left:40px;top:420px"><div class="sqs-gallery-container" id="gal" style="width:400px;height:300px"></div></div>
<div class="b" id="block-text" style="left:40px;top:600px;height:80px;font:20px sans-serif">Over the slideshow</div>
<script>(function f(){const h=Math.round(performance.now()/7)%360;document.getElementById('block-show').style.background='hsl('+h+',70%,50%)';document.getElementById('block-own').style.background='hsl('+(h+180)%360+',70%,50%)';document.getElementById('gal').style.background='hsl('+(h+90)%360+',70%,50%)';requestAnimationFrame(f)})()</script>`);

const srv = await serve(root), browser = await launch();
try {
  const m = await probeMotion(browser, `http://127.0.0.1:${srv.address().port}/site/desktop`, 'desktop', { isCopy: true });
  assert.equal(m['block-show']?.moving, true, 'the block that changes moves');
  assert.equal(m['block-own']?.moving, true, 'so does another one');
  assert.equal(m['block-menu'], undefined, 'a block in a fixed layer (hidden for the photos) is not judged');
  assert.equal(m['block-gone'], undefined, 'nor is a hidden block over moving content');
  assert.equal(m['block-text'], undefined, 'nor a block laid over a slideshow (galleries have their own check)');
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: blocks that cannot be seen are not judged by what is behind them');
