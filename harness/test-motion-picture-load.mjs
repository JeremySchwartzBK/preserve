// A picture that fades in as it finishes loading is not an entrance (check.mjs probeMotion): lazy loaders fade every
// picture in when it arrives, and a copy whose pictures are simply there has lost nothing. A part the page's own design
// fades in when it is scrolled to still counts.
// Usage: node test-motion-picture-load.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, sleep } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-picture-load-'));
fs.mkdirSync(path.join(root, 'p'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const page = (designed) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px;box-sizing:border-box}
img.lazy{display:block;width:400px;height:300px;background:#ccc;opacity:0;transition:opacity 1s}img.lazy.loaded{opacity:1}
#card{margin-left:700px;width:400px;height:300px;background:#36c;${designed ? 'opacity:0;transform:translateY(40px);transition:opacity .6s,transform .6s' : ''}}#card.in{opacity:1;transform:none}</style>
<section>Top</section><section><img class="lazy" data-src="/slow.png" alt=""><div class="frame" style="margin-top:40px;width:400px;height:300px;opacity:0;transition:opacity 1s"><img data-src="/slow.png" alt="" style="display:block;width:400px;height:300px" class="inframe"></div></section><section><div id="card">Card</div></section><section>End</section>
<script>var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;var t=e.target;io.unobserve(t);if(t.tagName==='IMG'){t.onload=function(){t.classList.add('loaded');if(t.parentElement.className==='frame')t.parentElement.style.opacity=1};t.src=t.getAttribute('data-src')}else t.classList.add('in')})},{threshold:0.2});
document.querySelectorAll('img.lazy,img.inframe,#card').forEach(function(e){io.observe(e)})</script>`;
fs.writeFileSync(path.join(root, 'p', 'desktop.html'), page(true));
fs.mkdirSync(path.join(root, 'q'));
fs.writeFileSync(path.join(root, 'q', 'desktop.html'), page(false));
// A photo shown as a background, with a see-through picture laid over it that loads a while after the page (Occam's
// grid, Shopify, 2026-12-27): the picture is never seen, so nothing comes in.
fs.mkdirSync(path.join(root, 'r'));
fs.writeFileSync(path.join(root, 'r', 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px;box-sizing:border-box}img{opacity:0;width:400px;height:300px}</style>
<section>Top</section><section>More<div style="background:#36c;width:400px;height:300px"><a><img alt=""></a></div></section><section>End</section><script>addEventListener('scroll',function f(){if(scrollY<300)return;removeEventListener('scroll',f);var i=document.querySelector('img');
// (As if it had arrived well before the next look, as on a page slow enough for that.)
i.onload=function(){i.__pvLd=-9999};i.src='data:image/png;base64,${PNG.toString('base64')}'})</script>`);
// A tint the frame lays over its photo, there all along, while the photo comes late (Occam's product cards, 2026-12-27).
fs.mkdirSync(path.join(root, 's'));
fs.writeFileSync(path.join(root, 's', 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;padding:40px;box-sizing:border-box}figure{position:relative;margin:0;width:400px;height:300px}figure::before{content:"";position:absolute;inset:0;background:rgba(0,0,0,.05);transition:opacity .3s}img{width:400px;height:300px}</style>
<section>Top</section><section>More<figure><img alt=""></figure></section><section>End</section><script>addEventListener('scroll',function f(){if(scrollY<300)return;removeEventListener('scroll',f);document.querySelector('img').src='data:image/png;base64,${PNG.toString('base64')}'})</script>`);
const srv = await serve(root), real = await launch();
// The picture takes a moment to come, as over a network.
const slow = { newContext: async (o) => { const ctx = await real.newContext(o); await ctx.route('**/slow.png', async (r) => { await sleep(400); await r.fulfill({ contentType: 'image/png', body: PNG }); }); return ctx; } };
try {
  const base = `http://127.0.0.1:${srv.address().port}`;
  const p = await probeMotion(slow, `${base}/p/desktop`, 'desktop'), q = await probeMotion(slow, `${base}/q/desktop`, 'desktop');
  const ep = Object.values(p.__entrances || {}), eq = Object.values(q.__entrances || {});
  assert.equal(eq.length, 0, 'a page whose only fade is a picture arriving has no entrances: ' + JSON.stringify(q.__entrances));
  assert.equal(ep.length, 1, 'the card the design fades in still counts, the picture does not: ' + JSON.stringify(p.__entrances));
  assert.ok(ep[0].px > 700, 'and it is the card');
  process.env.PRESERVE_PLATFORM = 'shopify';
  assert.deepEqual((await probeMotion(real, `${base}/r/desktop`, 'desktop')).__entrances || {}, {}, 'a picture that ends up unseen has not come in');
  process.env.PRESERVE_OFF = 'endsUnseen';
  assert.equal(Object.keys((await probeMotion(real, `${base}/r/desktop`, 'desktop')).__entrances || {}).length, 1, 'rule off: it read as a fade');
  delete process.env.PRESERVE_OFF;
  const tint = async () => Object.keys((await probeMotion(real, `${base}/s/desktop`, 'desktop')).__entrances || {}).length;
  assert.equal(await tint(), 0, "a tint over a photo that comes late is not drawn in");
  process.env.PRESERVE_OFF = 'edgeWaitsPhoto';
  assert.equal(await tint(), 1, 'rule off: it read as drawn in');
  console.log('motion picture load: ok');
} finally { await real.close(); srv.close(); }
