// A menu button drawn by an app framework that swaps its own icon when pressed (three lines for a cross, as a new
// element in place of the old one) while it opens the menu. The swapped icon read as "the press replaces part of the
// page", so the phone menu was not kept and did nothing in the copy (eNavvi, custom-site round 0, 2026-12-21). An
// icon traded inside the pressed control is the control's own look: the menu is kept, and in the copy the button
// shows the cross while open and the three lines again once closed. The framework wipes its notes off an icon it
// takes out, so our undo used to put the old icon back beside the one the framework drew again: two sets of lines.
// Usage: node test-acts-icon-swap.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body style="margin:0;font:16px sans-serif"><style>
header{height:60px;display:flex;justify-content:space-between;align-items:center;padding:0 12px;background:#144}
button{width:48px;height:40px;background:none;border:0}svg{display:block;width:32px;height:20px}
#nav{position:fixed;top:60px;left:0;right:0;bottom:0;background:#144;color:#fff;display:none}#nav.show{display:block}
#nav a{display:block;color:#fff;padding:16px;font-size:24px}</style>
<header id="hd"><b style="color:#fff">Logo</b><button id="tog" aria-label="Toggle navigation" aria-controls="nav"></button></header>
<div id="nav"><a href="/a">Clinicians</a><a href="/b">Patients</a><a href="/c">Partners</a></div>
<main style="height:1600px;padding:16px"><p>Page content with enough words to count as the page itself here and there.</p></main>
<script src="https://app.test/app.js"></script></body></html>`;
const APP = `var tog = document.getElementById('tog'), nav = document.getElementById('nav'), shut = true;
function icon(cross){ var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 32 20'); s.setAttribute('class', cross ? 'x' : 'bars');
  s.innerHTML = cross ? '<path d="M6 0L26 20M26 0L6 20" stroke="#fff" stroke-width="3"/>' : '<path d="M0 1H32M0 10H32M0 19H32" stroke="#fff" stroke-width="3"/>';
  s.__reactFiber$t = {}; return s; }
function draw(){ [].forEach.call(tog.children, function(c){ delete c.__reactFiber$t; }); tog.replaceChildren(icon(!shut)); nav.className = shut ? '' : 'show'; tog.className = shut ? 'collapsed' : ''; }
document.querySelectorAll('header, header *, #nav').forEach(function(e){ e.__reactFiber$t = {}; });
tog.addEventListener('click', function(){ shut = !shut; draw(); }); draw();`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(LISTEN_INIT);
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  await ctx.route('https://app.test/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: APP }));
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await page.waitForTimeout(500);
  const rec = await recordInteractions(page, 'mobile');
  await page.evaluate(PUT_BACK_TAPS);
  assert.ok(!(rec.skipped || {})['replaces part of the page'], 'the icon swap is not "replaces part of the page": ' + JSON.stringify(rec));
  assert.equal(rec.kept, 1, 'the menu button is kept: ' + JSON.stringify(rec));
  // The copy: the saved page with our act player instead of the app.
  const saved = await page.evaluate(() => { document.querySelectorAll('script[src]').forEach((s) => s.remove()); return document.documentElement.outerHTML; });
  const copy = await (await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true })).newPage();
  await copy.setContent(saved.replace('</body>', ACT_SCRIPT + '</body>'));
  const look = () => copy.evaluate(() => ({
    icons: [...document.querySelectorAll('#tog svg')].filter((s) => s.getBoundingClientRect().width > 0).map((s) => s.getAttribute('class')),
    menu: document.getElementById('nav').getBoundingClientRect().height > 100 }));
  assert.deepEqual(await look(), { icons: ['bars'], menu: false }, 'closed: three lines only, menu shut');
  await copy.tap('#tog'); await copy.waitForTimeout(300);
  assert.deepEqual(await look(), { icons: ['x'], menu: true }, 'open: the cross only, menu showing');
  await copy.tap('#tog'); await copy.waitForTimeout(300);
  assert.deepEqual(await look(), { icons: ['bars'], menu: false }, 'closed again: three lines, menu shut');
  // A film's play / pause button drawn by the framework. The menu pauses the film while open (the play icon) and
  // sets it going again once shut (a pause icon again, its classes not quite the first one's). Our undo of the menu
  // press must not put the first pause icon back beside the framework's new one (Altos Labs' phone
  // hero showed both, round 12, 2026-12-27; PRESERVE_OFF=redrawnSameSlot).
  const FILM = PAGE.replace('<main', '<section id="hero" style="position:relative;height:300px"><video muted loop playsinline style="width:100%;height:300px;background:#333"></video><button id="fb" aria-label="Play / Pause video" style="position:absolute;right:8px;bottom:8px"></button></section><main');
  const FAPP = APP + `;var fb = document.getElementById('fb'), playing = true, n = 0; fb.__reactFiber$t = {}; document.getElementById('hero').__reactFiber$t = {};
function ficon(){ [].forEach.call(fb.children, function(c){ delete c.__reactFiber$t; }); var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', playing ? (n++ ? 'pause focus:outline' : 'pause active:outline') : 'play'); s.innerHTML = '<rect width="10" height="10" fill="#fff"/>'; s.__reactFiber$t = {}; fb.replaceChildren(s); }
ficon(); tog.addEventListener('click', function(){ playing = shut; ficon(); });`;
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx2.addInitScript(LISTEN_INIT);
  await ctx2.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: FILM }));
  await ctx2.route('https://app.test/app.js', (r) => r.fulfill({ contentType: 'text/javascript', body: FAPP }));
  const fp = await ctx2.newPage();
  await fp.goto('https://site.test/'); await fp.waitForTimeout(500);
  const env0 = process.env.PRESERVE_PLATFORM; process.env.PRESERVE_PLATFORM = 'any';
  const frec = await recordInteractions(fp, 'mobile');
  if (env0 == null) delete process.env.PRESERVE_PLATFORM; else process.env.PRESERVE_PLATFORM = env0;
  await fp.evaluate(PUT_BACK_TAPS);
  const icons = await fp.evaluate(() => [...document.querySelectorAll('#fb svg')].filter((s) => s.getBoundingClientRect().width > 0).map((s) => s.getAttribute('class')));
  assert.equal(icons.length, 1, 'the film button shows one icon after our undo: ' + JSON.stringify({ icons, kept: frec.kept, skipped: frec.skipped }));
  console.log('acts icon swap: ok');
} finally { await browser.close(); }
process.exit(0);
