// A window a press opens is kept with what it held while open. Some sites empty such a window before taking it out:
// ramp.com's "Watch video" window lost its player as it closed during the press test, so the copy opened an empty dark
// sheet with only the close button (2026-12-14). What an added part held at its fullest is noted while it is open, and
// what has gone missing since goes back in its place.
// Usage: node test-acts-emptied.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}#play{margin:200px 300px;width:200px;height:60px}
.win{position:fixed;left:0;top:0;width:100%;height:100%;background:rgba(0,0,0,.8)}.box{position:absolute;left:10%;top:10%;width:80%;height:80%}
.player{width:100%;height:100%;background:#246;color:#fff}.x{position:absolute;right:-30px;top:0;width:28px;height:28px}.gap{height:1500px}</style></head>
<body><button id="play" aria-label="Play the film">Watch the film</button><div class="gap"></div>
<script>(function () {
  var win = null;
  var open = function () {
    win = document.createElement('div'); win.className = 'win'; win.setAttribute('role', 'dialog');
    win.innerHTML = '<div class="box"><div class="player"><svg width="40" height="40"><circle cx="20" cy="20" r="18"></circle></svg> The film plays here, with its own buttons underneath.</div><button class="x" aria-label="Close">x</button></div>';
    // Drawn by an app framework, which keeps its own notes on each part (our tests leave closing to the page then).
    [win].concat([].slice.call(win.querySelectorAll('*'))).forEach(function (n) { n['__fwNode$x1'] = { owner: 1 }; });
    document.body.appendChild(win); win.querySelector('.x').addEventListener('click', shut);
  };
  // Closing takes the player out first, then the window a moment later.
  var shut = function () { if (!win) return; var w = win; win = null; w.querySelector('.player').remove(); setTimeout(function () { w.remove(); }, 60); };
  document.getElementById('play').addEventListener('click', function () { if (win) shut(); else open(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });
})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const now = await page.evaluate(() => { const w = document.querySelector('.win[data-pv-hide]'); return { kept: !!w, players: w ? w.querySelectorAll('.player').length : 0, order: w ? [...w.querySelector('.box').children].map((e) => e.className).join(',') : '', shown: w ? getComputedStyle(w).display : '', acts: (document.getElementById('preserve-acts-data') || {}).textContent || '' }; });
  assert.ok(rec.kept >= 1, 'the press was kept: ' + JSON.stringify(rec));
  assert.ok(now.kept && now.shown === 'none', 'its window is in the page, hidden until pressed: ' + JSON.stringify(now));
  assert.equal(now.players, 1, 'with its player back inside, once: ' + JSON.stringify(now));
  assert.equal(now.order, 'player,x', 'and in its place, before the close button');
} finally { await browser.close(); }
console.log('acts-emptied: ok');
