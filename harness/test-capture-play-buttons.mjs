// A card with one silent film and a small round button whose label says "Play media": the site's script starts and
// stops the film on a press. Our presses leave play buttons alone and the script is gone, so in the copy the press
// did nothing (Mini Mad Things' phone page, eight of them: Shopify working set, 2026-12-23). The button and its
// film are marked, and the copy's stand-in starts and stops the film. Usage: node test-capture-play-buttons.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { markPlayButtons } from './capture.mjs';
import { PLAYBTN_SCRIPT } from './build.mjs';
const card = (id, more = '', v = '') => `<div class="card" id="${id}"><div class="media"><video class="film" preload="none" src="/clips/${id}.mp4" loop muted ${v}></video></div><div class="bar"><button class="round" aria-label="Play media"><svg width="10" height="10"></svg></button>${more}</div></div>`;
const html = `<!doctype html><style>body{margin:0}.card{width:300px}video{display:block;width:260px;height:300px;background:#ccc}</style>
${card('a')}${card('b', '<button class="cart" aria-label="Add to cart">+</button>')}${card('c', '', 'autoplay')}${card('d', '', 'controls')}
<div class="card" id="e"><video src="/clips/e1.mp4"></video><video src="/clips/e2.mp4"></video><button aria-label="Play video">Play</button></div>
<div class="card" id="f"><div class="media"><video preload="none" src="/clips/f.mp4"></video></div><button aria-label="Play media" data-pv-at="7">Play</button></div>
<button id="lone" aria-label="Play the game">Play</button>
<div class="card" id="hero"><div class="media"><video class="film" preload="none" src="/clips/hero.mp4" loop muted autoplay></video></div><button class="open-film" aria-label="Play video">Play</button></div>
<div class="card" id="g"><div class="media"><video class="film" preload="none" src="/clips/g.mp4" loop muted></video></div><button class="round" aria-label="Play media" style="display: none;">Play</button></div>
<div class="card" id="k"><div class="media"><video class="film" preload="none" src="/clips/k.mp4" loop muted></video></div><button class="big" aria-label="Play media" style="display: none;">Play</button><button class="small" aria-label="Play media">Play</button></div>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto('about:blank'); await p.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('https://site.test/');
  // With the rule for buttons of a kind off: the film that starts by itself (c) keeps no button, as before.
  const off = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await off.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await off.goto('https://site.test/');
  await off.evaluate(() => { window.__pvNoPlayKin = 1; }); await off.evaluate(markPlayButtons);
  assert.deepEqual(await off.evaluate(() => [...document.querySelectorAll('[data-pv-vplay]')].map((x) => x.closest('.card')?.id)), ['a', 'b', 'g', 'k'], 'rule off: only films that wait');
  await off.close();
  const urls = await p.evaluate(markPlayButtons);
  assert.deepEqual(urls, ['https://site.test/clips/a.mp4', 'https://site.test/clips/b.mp4', 'https://site.test/clips/g.mp4', 'https://site.test/clips/k.mp4', 'https://site.test/clips/c.mp4'], 'the films a play button stands beside are returned: ' + urls);
  const marks = await p.evaluate(() => [...document.querySelectorAll('[data-pv-vplay]')].map((x) => x.closest('.card')?.id + ':' + x.getAttribute('aria-label')));
  assert.deepEqual(marks, ['a:Play media', 'b:Play media', 'c:Play media', 'g:Play media', 'k:Play media'], 'only a play button beside one film that waits for it: not one beside a film that starts by itself, shows its own controls, sits with a second film, is answered by a recorded press, or has no film: ' + marks);
  assert.equal(await p.evaluate(() => document.querySelectorAll('video[data-pv-vbtn]').length), 5, 'a film already running keeps its button where the button is one of a kind with tied ones (c); a lone one of another kind does not (hero)');
  assert.deepEqual(await p.evaluate(() => { const g = document.querySelector('#g button'); return [g.getAttribute('data-pv-vplay'), getComputedStyle(g).display !== 'none']; }), ['h', true], 'a button the site hid once its film loaded is shown again over the still film');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#k button')].map((x) => x.className + ':' + x.getAttribute('data-pv-vplay') + ':' + (getComputedStyle(x).display !== 'none'))), ['big:null:false', 'small::true'], 'a hidden button is left hidden where the film has another play button that shows');
  const off2 = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await off2.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html })); await off2.goto('https://site.test/');
  await off2.evaluate(() => { window.__pvNoPlayOther = 1; }); await off2.evaluate(markPlayButtons);
  assert.equal(await off2.evaluate(() => document.querySelector('#k .big').getAttribute('data-pv-vplay')), 'h', 'that rule off: the hidden one is shown again, as before');
  await off2.close();
  // The copy: the stand-in starts and stops the film (no film file here, so play and pause are counted).
  const c = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const stub = '<script>window.__on={};Object.defineProperty(HTMLMediaElement.prototype,"paused",{get:function(){return !window.__on[this.getAttribute("src")]}});HTMLMediaElement.prototype.play=function(){window.__on[this.getAttribute("src")]=1;return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){window.__on[this.getAttribute("src")]=0}</scr' + 'ipt>';
  await c.setContent((await p.content()).replace('<body>', '<body>' + stub).replace('</body>', PLAYBTN_SCRIPT + '</body>')); await sleep(200);
  const on = () => c.evaluate(() => Object.entries(window.__on).filter(([, v]) => v).map(([k]) => k).sort().join(','));
  await c.click('#a button.round svg'); assert.equal(await on(), '/clips/a.mp4', 'a press starts its film');
  await c.click('#b button.round'); assert.equal(await on(), '/clips/a.mp4,/clips/b.mp4', 'each button its own');
  await c.click('#a button.round'); assert.equal(await on(), '/clips/b.mp4', 'the next press stops it');
  await c.click('#hero button'); assert.equal(await on(), '/clips/b.mp4', 'an unmarked button does nothing of ours');
  await c.click('#c button.round'); assert.equal(await on(), '/clips/b.mp4,/clips/c.mp4', 'the button of a film saved running starts it when it stands still');
  await c.click('#c button.round'); assert.equal(await on(), '/clips/b.mp4', 'and stops it');
  const shown = () => c.evaluate(() => getComputedStyle(document.querySelector('#g button')).display !== 'none');
  await c.click('#g button'); assert.deepEqual([await on(), await shown()], ['/clips/b.mp4,/clips/g.mp4', false], 'that button starts its film and hides while it plays');
  await c.click('#g video'); assert.deepEqual([await on(), await shown()], ['/clips/b.mp4', true], 'a press on the playing film stops it and the button is back');
  console.log('capture play buttons: ok');
} finally { await b.close(); }
