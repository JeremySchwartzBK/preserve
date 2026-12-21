// A class name the site's own script gives a part for the room it has follows the visitor's window in the copy too
// (capture.mjs widthSizes + build.mjs WIDTH_SIZES_SCRIPT). A film player was marked "medium" from a certain width up,
// with a bigger play button; the copy kept the mark of the capture window, so in a narrower window its play button
// stood almost twice the size of the live one (spot check 3, 2026-12-17, gap row 248). A name that stays once given (a
// part marked as seen), or that comes and goes by itself, is the page moving on and gets no table.
// Usage: node test-width-classes.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { widthSizes } from './capture.mjs';
import { WIDTH_SIZES_SCRIPT } from './build.mjs';

const BODY = `<style>body{margin:0}#player{width:45%;height:200px;background:#222;position:relative}#play{position:absolute;left:10px;top:10px;width:44px;height:44px;background:#fff}
#player.player--medium #play{width:80px;height:80px}#form{width:30%;height:40px;background:#ccc}#form.narrow{height:90px}</style>
<div id="player" class="player"><div id="play"></div></div>
<div id="form" class="form" style="margin-top:8px"></div><p id="seen" class="note">Words</p><p id="tick" class="note">More</p><p id="plain" class="note">Plain</p>`;
const SITE = `<!doctype html><body>${BODY}<script>
function lay(){var p=document.getElementById('player');p.classList.toggle('player--medium',p.offsetWidth>=500);var f=document.getElementById('form');f.classList.toggle('narrow',f.offsetWidth<400)}
lay();addEventListener('resize',lay);addEventListener('resize',function(){document.getElementById('seen').classList.add('was-seen')});
setInterval(function(){document.getElementById('tick').classList.toggle('on')},130);</script></body>`;
const look = () => ({ player: document.getElementById('player').classList.contains('player--medium'), play: document.getElementById('play').offsetWidth, form: document.getElementById('form').offsetHeight });

const browser = await launch();
try {
  const live = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await live.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await live.goto('https://site.test/'); await sleep(300);
  assert.deepEqual(await live.evaluate(look), { player: true, play: 80, form: 40 }, 'the made-up page at its own width');
  const info = await widthSizes(live, 'desktop');
  assert.equal(live.viewportSize().width, 1440, 'the window is back at its own width');
  assert.equal(info.classes, 2, 'two class names follow the window: the player\'s and the form\'s');
  const marks = await live.evaluate(() => { const t = (id) => { const e = document.getElementById(id); return e.hasAttribute('data-pv-ws') ? JSON.parse(e.getAttribute('data-pv-ws')) : null; }; return { player: t('player'), form: t('form'), seen: t('seen'), tick: t('tick'), plain: t('plain'), cls: document.getElementById('player').className }; });
  assert.ok(marks.player && marks.player['.player--medium'], 'the player carries a table for its name');
  assert.ok(marks.form && marks.form['.narrow'], 'so does a part that also has a written style');
  assert.equal(marks.seen, null, 'a name that stays once given gets no table');
  assert.equal(marks.tick, null, 'nor one that comes and goes by itself');
  assert.equal(marks.plain, null, 'nor a part whose names never change');
  assert.equal(marks.cls, 'player player--medium', 'the page is saved with the names of its own width');
  // The player is 45% of the window: the name switches at 500 px, a window about 1111 wide.
  const T = marks.player['.player--medium'], i = T.findIndex((r) => r[1] === '1');
  assert.ok(i > 0 && T[i - 1][1] === '' && T[i - 1][0] < 1112 && T[i][0] >= 1111 && T[i][0] - T[i - 1][0] <= 40, `the switch is placed near 1111 (${JSON.stringify(T)})`);
  // The copy: the page as saved (its scripts gone), plus our script.
  const saved = await live.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); return document.body.innerHTML; });
  const copy = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await copy.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body>${saved}${WIDTH_SIZES_SCRIPT}</body>` }));
  await copy.goto('https://copy.test/');
  assert.equal(await copy.evaluate(() => document.getElementById('player').hasAttribute('data-pv-wfit')), true, 'the part is marked for our stylesheet step');
  for (const w of [1440, 1024, 1090, 1140, 1300, 1200, 1900, 2560, 1000]) {
    await live.setViewportSize({ width: w, height: 900 }); await copy.setViewportSize({ width: w, height: 900 }); await sleep(250);
    assert.deepEqual(await copy.evaluate(look), await live.evaluate(look), `the copy matches the live page at ${w} wide`);
  }
  // A name something else has switched since is no longer ours (a player of our own that takes the part over).
  await copy.setViewportSize({ width: 1440, height: 900 }); await sleep(250);
  await copy.evaluate(() => document.getElementById('player').classList.remove('player--medium'));
  await copy.setViewportSize({ width: 1500, height: 900 }); await sleep(250);
  assert.equal(await copy.evaluate(() => document.getElementById('player').classList.contains('player--medium')), false, 'a name switched by someone else is left to them');
  console.log('ok: class names that follow the window follow it in the copy');
} finally { await browser.close(); }
