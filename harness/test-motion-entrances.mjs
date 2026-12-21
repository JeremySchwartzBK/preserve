// The motion check also sees parts that come in as they are scrolled to: slide or fade in, or an underline drawn under
// a heading. Jeremy's Webflow spot check (2026-12-12) found such entrances lost in copies that looked right in still
// pictures. A part pushed down by a picture growing above it is not an entrance. Usage: node test-motion-entrances.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion, movesByItself } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-motion-in-'));
const page = (live) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px}
.r{transition:transform .8s,opacity .8s}.r.pre{transform:translateY(80px);opacity:0}
h2{position:relative;display:inline-block}h2::after{content:"";position:absolute;left:0;bottom:-6px;height:4px;width:100%;background:#c33;transform-origin:left;transition:transform .8s}h2.pre::after{transform:scaleX(0)}#lbl::after{content:"";position:absolute;left:0;bottom:0;height:2px;width:100%;background:#000}</style>
<section>Top <span id="lbl" style="position:relative;display:inline-block;width:100.2px">Label<i></i></span></section>
<section><div id="grow" style="height:10px;background:#ddd"></div><p>Pushed down by the picture above</p></section>
<section><div class="r ${live ? 'pre' : ''}" style="width:300px;height:200px;background:#36c">Slides in</div></section>
<section><h2 class="${live ? 'pre' : ''}">Underlined heading</h2></section>
<div style="position:fixed;right:20px;bottom:20px;width:300px;height:200px"><p id="pop" style="margin:0;width:280px;height:120px;background:#fc0;opacity:${live ? 0 : 1};transition:opacity .5s">Sign up and save</p></div>
<section><div id="lk" style="width:200px;height:100px;background:#393">Moves sideways with the scroll</div></section><section style="position:relative;overflow:hidden">End <div id="turn" style="width:200px;height:100px;background:#939;transition:opacity .4s;opacity:${live ? 0 : 1}">A logo that fades in when its turn comes</div><div id="side" style="position:absolute;left:1900px;top:300px;width:300px;height:200px;background:#399;transition:opacity .5s;opacity:${live ? 0 : 1}">A slide waiting beside the window</div></section><section>Last <div id="own" style="width:200px;height:100px;background:#963;transition:opacity .3s">Fades by itself every five seconds</div></section>
<script>setTimeout(function(){document.getElementById('lbl').style.width='100.26px'},${live ? 900 : 99999});function lk(){document.getElementById('lk').style.transform='translateX('+Math.round((scrollY-2600)/2)+'px)'}addEventListener('scroll',lk);lk();
${live ? "setInterval(function(){var t=document.getElementById('turn');},99999);setInterval(function(){var o=document.getElementById('own');o.style.opacity=o.style.opacity==='0'?'1':'0'},5000);var went=0;addEventListener('scroll',function(){if(scrollY>4300&&!went){went=1;var t=document.getElementById('turn');setTimeout(function(){t.style.opacity='1'},300);setTimeout(function(){t.style.opacity='0'},8200)}});addEventListener('scroll',function(){if(scrollY>4300)document.getElementById('side').style.opacity='1'});" : ''}
${live ? "setInterval(function(){var p=document.getElementById('pop');p.style.opacity=p.style.opacity==='1'?'0':'1'},1300);" : ''}
setTimeout(function(){document.getElementById('grow').style.height='300px'},${live ? 1200 : 300});
${live ? `var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)e.target.classList.remove('pre')})},{threshold:.2});document.querySelectorAll('.pre').forEach(function(e){io.observe(e)});` : ''}</script>`;
for (const [name, m] of [['live', 1], ['copy', 0]]) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), page(m)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const live = (await probeMotion(browser, at('live'), 'desktop', { isCopy: true })).__entrances, copy = (await probeMotion(browser, at('copy'), 'desktop', { isCopy: true })).__entrances;
  const L = Object.values(live);
  assert.ok(L.some((e) => e.how === 'slides' && Math.abs(e.at.pageY - 2000) < 300), 'the box slides in on the live page: ' + JSON.stringify(live));
  assert.ok(L.some((e) => e.how === 'drawn' && Math.abs(e.at.pageY - 2800) < 300), 'the underline is drawn in: ' + JSON.stringify(live));
  assert.ok(!L.some((e) => Math.abs(e.at.pageY - 1300) < 250), 'the part pushed down by a picture is not an entrance: ' + JSON.stringify(live));
  assert.ok(!L.some((e) => Math.abs(e.at.pageY - 3700) < 250), 'nor is a part that moves with the scroll, there and back: ' + JSON.stringify(live));
  for (const e of L) for (const n of ['x', 'y']) assert.ok(typeof e.at[n] === 'number' && e.at[n] >= 0 && e.at[n] <= 1, 'the marker place lies inside its block, from 0 to 1: ' + JSON.stringify(e.at));
  assert.ok(!L.some((e) => e.at.pageY < 300), 'nor a line that changes width by a few hundredths of a pixel: ' + JSON.stringify(live));
  assert.ok(!L.some((e) => e.at.pageY > 4700), 'nor a part that fades by itself on a timer, nor one resting beside the window: ' + JSON.stringify(live));
  const self = await movesByItself(browser, at('live'), 'desktop', ['in:7:0', 'in:19:0'], { ms: 9000 });
  assert.deepEqual([...self], ['in:19:0'], 'asked directly, the part on a timer moves by itself and the one that slid in does not: ' + [...self]);
  assert.ok(!L.some((e) => e.px > 1000), 'nor a part of a pop-up pinned to the window that fades in by itself: ' + JSON.stringify(live));
  assert.deepEqual(copy, {}, 'nothing comes in on the copy: ' + JSON.stringify(copy));
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: parts that come in as you scroll are seen');
