// A part a script moves by holding an animation still and setting its place in time from the scroll position (the
// Web Animations way, as Motion's scroll() does) is kept as tied to the scroll. No style is rewritten, so the
// recorder's watch on style changes never saw it: Hikeep's copyright line slides up 40 px into place over the last
// stretch of the page, and the copy had it in place all the way down (Shopify round 5, 2026-12-26). An animation
// merely paused, never moved by the scroll, is not taken. PRESERVE_OFF=scrollHeldAnims
// Usage: node test-scroll-linked-held-anim.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollLinked } from './capture.mjs';

const html = `<!doctype html><html><style>body{margin:0}section{height:4000px;background:linear-gradient(#fff,#ddd)}
#foot,#still{height:80px;background:#8cf}</style>
<section></section><div id="still"></div><div id="foot">© The store</div>
<script>var f=document.getElementById('foot'),a=f.animate([{transform:'translateY(-40px)'},{transform:'translateY(0px)'}],{duration:1000,fill:'both'});a.pause();
function go(){var H=document.documentElement.scrollHeight-innerHeight;a.currentTime=1000*Math.max(0,Math.min(1,(scrollY-(H-200))/200))}addEventListener('scroll',go);go();
var b=document.getElementById('still').animate([{opacity:1},{opacity:0.5}],{duration:1000,fill:'both'});b.pause();b.currentTime=300;</script></html>`;

const browser = await launch();
const run = async (off) => {
  process.env.PRESERVE_PLATFORM = 'shopify';
  if (off) process.env.PRESERVE_OFF = 'scrollHeldAnims'; else delete process.env.PRESERVE_OFF;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.setContent(html); await page.waitForTimeout(500);
  await scrollLinked(page);
  const got = await page.evaluate(() => ({ foot: document.getElementById('foot').getAttribute('data-pv-scroll'), still: document.getElementById('still').getAttribute('data-pv-scroll') }));
  await page.close(); return got;
};
const on = await run(false);
assert.ok(on.foot, 'the line moved by a held animation is kept as tied to the scroll');
assert.ok(/-40|-3\d/.test(on.foot) , 'with its travel: ' + on.foot.slice(0, 300));
assert.equal(on.still, null, 'an animation held at one place the whole way is not');
const off = await run(true);
assert.equal(off.foot, null, 'with the rule off the line is not seen, as before');
delete process.env.PRESERVE_OFF;
await browser.close();
console.log('ok: a part moved by a held animation set from the scroll is kept');
process.exit(0);
