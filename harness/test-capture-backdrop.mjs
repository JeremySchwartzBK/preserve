// A section background a plugin pins behind the page and fades in as its section comes up (Naughty Nancy, 2026-11-28)
// is replayed in step with the scroll (capture.mjs scrollLinked), not popped on at one point like a "back to top"
// button (scrollShown), which still is.
// Usage: node test-capture-backdrop.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { scrollShown, scrollLinked } from './capture.mjs';

const html = `<!doctype html><style>body{margin:0}section{height:1400px;position:relative}
.bg{position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none}
#up{position:fixed;right:20px;bottom:20px;width:40px;height:40px;background:#000;display:none}</style>
<section id="s0"><div class="bg" style="background:#fc8;opacity:1"></div></section>
<section id="s1"><div class="bg" id="b1" style="background:#8cf;opacity:0"></div></section>
<section id="s2"><div class="bg" id="b2" style="background:#c8f;opacity:0"></div></section>
<section id="s3"></section>
<a id="up" href="#"></a>
<script>function f(){[1,2].forEach(function(i){var s=document.getElementById('s'+i),t=s.getBoundingClientRect().top;
var k=Math.min(1,Math.max(0,(200-t)/200));document.getElementById('b'+i).style.opacity=String(k)});
document.getElementById('up').style.display=scrollY>600?'block':'none'}
addEventListener('scroll',f);f()</script>`;

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.setContent(html);
await scrollShown(page);
await scrollLinked(page);
const got = await page.evaluate(() => ({
  up: document.getElementById('up').getAttribute('data-pv-scrollshow'),
  b1: [document.getElementById('b1').getAttribute('data-pv-scrollshow'), document.getElementById('b1').getAttribute('data-pv-scroll')],
  b2: [document.getElementById('b2').getAttribute('data-pv-scrollshow'), document.getElementById('b2').getAttribute('data-pv-scroll')],
}));
process.env.PRESERVE_PLATFORM = 'shopify';
// One whose way OUT as the page opened was saved as its opening loses that (Steeltown Garage, 2027-01-02); one that comes in
// keeps its own. And an invisible captcha's answer field, drawn as a white box by the theme, is emptied; a visible one stays.
const { quietCaptchas } = await import('./capture.mjs');
const opens = {};
for (const off of ['', 'leavingOpening']) {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const rv = (from, to) => JSON.stringify({ a: [{ k: [{ offset: 0, ...from }, { offset: 1, ...to }], d: 300 }], f: -3, st: 34 });
  await p.setContent(`<!doctype html><style>body{margin:0;height:5000px}button{position:fixed;right:20px;width:40px;height:40px;opacity:0}[data-on] button{opacity:1}</style><button id="gone" style="bottom:20px" data-pv-reveal='${rv({ transform: 'none' }, { transform: 'scale(0)' })}'></button><button id="comes" style="bottom:80px" data-pv-reveal='${rv({ opacity: '0' }, { opacity: '1' })}'></button>
<div class="h-captcha" data-size="invisible" id="q"><iframe></iframe><textarea name="h-captcha-response"></textarea></div><div class="h-captcha" id="v"><iframe></iframe><textarea name="h-captcha-response"></textarea></div>
<script>addEventListener('scroll',function(){document.body.toggleAttribute('data-on',scrollY>100)})</script>`);
  await scrollShown(p); const n = await p.evaluate(quietCaptchas);
  opens[off] = await p.evaluate((n) => [...['gone', 'comes'].map((i) => +document.getElementById(i).hasAttribute('data-pv-reveal')), ...['gone', 'comes'].map((i) => +document.getElementById(i).hasAttribute('data-pv-scrollshow')), n, document.getElementById('q').childElementCount, document.getElementById('v').childElementCount].join(), n); await p.close();
}
delete process.env.PRESERVE_OFF;
// One that waits under the window's edge and rises as it shows, twice as tall (Skinolift, 2027-01-01), does so in the copy.
const { SCROLL_SHOW_SCRIPT } = await import('./build.mjs');
process.env.PRESERVE_PLATFORM = 'shopify';
const rise = [];
for (const off of ['', 'scrollShowPlace']) {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0;height:5000px}#up{position:fixed;right:20px;bottom:20px;width:40px;border:0;background:#000;transition:all .3s}</style><button id="up" style="transform:translateY(200%);opacity:0;height:50px"></button>
<script>addEventListener('scroll',function(){var u=document.getElementById('up').style,v=scrollY>100;u.transform=v?'translateY(0px)':'translateY(200%)';u.opacity=v?1:0;u.height=v?'100px':'50px'})</script>`);
  await scrollShown(p); const saved = await p.evaluate(() => { document.querySelectorAll('script').forEach((e) => e.remove()); return '<!doctype html>' + document.documentElement.outerHTML; }); await p.close();
  const c = await browser.newPage({ viewport: { width: 1280, height: 800 } }); await c.setContent(saved + SCROLL_SHOW_SCRIPT);
  const at = async (y) => { await c.evaluate((y) => scrollTo(0, y), y); await c.waitForTimeout(600); return c.evaluate(() => { const e = document.getElementById('up'), r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), getComputedStyle(e).opacity].join(); }); };
  rise.push([await at(0), await at(1500), await at(0)]); await c.close();
}
// One that stays in the window but moves up from its edge by a rule of the mark that shows it (B2B Lifelikes, 2027-01-01),
// faded out at the top or not drawn there at all, stands where the site's does, in a window of another height too.
const lift = {};
for (const [hid, off] of [['opacity:0', ''], ['display:none', ''], ['opacity:0;transform:translateY(40px)', ''], ['opacity:0', 'scrollShowEdge']]) {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0;height:1500px}#up{position:fixed;right:30px;bottom:10px;width:44px;height:44px;border:0;background:#000;${hid};transition:bottom .3s}[data-on] #up{display:block;opacity:1;bottom:90px;transform:none}</style><div id="w"><button id="up"></button></div>
<script>addEventListener('scroll',function(){document.getElementById('w').toggleAttribute('data-on',scrollY>100)})</script>`);
  await scrollShown(p); const saved = await p.evaluate(() => { document.querySelectorAll('script').forEach((e) => e.remove()); return '<!doctype html>' + document.documentElement.outerHTML; }); await p.close();
  const c = await browser.newPage({ viewport: { width: 1280, height: 700 } }); await c.setContent(saved + SCROLL_SHOW_SCRIPT);
  await c.evaluate(() => scrollTo(0, 700)); await c.waitForTimeout(700);
  lift[hid + off] = await c.evaluate(() => { const r = document.getElementById('up').getBoundingClientRect(); return [Math.round(innerHeight - r.bottom), Math.round(innerWidth - r.right)].join(); }); await c.close();
}
// Its press goes back to the top: noted also where the way up takes long, and where a clear layer lies over the button.
const ups = {};
for (const [how, off] of [['slow', ''], ['covered', ''], ['slow', 'scrollShowWait'], ['dead', '']]) {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0;height:5000px}#up{position:fixed;right:30px;bottom:10px;width:44px;height:44px;opacity:0}</style>${how === 'covered' ? '<div id="up"><button style="width:44px;height:44px"></button></div>' : '<button id="up"></button>'}${how === 'covered' ? '<div style="position:fixed;inset:0;z-index:9"></div>' : ''}
<script>var u=document.getElementById('up');addEventListener('scroll',function(){u.style.opacity=scrollY>100?1:0});
${how === 'dead' ? '' : `(u.firstElementChild||u).onclick=function(){var t=setInterval(function(){scrollTo(0,scrollY-${how === 'slow' ? 40 : 400});if(scrollY<1)clearInterval(t)},50)}`}</script>`);
  ups[how + off] = (await scrollShown(p))[0]?.top || 0; await p.close();
}
// The check's own comparison of that button (top-button.mjs): missing, dead, standing elsewhere, or as on the live page; a
// floating button of another name is never pressed.
const { readTopButton, topButtonFault } = await import('./top-button.mjs');
const topb = async (style, act, name = 'btn--scroll-top') => { const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.setContent(`<!doctype html><style>body{margin:0;height:4000px}button{position:fixed;right:20px;bottom:20px;width:44px;height:44px;${style}}</style><button class="${name}"></button><script>document.querySelector('button').onclick=function(){window.hit=1;${act}}</script>`);
  const r = await readTopButton(p); r.hit = await p.evaluate(() => window.hit || 0); await p.close(); return r; };
const up = "scrollTo({top:0,behavior:'smooth'})", [live, dead, low, away, chat] = await Promise.all([topb('', up), topb('', ''), topb('bottom:100px', up), topb('display:none', up), topb('', up, 'chat-bubble')]);
// And its comparison of the header's search button (search-button.mjs): opens a box, does nothing, goes to its own page.
const { readSearchButton, searchDead } = await import('./search-button.mjs');
const find = async (act, head = '<a href="/search">Search</a>') => { const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await p.route('https://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><header>${head}</header><div id="box" style="display:none"><input type="search" name="q"></div><script>document.querySelector('header').onclick=function(e){${act}}</script>` }));
  await p.goto('https://shop.test/'); const r = (await readSearchButton(p)).state; await p.close(); return r; };
