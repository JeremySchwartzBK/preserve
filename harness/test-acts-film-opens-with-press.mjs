// A press that opens a window and starts the film inside it is the window's press, not a film's own control: the film
// could not be seen before the press (its window stood clear over the page). Capital Group's "watch the film" button
// fades a pop-up in and plays the film in it; the press was left out as "starts or stops a film", and the button did
// nothing in the copy (2026-12-23). A control that stops a film in plain sight is still left out.
// PRESERVE_OFF=filmOpensWithPress
// Usage: node test-acts-film-opens-with-press.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'webflow';
const { launch, sleep } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}.gap{height:200px}
button{display:block;margin:10px;padding:12px 18px}
.pop{position:fixed;inset:0;background:rgba(0,0,30,.9);opacity:0;pointer-events:none;transition:opacity .2s;z-index:9}.pop.on{opacity:1;pointer-events:auto}
.pop video{position:absolute;left:10%;top:10%;width:80%;height:70%;background:#000}</style></head>
<body><video id="hero" muted playsinline style="width:600px;height:300px;background:#234"></video>
<button class="stops">Hero</button><button class="watch">Our story</button><div class="gap"></div><div class="gap"></div>
<div class="pop"><video id="film" playsinline></video><button class="shut" aria-label="Close">x</button></div>
<script>function fake(v, p) { var s = p; Object.defineProperty(v, 'paused', { get: function () { return s; } }); v.play = function () { s = false; return Promise.resolve(); }; v.pause = function () { s = true; }; }
var hero = document.getElementById('hero'), film = document.getElementById('film'), pop = document.querySelector('.pop'); fake(hero, false); fake(film, true);
document.querySelector('.stops').addEventListener('click', function () { if (hero.paused) hero.play(); else hero.pause(); this.textContent = hero.paused ? 'Hero (stopped)' : 'Hero'; });
document.querySelector('.watch').addEventListener('click', function () { pop.classList.add('on'); film.play(); });
document.querySelector('.shut').addEventListener('click', function () { pop.classList.remove('on'); film.pause(); });</script></body></html>`;

const browser = await launch();
const record = async (off) => {
  // (Off with filmPressShows too: a press that also shows a large part of the page is kept on that ground alone.)
  if (off) process.env.PRESERVE_OFF = 'filmOpensWithPress,filmPressShows'; else delete process.env.PRESERVE_OFF;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage(); await page.goto('https://site.test/'); await sleep(400);
  const rec = await recordInteractions(page, 'desktop');
  const end = await page.evaluate(() => [document.getElementById('hero').paused, document.getElementById('film').paused, document.querySelector('.pop').className, document.getElementById('film').hasAttribute('data-pv-fplay'), document.getElementById('hero').hasAttribute('data-pv-fplay')]);
  await ctx.close(); return { rec, end };
};
try {
  const { rec, end } = await record(false);
  const what = (rec.states || []).map((s) => s.what);
  assert.ok(what.some((w) => /watch/.test(w)), 'the press that opens the film window is kept: ' + JSON.stringify(rec));
  assert.ok(!what.some((w) => /stops/.test(w)) && rec.skipped['starts or stops a film'] === 1, 'a control that stops a film in plain sight is still left out: ' + JSON.stringify(rec.skipped));
  assert.deepEqual(end.slice(0, 3), [false, true, 'pop'], 'the page is left as it was: hero going, window shut, its film stopped');
  assert.deepEqual(end.slice(3), [true, false], 'the film the press set going is noted for the copy to start with its window (interact.mjs, data-pv-fplay), the hero film is not');
  const old = await record(true);
  assert.ok(!(old.rec.states || []).some((s) => /watch/.test(s.what)) && old.rec.skipped['starts or stops a film'] === 2, 'with the rule off the window\'s press is left out as before: ' + JSON.stringify(old.rec.skipped));
  console.log('ok: a press that opens a window with a film in it is kept');
} finally { delete process.env.PRESERVE_OFF; await browser.close(); }
