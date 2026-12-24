// A part that follows the scroll and opens with two animations, one for the fade and one for the rise (Hadrian's
// headline words on some loads; custom-built sites, round 6, 2026-12-24). Back at the top after the page was scrolled
// through, the scroll record held it a hair from fully seen, and since its opening was two animations the small
// difference was not let pass as it is for one: the copy opened with the words simply there. Now it is, and the
// opening is kept. With PRESERVE_OFF=introTiedSplit it is not. A part a long way from its opening's end still is not.
// Usage: node test-intro-tied-split.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { INTRO_INIT, markIntros } from './capture.mjs';

process.env.PRESERVE_PLATFORM = 'any';
const live = `<!doctype html><style>body{margin:0;height:3000px}.w{position:absolute;top:100px;width:120px;height:80px;background:#246}#a{left:100px}#b{left:300px}</style><div class="w" id="a"></div><div class="w" id="b"></div>
<script>document.querySelectorAll('.w').forEach(function(d){d.animate([{opacity:0},{opacity:1}],{duration:500});d.animate([{transform:'translateY(36px)'},{transform:'none'}],{duration:600,easing:'ease-out'})});</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
await ctx.addInitScript(INTRO_INIT);
const run = async () => {
  const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' }); await sleep(1200);
  // As the scroll record leaves them: each follows the scroll; a stands a hair from fully seen, b far from it.
  await p.evaluate(() => { for (const [i, o] of [['a', '0.995'], ['b', '0.6']]) { const d = document.getElementById(i); d.setAttribute('data-pv-scroll', JSON.stringify([[0, 'none', 1], [500, 'matrix(1, 0, 0, 1, 0, 36)', 0]])); d.style.opacity = o; } });
  await markIntros(p);
  const got = await p.evaluate(() => [...document.querySelectorAll('[data-pv-reveal]')].map((e) => e.id));
  await p.close(); return got;
};
assert.deepEqual(await run(), ['a'], 'the part a hair from its opening\'s end keeps its two-part opening; the one far from it does not');
process.env.PRESERVE_OFF = 'introTiedSplit';
assert.deepEqual(await run(), [], 'with the switch off neither does (the test sees what it means to)');
await browser.close(); srv.close();
console.log('intro tied split: ok');