const shows = "e.preventDefault();document.getElementById('box').style.display='block'";
const finds = await Promise.all([find(shows), find('e.preventDefault()'), find(''), find(shows, '<button class="header__searchToggle">o</button>'), find(shows, '<a href="/pages/research">Research</a>')]);
// And of the player bar on films at rest (Aruwant): shown in the copy only; shown on both; another number of films.
const { readFilmBars, filmBarShows } = await import('./search-button.mjs');
const film = async (...a) => { const p = await browser.newPage({ viewport: { width: 1280, height: 800 } }); await p.setContent(a.map((x) => `<video ${x} style="width:400px;height:200px"></video>`).join('')); const r = await readFilmBars(p); await p.close(); return r; };
const [bare, bar] = await Promise.all([film(''), film('controls')]);
delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
await browser.close();
assert.ok(got.up, 'the back-to-top button still shows once you scroll down');
for (const k of ['b1', 'b2']) {
  assert.equal(got[k][0], null, `${k}: a screen-filling backdrop is not treated as a button`);
  assert.ok(got[k][1], `${k}: its fade is replayed with the scroll`);
  const pts = JSON.parse(got[k][1]);
  assert.ok(pts.some((p) => p[2] < 0.05) && pts.some((p) => p[2] > 0.95), `${k}: it goes from hidden to shown (${got[k][1]})`);
}
assert.deepEqual(opens, { '': '0,1,1,1,1,0,2', leavingOpening: '1,1,1,1,1,0,2' }, JSON.stringify(opens));
assert.deepEqual(rise[0], ['830,50,0', '680,100,1', '830,50,0'], 'it rises into the window and goes back: ' + rise[0].join(' | '));
assert.equal(rise[1][1], '830,50,1', 'the rule off: it stays under the edge, as before: ' + rise[1].join(' | '));
assert.equal(lift['opacity:0'], '90,30', 'it stands where the site lifts it to');
assert.equal(lift['display:none'], '90,30', 'so does one not drawn at the top');
assert.equal(lift['opacity:0;transform:translateY(40px)'], '90,30', 'and one shifted down while it waits (Guests on Earth)');
assert.equal(lift['opacity:0scrollShowEdge'], '10,30', 'the rule off: it stays low, as before');
assert.deepEqual(ups, { slow: 1, covered: 1, slowscrollShowWait: 0, dead: 0 }, 'which presses go back to the top: ' + JSON.stringify(ups));
assert.deepEqual([live, dead, low, away].map((c) => topButtonFault(live, c)), [null, 'dead', 'misplaced', 'gone'], JSON.stringify([live, dead, low, away]));
assert.ok(chat.state === 'none' && !chat.hit && topButtonFault(chat, away) === null, 'a button of another name is left alone: ' + JSON.stringify(chat));
assert.deepEqual(finds, ['opens', 'nothing', 'leaves', 'opens', 'none'], JSON.stringify(finds));
assert.ok(searchDead({ state: 'opens' }, { state: 'nothing' }) && !searchDead({ state: 'leaves' }, { state: 'nothing' }) && !searchDead({ state: 'opens' }, { state: 'opens' }));
assert.deepEqual([filmBarShows(bare, bar), filmBarShows(bar, bar), filmBarShows(bare, bare), filmBarShows(bar, bare), filmBarShows(null, bar), filmBarShows(bare, { films: 2, bars: 1 })], [true, false, false, false, false, false], JSON.stringify([bare, bar]));
console.log('capture-backdrop: ok');
