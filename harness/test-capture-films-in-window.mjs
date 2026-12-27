// A loader that plays whichever of its films are in the window: the ones "the site played" are only those that were
// in the window when capture looked, so the copy's row, saved back at its start, showed still films where the live
// page plays them (Little Cup Coffee's Instagram row, Shopify working set 2026-12-22). All the like of a played one
// are marked, and the copy plays each while it is in the window. Usage: node test-capture-films-in-window.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { fillEmptiedVideos } from './capture.mjs';
import { VIO_SCRIPT } from './build.mjs';
const html = `<!doctype html><style>body{margin:0}.gap{height:1500px}.row{display:flex;overflow-x:auto;width:800px}.row div{flex:none;width:300px}video{display:block;width:260px;height:300px;background:#ccc}</style>
<div class="gap"></div><div class="row">${[0, 1, 2, 3, 4].map((i) => `<div class="cell"><video id="v${i}" class="film" preload="none" data-src="/clips/${i}.mp4"${i === 3 ? ' data-pv-played autoplay muted loop' : ''}></video></div>`).join('')}</div>
<video id="other" class="hero" preload="none" data-src="/clips/h.mp4"></video><div class="gap"></div>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.setContent(html);
  await p.evaluate(() => { document.getElementById('v3').loop = true; });
  await p.evaluate(fillEmptiedVideos);
  const tags = await p.evaluate(() => [...document.querySelectorAll('video')].map((v) => [v.id, v.hasAttribute('data-pv-vio'), v.hasAttribute('autoplay'), v.hasAttribute('muted'), v.hasAttribute('loop')]));
  for (const t of tags.slice(0, 5)) assert.deepEqual(t.slice(1), [true, false, true, true], 'every film of the row plays in the window, none by itself: ' + JSON.stringify(t));
  assert.deepEqual(tags[5].slice(1), [false, false, false, false], 'a film of another kind is left alone');
  // The copy: play and pause counted (there is no film file here).
  const c = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const stub = '<script>window.__on={};HTMLMediaElement.prototype.play=function(){window.__on[this.id]=1;return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){window.__on[this.id]=0}</scr' + 'ipt>';
  await c.setContent((await p.content()).replace('<body>', '<body>' + stub).replace('</body>', VIO_SCRIPT + '</body>')); await sleep(300);
  const on = () => c.evaluate(() => Object.entries(window.__on).filter(([, v]) => v).map(([k]) => k).sort().join(','));
  assert.equal(await on(), '', 'below the window nothing plays');
  await c.evaluate(() => scrollTo(0, 1300)); await sleep(400);
  assert.equal(await on(), 'v0,v1,v2', 'the films in the window play');
  await c.evaluate(() => { document.querySelector('.row').scrollLeft = 700; }); await sleep(400);
  assert.equal(await on(), 'v2,v3,v4', 'and the ones the row brings in, while those that left stop');
  // One that plays goes on while any of it shows, and stops when all of it has left (airconhireaus.com.au, 2026-12-26).
  await c.evaluate(() => scrollTo(0, 1500 + 300 - 40)); await sleep(400);
  assert.equal(await on(), 'v2,v3,v4', 'a strip of the playing films still in the window: they go on');
  await c.evaluate(() => scrollTo(0, 1500 + 300 + 50)); await sleep(400);
  assert.equal(await on(), '', 'all of them out of the window: they stop');
  await c.evaluate(() => scrollTo(0, 1500 + 300 - 40)); await sleep(400);
  assert.equal(await on(), '', 'and a strip coming back in does not start them');
  await c.evaluate(() => { window.__on = {}; scrollTo(0, 1300); }); await sleep(400);
  assert.equal(await on(), 'v2,v3,v4', 'a quarter does');
  {
    const o = await b.newPage({ viewport: { width: 1000, height: 700 } });
    await o.setContent((await p.content()).replace('<body>', '<body>' + stub + '<script>window.__pvVioQuarterStop=true</scr' + 'ipt>').replace('</body>', VIO_SCRIPT + '</body>')); await sleep(300);
    await o.evaluate(() => scrollTo(0, 1300)); await sleep(400);
    await o.evaluate(() => scrollTo(0, 1500 + 300 - 40)); await sleep(400);
    assert.equal(await o.evaluate(() => Object.values(window.__on).filter(Boolean).length), 0, 'switched back: they stop under a quarter');
    await o.close();
  }
  // A row of silent looping films with their addresses on them, of which the site played some: the rest play in the
  // window too, and their files are asked for. Films with controls, with sound, or fewer than three of a kind are left.
  const mk = async (like) => {
    const q = await b.newPage({ viewport: { width: 1000, height: 700 } });
    await q.setContent(`<!doctype html><div class="row">${[0, 1, 2, 3].map((i) => `<div class="cell"><video id="w${i}" class="clip" preload="none" loop muted${i === 1 ? ' data-pv-played autoplay' : ''}${i === 3 ? ' controls' : ''}><source src="https://films.example/w${i}.mp4"></video></div>`).join('')}</div>
      <p><video id="pair0" class="duo" loop muted src="https://films.example/p0.mp4" data-pv-played autoplay></video><video id="pair1" class="duo" loop muted src="https://films.example/p1.mp4"></video></p>`);
    const urls = await q.evaluate(fillEmptiedVideos, like);
    const marks = await q.evaluate(() => [...document.querySelectorAll('video')].filter((v) => v.hasAttribute('data-pv-vio')).map((v) => v.id).join(','));
    await q.close(); return [marks, urls.join(',')];
  };
  assert.deepEqual(await mk(true), ['w0,w2', 'https://films.example/w0.mp4,https://films.example/w2.mp4'], 'the unplayed films of a played row play in the window and are fetched');
  assert.deepEqual(await mk(false), ['', ''], 'rule off: left still');
  console.log('films in window: ok');
} finally { await b.close(); }
process.exit(0);
