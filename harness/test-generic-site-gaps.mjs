// Three misses from a site not built on Squarespace (Lantern, 2026-12-08), each a general case:
// 1. A link inside a link (a card's rich text starting with an empty link): read back from text, the outer link closed
//    early and the card's content spilled out of its box. The saved page turns the inner one into a span.
// 2. A box called "header" inside the page's <header>: the class the scroll put on the outer <header> was missed.
// 3. A consent banner's dimmed layer over the whole phone page, and a menu that a second, different button closes:
//    the menu was never recorded. Once pressing reached the page, a bar's close button removed the bar for good: what
//    our presses take out goes back.
// Usage: node test-generic-site-gaps.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { headerScroll, snapshotDom } from './capture.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

const b = await launch();
try {
  // 1. Nested links.
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await p.setContent('<!doctype html><html><body><div id="slot"></div></body></html>');
  await p.evaluate(() => {
    const outer = document.createElement('a'); outer.href = '/case'; outer.className = 'card';
    const h = document.createElement('h2'); const inner = document.createElement('a'); inner.className = 'rt'; inner.href = '/x';
    h.append(inner, 'Title'); const d = document.createElement('div'); d.className = 'desc'; d.textContent = 'Text';
    outer.append(h, d); document.getElementById('slot').append(outer);
  });
  const html = await p.evaluate(`(${snapshotDom})()`);
  const q = await b.newPage(); await q.setContent(html);
  assert.equal(await q.evaluate(() => document.querySelectorAll('a.card').length), 1, 'one card link');
  assert.equal(await q.evaluate(() => !!document.querySelector('a.card .desc')), true, 'the description stays inside the card');
  assert.equal(await q.evaluate(() => document.querySelector('a.card span.rt')?.hasAttribute('href')), false, 'the inner link is a span without an address');

  // 2. Header with a "header" box inside.
  await p.setContent(`<!doctype html><html><head><style>body{margin:0;height:4000px}header{position:absolute;top:0;left:0;right:0;height:80px}.sticky{position:fixed;background:navy}</style></head><body>
<header class="site"><div id="header"><a>Logo</a></div></header>
<script>addEventListener('scroll',function(){document.querySelector('header').classList.toggle('sticky',scrollY>=100)})</script></body></html>`);
  const r = await headerScroll(p);
  assert.deepEqual(r.marks, ['sticky@100'], JSON.stringify(r));
  assert.equal(await p.evaluate(() => document.querySelector('header').getAttribute('data-pv-hscroll')), '[["sticky",100]]');

  // 3. A phone menu behind a consent layer, closed by its own button.
  const SITE = `<!doctype html><html><head><style>body{margin:0;height:3000px;font:16px sans-serif}
.open-btn{width:44px;height:44px;margin:20px} nav{display:none;position:fixed;inset:0;background:#c33} nav.act{display:block}
.mbtn.x{width:44px;height:44px;margin:20px}
#onetrust-consent-sdk .dim{position:fixed;inset:0;background:rgba(0,0,0,.5)}</style></head><body>
<div class="bar" style="height:120px;background:#eee"><button class="bar-x" aria-label="Close Notification" style="width:44px;height:44px">x</button>Official news</div>
<header><button class="mbtn open-btn" aria-label="Open Menu">=</button><nav><button class="mbtn x" aria-label="Toggle Menu">X</button><a>Cases</a></nav></header>
<div id="onetrust-consent-sdk"><div class="dim"></div></div>
<script src="https://app.test/a.js"></script></body></html>`;
  const APP = `document.querySelector('.bar-x').addEventListener('click',()=>document.querySelector('.bar').remove());const nav=document.querySelector('nav');document.querySelector('.open-btn').addEventListener('click',()=>nav.classList.add('act'));document.querySelector('.x').addEventListener('click',()=>nav.classList.remove('act'));`;
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.route('https://site.test/**', (x) => x.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://app.test/a.js', (x) => x.fulfill({ contentType: 'text/javascript', body: APP }));
  await ctx.addInitScript(LISTEN_INIT);
  const m = await ctx.newPage(); await m.goto('https://site.test/');
  const rec = await recordInteractions(m, 'mobile');
  assert.equal(rec.kept, 1, JSON.stringify(rec));
  assert.ok(rec.states[0].u.close, 'closed by the menu\'s own button: ' + JSON.stringify(rec.states[0].u));
  assert.equal(await m.evaluate(() => !!document.getElementById('pv-act-pass')), false, 'the consent layer is back as it was');
  assert.equal(await m.evaluate(() => document.querySelector('.bar')?.textContent.includes('Official news')), true, 'a bar our press removed is back in the page');
  console.log('generic site gaps: ok');
} finally { await b.close(); }
