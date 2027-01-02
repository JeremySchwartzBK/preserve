// When the first screen has something that came in, the check goes a quarter screen down and back to ask whether it
// moves with the scroll. That detour is our own scroll, and it brings in whatever waits just below the window: the part
// then met the next screen already in place and its entrance was never counted, on whichever side took the detour.
// Spence's tab headings, 92 px below a phone's first screen, were held as "lost" in a copy that played them exactly as
// the live page does (Shopify working set, 2026-12-22). A part that came in during the detour goes on to the next
// screen as it stood before it.
// Usage: node test-motion-dip-ahead.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { probeMotion } = await import('./check.mjs');
const { serve } = await import('./gate.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-dip-'));
// "opens": a heading that slides in as the page opens (what sends the check on its detour).
const page = (opens) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px;position:relative}
#head{position:absolute;left:80px;top:200px;width:500px;height:80px;background:#225;color:#fff${opens ? ';animation:in 1s ease both' : ''}}@keyframes in{from{transform:translateX(-300px);opacity:0}to{transform:none;opacity:1}}
#tab{position:absolute;left:80px;top:60px;width:400px;height:60px;background:#933;color:#fff;opacity:0;transform:translateY(15px);transition:opacity .6s ease,transform .6s ease}#tab.on{opacity:1;transform:none}</style>
<section><div id="head">Welcome</div></section><section><div id="tab">Mens Womens</div></section><section>More</section><section>End</section>
<script>new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)e.target.classList.add('on')})}).observe(document.getElementById('tab'))</script>`;
for (const [n, o] of [['opens', 1], ['plain', 0]]) { fs.mkdirSync(path.join(root, n)); fs.writeFileSync(path.join(root, n, 'desktop.html'), page(o)); }
// A footer that rises with the scroll, on a page that grows 30 px while it is looked at (Sharge, 2026-12-27): it follows
// the scroll, it does not come in, and where the longer page put it says nothing about that.
fs.mkdirSync(path.join(root, 'rises'));
fs.writeFileSync(path.join(root, 'rises', 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px}footer{height:350px;background:#225;color:#fff}</style>
<div id="bar" style="height:0"></div><section>One</section><section>Two</section><footer id="f">Contact us</footer>
<script>var f=document.getElementById('f'),n=0;function put(){var left=document.documentElement.scrollHeight-innerHeight-scrollY;f.style.transform='translateY('+(-Math.min(170,Math.max(0,left-20)))+'px)'}
addEventListener('scroll',put,{passive:true});put();setInterval(function(){if(scrollY>1000)document.getElementById('bar').style.height=(n+=30)+'px'},700)</script>`);
// A part held back where the check stops, a little short of the spot that sets it off, and above the window at the next
// stop (Skinolift's words on a film, 2027-01-01): said to have waited and come in. One that never comes in is not.
for (const [n, on] of [['waits', 1], ['stuck', 0]]) { fs.mkdirSync(path.join(root, n));
  fs.writeFileSync(path.join(root, n, 'desktop.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:24px sans-serif}section{height:900px}#w{position:absolute;left:80px;top:1700px;width:400px;height:60px;background:#933;color:#fff;opacity:.01;transform:translateY(20px);transition:opacity .6s,transform .6s}#w.on{opacity:1;transform:none}</style>
<section>One</section><section>Two<div id="w" data-pv-reveal="{}">Words on a film</div></section><section>Three</section><section>End</section><script>var w=document.getElementById('w');addEventListener('scroll',function(){if(${on}&&w.getBoundingClientRect().top<600)w.classList.add('on')},{passive:true})</script>`); }
const srv = await serve(root), browser = await launch();
try {
  const at = (p) => `http://127.0.0.1:${srv.address().port}/${p}/desktop`;
  const below = (m) => Object.values(m.__entrances || {}).filter((e) => (e.at?.pageY || 0) > 900).length;
  delete process.env.PRESERVE_PLATFORM;   // the detour rule holds on Squarespace too since 2026-12-30
  const plain = await probeMotion(browser, at('plain'), 'desktop');
  assert.equal(below(plain), 1, 'with no detour the part below the first screen is seen coming in: ' + JSON.stringify(plain.__entrances));
  const opens = await probeMotion(browser, at('opens'), 'desktop');
  assert.equal(below(opens), 1, 'and with the detour too: ' + JSON.stringify(opens.__entrances));
  process.env.PRESERVE_OFF = 'dipKeepsAhead';
  const old = await probeMotion(browser, at('opens'), 'desktop');
  assert.equal(below(old), 0, 'rule off: the detour spends it, as before: ' + JSON.stringify(old.__entrances));
  delete process.env.PRESERVE_OFF; process.env.PRESERVE_PLATFORM = 'shopify';
  const foot = (m) => Object.values(m.__entrances || {}).filter((e) => /contact/i.test(e.at?.label || '') || (e.at?.pageY || 0) > 1750).length;
  const rises = await probeMotion(browser, at('rises'), 'desktop');
  assert.equal(foot(rises), 0, 'a footer that follows the scroll has not come in: ' + JSON.stringify(rises.__entrances));
  process.env.PRESERVE_OFF = 'linkedByShift';
  const was = await probeMotion(browser, at('rises'), 'desktop');
  assert.ok(foot(was) > 0, 'rule off: the growing page makes it read as sliding in: ' + JSON.stringify(was.__entrances));
  delete process.env.PRESERVE_OFF;
  const [w, st] = await Promise.all(['waits', 'stuck'].map((n) => probeMotion(browser, at(n), 'desktop', { isCopy: true })));
  assert.ok(Object.keys(w.__waited || {}).length === 1 && !Object.keys(w.__entrances).length, 'waited, and came in between two stops: ' + JSON.stringify([w.__waited, w.__entrances]));
  assert.equal(Object.keys(st.__waited || {}).length, 0, 'one that never comes in has not: ' + JSON.stringify(st.__waited));
  process.env.PRESERVE_OFF = 'waitedThenCame';
  assert.ok(!(await probeMotion(browser, at('waits'), 'desktop', { isCopy: true })).__waited, 'rule off: nothing is said of it');
  console.log('motion dip ahead: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
