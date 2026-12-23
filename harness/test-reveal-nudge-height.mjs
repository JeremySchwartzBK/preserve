// Before entrances are recorded the page is given a change of window size, so a reveal library works out again where
// each part comes in (The Landmark Project, 2026-12-21). That change was one pixel wider, and a page that sets its
// animations up per width takes a change of width as a change of breakpoint: Webflow's newer (GSAP-based)
// interactions tore theirs down there and never ran them again, so Element451's footer, which slides up as a visitor
// reaches it, stood still in the copy (custom-built sites, 2026-12-23). Now the window is made one pixel taller, which
// such a page leaves alone, and a page that works its reveals out again at any resize still does. With
// PRESERVE_OFF=nudgeHeight the old wider window is given and the entrance is lost. Usage: node test-reveal-nudge-height.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { launch, sleep, nudgeSize } = await import('./lib.mjs');
const { scrollReveals } = await import('./capture.mjs');

// #foot comes in once as it scrolls into view; a change of width tears the watch down for good (as a per-breakpoint
// setup does). #late is placed by a script that reads where it is only at load and at each resize, before the page's
// lower part has its height: without a resize its start is worked out a screen too early.
const live = `<!doctype html><style>body{margin:0}.gap{height:1800px}#grow{height:0}#foot,#late{height:200px;background:#c63;opacity:0;transform:translateY(60px);transition:opacity .6s,transform .6s}
#foot.in,#late.in{opacity:1;transform:none}</style>
<div class="gap"></div><div id="foot">Footer</div><div id="grow"></div><div class="gap"></div><div id="late">Late</div><div class="gap"></div>
<script>var w=innerWidth,io=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){x.target.classList.add('in');io.unobserve(x.target)}})},{threshold:.3});io.observe(document.getElementById('foot'));
addEventListener('resize',function(){if(innerWidth!==w&&io){io.disconnect();io=null}});
var at=0,late=document.getElementById('late');function place(){at=late.getBoundingClientRect().top+scrollY-innerHeight*0.8}place();
addEventListener('scroll',function(){if(scrollY>=at)late.classList.add('in')});addEventListener('resize',place);
setTimeout(function(){document.getElementById('grow').style.height='900px'},100);</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(live); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
const run = async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(base + '/', { waitUntil: 'load' }); await sleep(400);
  // As the capture does before it records entrances (capture.mjs, revealNudge).
  const vp = page.viewportSize(); await page.setViewportSize(nudgeSize(vp)); await sleep(200); await page.setViewportSize(vp); await sleep(250);
  await scrollReveals(page);
  const got = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-pv-reveal]')].filter((e) => e.id).map((e) => [e.id, JSON.parse(e.getAttribute('data-pv-reveal')).f])));
  await page.close(); return got;
};
const on = await run();
assert.ok('foot' in on, 'the footer that comes in as it is reached keeps its entrance: ' + JSON.stringify(on));
assert.ok('late' in on && on.late > 0, 'the part placed again at a resize is still recorded starting in the window, not above it: ' + JSON.stringify(on));
process.env.PRESERVE_OFF = 'nudgeHeight';
const off = await run();
assert.ok(!('foot' in off), 'with the switch off the wider window tears down the watch on the footer and it is lost (the test sees what it means to): ' + JSON.stringify(off));
await browser.close(); srv.close();
console.log('reveal nudge height: ok');
