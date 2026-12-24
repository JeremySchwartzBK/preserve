// A film's own play / pause control is not pressed: the copy's films play by themselves, and a framework's swap of
// the control's two marks could not be put back by hand. Altos Labs' hero pause button was kept with no way back,
// and the copy showed both marks (custom-built sites, round 4, 2026-12-23). A press that turns out to stop or start a
// film is left out too, and the film set going again. Other controls are pressed as before, and so is a menu that
// pauses the film behind it as it opens over the window (Boom Supersonic's phone menu, round 5, 2026-12-23), and a play
// button that belongs to no film in the page (it opens a window with its film: Hikeep, Shopify working set, 2026-12-23).
// Usage: node test-acts-film-control.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = process.env.PRESERVE_PLATFORM || 'any';
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}.gap{height:150px}
.panel{display:none;height:200px;background:#cde}.panel.on{display:block}button{display:block;margin:10px;padding:10px}</style></head>
<body><video id="v" muted playsinline style="width:300px;height:150px;background:#000"></video>
<button class="pp" aria-label="Pause video"><svg width="20" height="20"><rect width="6" height="20"/></svg></button>
<button class="sneaky">Hero</button>
<div class="gap"></div><button class="tog">Details</button><div class="panel">Details here</div><div class="gap"></div>
<button class="burger" aria-label="Open menu">Menu</button><div class="menu" style="display:none;position:fixed;inset:0;background:#123;color:#fff;z-index:50"><a href="#a">About</a><a href="#b">Careers</a><button class="mshut">Close</button></div>
<div style="position:relative"><button class="drawer" aria-label="Open navigation" aria-expanded="false">Nav</button><div class="dnav" style="display:none;position:absolute;left:0;top:44px;width:160px;height:60px;background:#123;z-index:40"><a href="#c" style="color:#fff">Fleet</a></div></div>
<section><div><div><div><div><div style="position:relative;width:300px;height:160px;background:#ddd"><button class="opens" aria-label="Play video">&#9654;</button></div></div></div></div></div></div></section>
<div class="win" style="display:none;position:fixed;inset:0;background:#123;z-index:9"><button class="shut" aria-label="Close">x</button><p>Film window</p></div><div class="gap"></div>
<script>var v=document.getElementById('v'),fake=false;Object.defineProperty(v,'paused',{get:function(){return fake}});
document.querySelector('.pp').addEventListener('click',function(){fake=!fake;this.setAttribute('aria-label',fake?'Play video':'Pause video');this.firstChild.innerHTML=fake?'<path d="M0 0L20 10L0 20z"/>':'<rect width="6" height="20"/>'});
v.play=function(){fake=false;return Promise.resolve()};v.pause=function(){fake=true};
document.querySelector('.sneaky').addEventListener('click',function(){fake=!fake;this.textContent=fake?'Hero (stopped)':'Hero'});
document.querySelector('.opens').addEventListener('click',function(){var w=document.querySelector('.win');w.style.display='block';if(!w.querySelector('iframe')){var f=document.createElement('iframe');f.src='https://www.youtube.com/embed/k76cbAPwj8k?autoplay=1';w.appendChild(f)}});document.querySelector('.shut').addEventListener('click',function(){var w=document.querySelector('.win'),f=w.querySelector('iframe');if(f)f.remove();w.style.display='none'});
document.querySelector('.tog').addEventListener('click',function(){document.querySelector('.panel').classList.toggle('on')});
var m=document.querySelector('.menu');document.querySelector('.burger').addEventListener('click',function(){m.style.display='block';fake=true});document.querySelector('.mshut').addEventListener('click',function(){m.style.display='none';fake=false});
var dn=document.querySelector('.dnav'),dr=document.querySelector('.drawer');dr.addEventListener('click',function(){var o=dn.style.display!=='block';dn.style.display=o?'block':'none';dr.setAttribute('aria-expanded',o?'true':'false');fake=o});</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://www.youtube.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body>film</body>' }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  const what = (rec.states || []).map((s) => s.what);
  assert.ok(!what.some((w) => /pp|sneaky/.test(w)), 'neither film control is kept: ' + JSON.stringify(what));
  assert.equal(rec.skipped['starts or stops a film'], 2, 'both are left out as film controls: ' + JSON.stringify(rec.skipped));
  assert.ok(what.some((w) => /tog/.test(w)), 'the other control is kept as before: ' + JSON.stringify(what));
  assert.ok(what.some((w) => /burger/.test(w)), 'the menu that pauses the film as it opens is kept as a menu: ' + JSON.stringify(what));
  // A small menu that says it opened (aria-expanded) and pauses the film is a menu too, though it shows little of the
  // window (Boom Supersonic's phone menu in a full capture, round 6, 2026-12-24).
  assert.ok(what.some((w) => /drawer/.test(w)), 'the small menu that says it opened is kept as a menu: ' + JSON.stringify(what));
  assert.equal(await page.evaluate(() => document.getElementById('v').paused), false, 'and the film is going again');
  // A play button on a picture well away from any film opens a window: pressed and kept like any other control.
  assert.ok(what.some((w) => /opens/.test(w)), 'a play button that belongs to no film in the page is pressed and kept: ' + JSON.stringify(what));
  // The window was on the page all along; the press only adds the provider's player to it. That frame is kept with
  // the press, hidden until the window opens (Hikeep's pop-up came back empty).
  assert.equal((rec.states || []).find((s) => /opens/.test(s.what)).added, 1, 'the film frame the press adds is kept with it: ' + JSON.stringify(rec.states));
  process.env.PRESERVE_OFF = 'filmPressExpands';
  const page4 = await ctx.newPage(); await page4.goto('https://site.test/'); await sleep(500);
  const rec4 = await recordInteractions(page4, 'mobile');
  assert.ok(!(rec4.states || []).some((s) => /drawer/.test(s.what)), 'rule off: the small menu is left out as a film control, as before: ' + JSON.stringify((rec4.states || []).map((s) => s.what)));
  await page4.close();
  process.env.PRESERVE_OFF = 'filmFramesAdded';
  const page3 = await ctx.newPage(); await page3.goto('https://site.test/'); await sleep(500);
  const rec3 = await recordInteractions(page3, 'mobile');
  assert.equal(((rec3.states || []).find((s) => /opens/.test(s.what)) || {}).added || 0, 0, 'rule off: the frame is left out, as before');
  await page3.close();
  process.env.PRESERVE_OFF = 'filmControlsNear';
  const page2 = await ctx.newPage(); await page2.goto('https://site.test/'); await sleep(500);
  const rec2 = await recordInteractions(page2, 'mobile');
  assert.equal(rec2.skipped['starts or stops a film'], 3, 'rule off: left out with the others (the old behaviour): ' + JSON.stringify(rec2.skipped));
  delete process.env.PRESERVE_OFF;
} finally { await browser.close(); }
console.log('acts-film-control: ok');
