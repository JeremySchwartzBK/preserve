// A link whose address is only a note for a plugin ("#popup=/a": nothing on the page has that name) and that opens a
// window filled from another address (interact.mjs "script-link" + build.mjs ACT_SCRIPT). The links here are see-through,
// stretched over the cards of a row that slides, and the row names its first card twice, as Capstones' partner logos
// do (2026-12-15): each address is pressed once, the recorder waits for the window's content to arrive, and in the copy
// the window opens with the right content and closes by Escape, by its X, and by a press on the see-through layer under it.
// Usage: node test-acts-script-link.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const card = (h, n) => `<div class="card"><span>${n}</span><a class="over" href="#popup=${h}">${n}</a></div>`;
const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} .top{height:300px;background:#eee}
.swiper{display:flex;gap:20px;padding:20px;background:#246} .card{position:relative;width:180px;height:220px;background:#fff}
.over{position:absolute;inset:0;opacity:0}
.veil{display:none;position:fixed;inset:0;z-index:99} .veil.open{display:block}
.win{position:fixed;left:200px;top:150px;width:800px;min-height:300px;background:#fff;border:2px solid #000}
.x{position:absolute;right:8px;top:8px;width:30px;height:30px} .body section{padding:40px;background:#fc6}
#about{height:600px}
</style></head><body>
<div class="top"><a id="jump" href="#about">About</a></div>
<div class="swiper">${card('/a', 'Alpha')}${card('/b', 'Beta')}${card('/a', 'Alpha')}</div>
<div class="veil" id="veil"><div class="win"><button class="x" type="button" aria-label="Close">x</button><div class="body" id="body"></div></div></div>
<div id="about">About us</div>
<script src="https://plugin.test/p.js"></script></body></html>`;
const PLUGIN = `
const veil = document.getElementById('veil'), body = document.getElementById('body');
const shut = () => { veil.classList.remove('open'); body.innerHTML = ''; };
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[href^="#popup="]'); if (!a) return;
  e.preventDefault(); veil.classList.add('open');
  const html = await (await fetch(a.getAttribute('href').slice(7))).text();
  body.innerHTML = html;
});
document.querySelector('.x').addEventListener('click', shut);
veil.addEventListener('click', (e) => { if (e.target === veil) shut(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', async (r) => {
    const p = new URL(r.request().url()).pathname;
    if (p === '/') return r.fulfill({ contentType: 'text/html', body: SITE });
    // The window's content arrives late, as a fetched page does.
    await sleep(1500); return r.fulfill({ contentType: 'text/html', body: `<section>More about ${p === '/a' ? 'Alpha' : 'Beta'}</section>` });
  });
  await ctx.route('https://plugin.test/p.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.candidates, 2, 'one press per address, and never the link to a named place on the page: ' + JSON.stringify(rec));
  assert.equal(rec.kept, 2, JSON.stringify(rec));
  assert.ok(rec.states.every((s) => s.added === 1 && s.u.esc), 'each window was measured with its content in it: ' + JSON.stringify(rec.states));
  assert.equal(await page.evaluate(() => document.getElementById('jump').hasAttribute('data-pv-at')), false);

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/plugin\.test\/p\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html);
  const shown = () => copy.evaluate(() => [...document.querySelectorAll('.body section')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.textContent).join('|'));
  const open = () => copy.evaluate(() => document.getElementById('veil').getBoundingClientRect().height > 0);
  assert.equal(await open(), false, 'closed at rest'); assert.equal(await shown(), '');
  const cards = await copy.locator('.card').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + 90, y: r.y + 110 }; }));
  await copy.mouse.click(cards[0].x, cards[0].y); await sleep(100);
  assert.equal(await shown(), 'More about Alpha', 'a press on the first card opens its window');
  await copy.keyboard.press('Escape'); await sleep(100);
  assert.equal(await open(), false, 'Escape closes it');
  await copy.mouse.click(cards[1].x, cards[1].y); await sleep(100);
  assert.equal(await shown(), 'More about Beta', 'the second card opens its own');
  await copy.click('.x'); await sleep(100);
  assert.equal(await open(), false, 'its X closes it');
  await copy.mouse.click(cards[0].x, cards[0].y); await sleep(100);
  assert.equal(await shown(), 'More about Alpha');
  await copy.mouse.click(60, 60); await sleep(100);
  assert.equal(await open(), false, 'a press on the see-through layer closes it');
  // The card that names the first address again opens the same window.
  await copy.mouse.click(cards[2].x, cards[2].y); await sleep(100);
  assert.equal(await shown(), 'More about Alpha', 'the repeated card opens the same window');
  await copy.mouse.click(600, 300); await sleep(100);
  assert.equal(await open(), true, 'a press inside the window leaves it open');
  // Links that put the page into another language are never pressed: one sent a chalet's whole page through a translation
  // service, and its words were saved empty (markLanguagePickers, PRESERVE_OFF=langNotPressed; 2026-12-31). A button that
  // only happens to be called after a cuisine still is.
  const LANG = `<!doctype html><html lang="en"><body style="margin:0;font:16px sans-serif"><div id="l"><a href="#" data-x="1">\u{1F1EC}\u{1F1E7} English</a> | <a href="#" data-x="2">\u{1F1EB}\u{1F1F7} French</a></div><div id="c"><button>EN</button><button>DE</button></div>
<div id="t"><button>Italian</button><button>Thai</button></div><p id="w">Words of the page</p><div id="m" style="display:none;height:200px">A menu</div><script src="https://plugin.test/l.js"></script></body></html>`;
  const LJS = "for (const q of ['#l a', '#c button']) for (const a of document.querySelectorAll(q)) a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById('w').textContent = ''; }); for (const a of document.querySelectorAll('#t button')) a.addEventListener('click', () => { const m = document.getElementById('m'); m.style.display = m.style.display === 'none' ? 'block' : 'none'; });";
  for (const off of [false, true]) {
    if (off) process.env.PRESERVE_OFF = 'langNotPressed';
    const c3 = await browser.newContext({ viewport: { width: 1200, height: 800 } }); await c3.addInitScript(LISTEN_INIT);
    await c3.route('https://site.test/', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: LANG })); await c3.route('https://plugin.test/l.js', (r) => r.fulfill({ contentType: 'text/javascript', body: LJS }));
    const q = await c3.newPage(); await q.goto('https://site.test/'); const got = await recordInteractions(q, 'desktop');
    const text = await q.evaluate(() => document.getElementById('w').textContent); if (process.env.DBG) console.log(off, text, JSON.stringify(got).slice(0, 300));
    if (off) assert.ok(got.candidates > 2, 'with the rule off they are pressed: ' + JSON.stringify(got));
    else { assert.equal(got.candidates, 2, 'only the two cuisines are pressed: ' + JSON.stringify(got)); assert.equal(text, 'Words of the page', 'the page keeps its words'); }
    await c3.close(); delete process.env.PRESERVE_OFF;
  }
  console.log('acts script link: ok', JSON.stringify(rec.skipped));
} finally { await browser.close(); }
