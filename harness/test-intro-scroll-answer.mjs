// A part that opens with an animation of its own and also answers the scroll with more of them (Hadrian's opening
// words on a phone: they rise in as the page opens, go out once the page is scrolled a little and come back at the
// top). The capture scrolls through the page within moments of its load, so the opening was seen with two more
// animations, and the part, which also follows the scroll, was dropped: the copy had the words simply there
// (custom-built sites, round 4, 2026-12-23). The ones that start while the page is scrolled are the scroll's; the
// opening alone is kept. Usage: node test-intro-scroll-answer.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { INTRO_INIT, markIntros } from './capture.mjs';

const live = `<!doctype html><style>body{margin:0;height:3000px}#w{position:absolute;top:100px;left:50px;width:200px;height:60px;background:#246}</style>
<div id="w"></div>
<script>var w=document.getElementById('w');w.animate([{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'none'}],{duration:500,delay:300,easing:'ease-out'});
var out=false;addEventListener('scroll',function(){var o=scrollY>200;if(o===out)return;out=o;w.animate(o?[{opacity:1},{opacity:0}]:[{opacity:0},{opacity:1}],{duration:200,fill:'forwards'}).finished.then(function(a){a.commitStyles();a.cancel()})});</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 700 } });
await ctx.addInitScript(INTRO_INIT);
const marked = async () => {
  const page = await ctx.newPage(); await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(1200);
  for (const y of [400, 800, 0]) { await page.evaluate((v) => scrollTo(0, v), y); await sleep(300); }
  await page.evaluate(() => document.getElementById('w').setAttribute('data-pv-scroll', JSON.stringify([[0, 'none', 1], [200, 'none', 1], [260, 'none', 0]])));
  await markIntros(page);
  const r = await page.evaluate(() => document.getElementById('w').getAttribute('data-pv-reveal'));
  await page.close(); return r ? JSON.parse(r) : null;
};
const r = await marked();
assert.ok(r, 'the part that also follows the scroll keeps its opening');
assert.equal(r.a.length, 1, 'and only its opening: ' + JSON.stringify(r.a));
assert.equal(r.a[0].k[0].opacity, '0', 'which starts unseen');
await browser.close(); srv.close();
console.log('intro on a part that answers the scroll: ok');
