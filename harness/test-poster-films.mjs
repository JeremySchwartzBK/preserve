// A film a visitor starts by its play button, put in the page only on the press (a theme's "deferred media" part):
// the copy keeps the part as it was before the press and, hidden beside it, the part with its film; a press of the
// button in the copy swaps the two and starts the film. A play button that opens a window instead is not pressed
// here, and one whose press brings no film leaves the page as it was. Mini Mad Things, 2026-12-23.
// Usage: node test-poster-films.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { posterFilms } = await import('./capture.mjs');
const { FILM_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0}deferred-media,dud-media{display:block;position:relative;width:300px;height:200px;margin:20px}
img{width:300px;height:200px;background:#ccc;display:block}button{position:absolute;left:120px;top:70px;width:60px;height:60px}video{position:absolute;inset:0;width:100%;height:100%}
#win{position:fixed;inset:0;background:#000;display:none}</style></head><body>
<deferred-media id="m1"><img alt="poster"><button aria-label="Play video one"></button><template><video muted loop src="https://films.example/film-one.mp4"></video></template></deferred-media>
<deferred-media id="m2"><img alt="poster"><button class="icon-btn" aria-label="Play media two"></button><template><video src="https://films.example/film-two.mp4"></video></template></deferred-media>
<dud-media id="m3"><img alt="poster"><button aria-label="Play"></button></dud-media>
<div id="plain" style="position:relative;width:300px;height:200px;margin:20px"><img alt="poster"><button id="opens" aria-label="Play video">x</button></div>
<div id="win"></div>
<script>
for (const m of document.querySelectorAll('deferred-media')) m.querySelector('button').addEventListener('click', () => { m.appendChild(m.querySelector('template').content.cloneNode(true)); m.querySelector('button').style.display = 'none'; m.classList.add('loaded'); });
window.pressed = [];
m3.querySelector('button').addEventListener('click', () => pressed.push('m3'));
opens.addEventListener('click', () => { pressed.push('plain'); win.style.display = 'block'; });
</script></body></html>`;

const browser = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.setContent(SITE); await sleep(200);
    const r = off ? null : await posterFilms(page, 'desktop');
    return { page, r };
  };
  const { page, r } = await run();
  assert.equal(r.n, 2, 'both films in waiting are recorded: ' + JSON.stringify(r));
  assert.equal(r.urls.length, 2, 'with their addresses, to be fetched: ' + JSON.stringify(r.urls));
  const st = () => page.evaluate(() => ({
    before: [...document.querySelectorAll('[data-pv-film]')].map((e) => [e.tagName, !!e.querySelector('[data-pv-film-b]'), !!e.querySelector('video'), e.getClientRects().length > 0, e.classList.contains('loaded')]),
    after: [...document.querySelectorAll('[data-pv-film-on]')].map((e) => [e.getClientRects().length > 0, [...e.querySelectorAll('video')].map((v) => [v.hasAttribute('data-pv-film-v'), v.hasAttribute('muted'), v.hasAttribute('loop'), v.hasAttribute('autoplay'), v.paused])]),
    left: document.querySelectorAll('[data-pv-film-b]').length, pressed: window.pressed, win: getComputedStyle(win).display, y: scrollY,
  }));
  const a = await st();
  assert.deepEqual(a.before, [['DEFERRED-MEDIA', true, false, true, false], ['DEFERRED-MEDIA', true, false, true, false]], 'the part as it was before the press shows, button and all: ' + JSON.stringify(a.before));
  assert.deepEqual(a.after, [[false, [[true, true, true, false, true]]], [false, [[true, false, false, false, true]]]], 'the part with its film waits hidden, the film stopped and as the site set it: ' + JSON.stringify(a.after));
  assert.equal(a.left, 2, 'only the two kept buttons carry the mark');
  assert.deepEqual(a.pressed, ['m3'], 'the button with no film behind it was tried and left; the one that opens a window was not pressed: ' + JSON.stringify(a.pressed));
  assert.equal(a.win, 'none'); assert.equal(a.y, 0, 'the page is back where it was');
  // The copy's script: a press swaps the two and starts the film.
  await page.evaluate((js) => { window.played = 0; HTMLMediaElement.prototype.play = function () { window.played++; return Promise.resolve(); }; (0, eval)(js); }, FILM_SCRIPT.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
  await page.click('[data-pv-film="0"] [data-pv-film-b]');
  const b = await page.evaluate(() => [document.querySelector('[data-pv-film="0"]').getClientRects().length > 0, document.querySelector('[data-pv-film-on="0"]').getClientRects().length > 0, document.querySelector('[data-pv-film-on="1"]').getClientRects().length > 0, window.played]);
  assert.deepEqual(b, [false, true, false, 1], 'pressed in the copy: the film part shows and its film is started, the other waits: ' + JSON.stringify(b));
  await page.close();
  const off = await run('posterFilms');
  assert.equal(await off.page.evaluate(() => document.querySelectorAll('[data-pv-film], [data-pv-film-on], [data-pv-film-b]').length), 0);
  delete process.env.PRESERVE_OFF;
  console.log('poster films: ok');
} finally { await browser.close(); }
