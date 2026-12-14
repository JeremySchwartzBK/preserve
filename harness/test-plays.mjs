// A box that plays a show by rewriting itself: prompts typed and deleted in turn, with each a picture switched on by
// an attribute, a reply typed and little icons put in one by one, then taken out (flora.ai's hero, 2026-12-14). The
// copy, without the site's code, showed one frozen moment. scenes() hands the box to swaps(), which hands it on to
// plays() (plays.mjs): one period is kept as texts with their times and as recorded states for the attributes and
// the elements that come and go; our stand-in plays it on one clock (build.mjs ACT_SCRIPT, kinds 'P' and 'p').
// Usage: node test-plays.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { scenes, swaps, CHURN_INIT } = await import('./capture.mjs');
const { plays } = await import('./plays.mjs');
const { ACT_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#hero{position:relative;width:700px;height:300px;margin:40px;background:#eee}.pic{position:absolute;right:20px;top:20px;width:200px;height:200px;opacity:0}.pic[data-on=true]{opacity:1}
.caret{display:inline-block;width:2px;height:1em;background:#000}.app{display:inline-block;width:18px;height:18px;background:#36c;margin-left:4px;font-size:0}</style></head><body>
<h1>Ask</h1><div id="hero"><div class="composer"><span class="prompt"><span id="p">Hey, <!-- --><span class="caret" data-typing="true"></span></span></span></div>
<div class="reply"><span class="line" id="line" data-on="false"><span id="r"></span></span></div>
<i class="pic" id="pic0" data-on="true" style="background:#c33"></i><i class="pic" id="pic1" data-on="false" style="background:#3c3"></i></div>
<div style="height:1200px"></div>
<script>
var P = ['make a poster', 'cut the film'], R = 'On it', k = 0, p = document.getElementById('p'), caret = p.lastChild, line = document.getElementById('line'), r = document.getElementById('r');
function later(ms) { return new Promise(function (f) { setTimeout(f, ms); }); }
async function round() {
  var s = P[k], t = document.createTextNode(''); p.insertBefore(t, caret); caret.setAttribute('data-typing', 'true');
  for (var i = 1; i <= s.length; i++) { t.data = s.slice(0, i); await later(40); }
  caret.setAttribute('data-typing', 'false'); await later(200);
  line.setAttribute('data-on', 'true'); r.appendChild(document.createTextNode(''));
  for (i = 1; i <= R.length; i++) { r.firstChild.data = R.slice(0, i); await later(40); }
  for (i = 0; i < 2; i++) { var a = document.createElement('span'); a.className = 'app'; a.textContent = ['01', '20'][k][i]; line.appendChild(a); await later(150); }
  await later(600);
  caret.setAttribute('data-typing', 'true'); r.removeChild(r.firstChild); [].slice.call(line.querySelectorAll('.app')).forEach(function (a) { line.removeChild(a); }); line.setAttribute('data-on', 'false');
  for (i = s.length - 1; i > 0; i--) { t.data = s.slice(0, i); await later(20); }
  p.removeChild(t); k = (k + 1) % P.length;
  document.getElementById('pic0').setAttribute('data-on', String(k === 0)); document.getElementById('pic1').setAttribute('data-on', String(k === 1));
  await later(200); round();
}
round();
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (q) => q.fulfill({ contentType: 'text/html', body: SITE }));
  const page = await ctx.newPage();
  await page.addInitScript(CHURN_INIT);
  await page.goto('https://site.test/');
  await sleep(5500);
  const sc = await scenes(page);
  assert.equal(sc.kept, 0, 'not a scene: ' + JSON.stringify(sc));
  const sw = await swaps(page);
  assert.equal(sw.kept, 0, 'not a swap of sets: ' + JSON.stringify(sw));
  assert.equal(sw.left[0] && sw.left[0].why, 'changes pictures or texts in place', JSON.stringify(sw));
  const r = await plays(page);
  assert.equal(r.kept, 1, JSON.stringify(r));
  const pl = r.plays[0];
  assert.ok(pl.T > 4000 && pl.T < 6500, 'one round of both prompts: ' + JSON.stringify(pl));
  assert.ok(pl.texts === 2 && pl.parts === 4 && pl.states >= 4, 'two texts, four icons (the one both prompts show stands first in one and second in the other), the states: ' + JSON.stringify(pl));
  // The page as saved: the site's own code gone, ours in.
  const html = await page.evaluate(() => { document.querySelectorAll('script:not([id^="preserve-"])').forEach((x) => x.remove()); return '<!doctype html>' + document.documentElement.outerHTML; });
  assert.equal((html.match(/class="app"/g) || []).length, 4, 'all four icons are in the page');
  await ctx.route('https://copy.test/**', (q) => q.fulfill({ contentType: 'text/html', body: html.replace('</body>', ACT_SCRIPT + '</body>') }));
  const copy = await ctx.newPage();
  await copy.goto('https://copy.test/');
  const look = () => copy.evaluate(() => ({ p: document.getElementById('p').textContent.replace(/^Hey, /, ''), hey: document.getElementById('p').textContent.indexOf('Hey, ') === 0, caretLast: document.getElementById('p').lastChild.className === 'caret', r: document.getElementById('r').textContent, 
    apps: [...document.querySelectorAll('.app')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent).join(''), line: document.getElementById('line').getAttribute('data-on'),
    pic: ['pic0', 'pic1'].filter((i) => getComputedStyle(document.getElementById(i)).opacity === '1').join(','), typing: document.querySelector('.caret').getAttribute('data-typing') }));
  const seen = [], t0 = Date.now();
  while (Date.now() - t0 < pl.T * 2 + 600) { seen.push(await look()); await sleep(30); }
  const has = (f) => seen.some(f);
  for (const [s, pic, apps] of [['make a poster', 'pic0', '01'], ['cut the film', 'pic1', '20']]) {
    assert.ok(has((x) => x.p === s && x.pic === pic && x.r === 'On it' && x.apps === apps && x.line === 'true' && x.typing === 'false'), `"${s}" is typed out with its picture, the reply and both icons`);
    assert.ok(has((x) => x.p === s.slice(0, 5) && x.pic === pic), `"${s}" is typed letter by letter`);
    assert.ok(has((x) => x.p === s && x.r === 'On it' && x.apps === apps[0]), 'the icons come one by one');
  }
  assert.ok(has((x) => x.p === '' && x.r === '' && x.apps === ''), 'and it is all taken away between prompts');
  assert.ok(seen.every((x) => x.caretLast), 'the caret stays behind the text');
  assert.ok(seen.every((x) => x.hey), 'the words that stay (a second piece of text in the same part, as React writes them) stay');
  assert.ok(seen.every((x) => x.pic === 'pic0' || x.pic === 'pic1'), 'one picture at a time');
  // Twice round: each prompt typed out twice (the clock goes round).
  let runs = 0, was = false; for (const x of seen) { const is = x.p === 'make a poster' && x.r === 'On it'; if (is && !was) runs++; was = is; }
  assert.ok(runs >= 2, 'it plays round again: ' + runs);
  // Held still (the check's photographs, a visitor who asked for less motion): the moment saved, staying.
  const still = await ctx.newPage(); await still.addInitScript(() => { window.__pvStill = true; });
  await still.goto('https://copy.test/'); const a = await still.evaluate(() => document.getElementById('hero').innerText); await sleep(1500);
  assert.equal(await still.evaluate(() => document.getElementById('hero').innerText), a, 'held still');
  console.log('plays: ok', JSON.stringify(r.plays));
} finally { await browser.close(); }
process.exit(0);
