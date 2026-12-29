// A control whose press takes the visitor to another place on the page, wired up by the site's own script (a banner's
// "scroll down" arrow that glides to the end of the banner), opens nothing, so nothing was recorded and it did nothing
// in the copy (shared-fix cause no-stand-in:page-banner-scroll-down-arrow, 2026-12-14). The recorder now keeps where
// the page came to rest (interact.mjs pressScroll) and our stand-in goes there (build.mjs GOTO_SCRIPT), found again at
// another window size, under a header that follows the scroll if the live page stopped there. A "to the top" button works the same way; a link to a named place on the page is left alone.
// Usage: node test-acts-press-scroll.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';
import { GOTO_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><html><head><style>html{scroll-behavior:smooth}body{margin:0;font:16px sans-serif}
#bar{position:fixed;top:0;left:0;right:0;height:8vh;background:#fff;z-index:5}#banner{height:90vh;background:#234;position:relative}.arrow{position:absolute;left:50%;bottom:20px;width:60px;height:40px;margin-left:-30px;background:#fc0;cursor:pointer}
section{height:700px;border-top:1px solid #999}#up{display:block;width:120px;height:40px;margin:20px auto;background:#c33}#named{display:inline-block;margin:20px;padding:10px}</style></head><body>
<div id="bar">Site</div><div id="banner"><div class="arrow" id="down"></div></div>
<section id="one">One <a id="named" href="#three">To three</a></section><section id="two">Two</section><section id="three">Three <span id="up" role="button"></span></section>
<script src="https://theme.test/site.js"></script></body></html>`;
const THEME = `document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('down').addEventListener('click', function () { var b = document.getElementById('banner'); window.scrollTo({ top: b.getBoundingClientRect().bottom + window.pageYOffset - document.getElementById('bar').offsetHeight, behavior: 'smooth' }); });
  document.getElementById('up').addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
});`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://theme.test/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: THEME }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(600);
  const rec = await recordInteractions(page, 'desktop');
  const marks = await page.evaluate(() => ({ down: document.getElementById('down').getAttribute('data-pv-goto'), up: document.getElementById('up').getAttribute('data-pv-goto'), named: document.getElementById('named').getAttribute('data-pv-goto'), at: [...document.querySelectorAll('[data-pv-goto-at]')].map((e) => e.id), y: scrollY }));
  assert.ok(marks.down, 'the arrow is recorded as going somewhere: ' + JSON.stringify(rec));
  assert.deepEqual(JSON.parse(marks.up), { top: 1 }, 'the button back to the top is recorded as such');
  assert.equal(marks.named, null, 'a link to a named place is left to the browser');
  assert.equal(marks.at.length, 1, 'one part of the page is marked as the place to go: ' + marks.at);
  await page.evaluate(PUT_BACK_TAPS);
  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/theme\.test\/site\.js"><\/script>/, '').replace('</body>', GOTO_SCRIPT + '</body>');
  // The copy at another window size: the banner is a different height there, and the arrow still ends at its end.
  const copy = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage();
  await copy.setContent(html); await sleep(200);
  assert.equal(await copy.evaluate(() => scrollY), 0);
  await copy.click('#down'); await sleep(1500);
  const got = await copy.evaluate(() => ({ y: scrollY, want: document.getElementById('banner').getBoundingClientRect().bottom + scrollY - document.getElementById('bar').offsetHeight }));
  assert.ok(Math.abs(got.y - got.want) <= 2 && got.y > 400, `the arrow stops with the banner's end under the bar that stays at the top, at this window's sizes: ${got.y} vs ${got.want}`);
  await copy.evaluate(() => document.getElementById('up').scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(200);
  await copy.click('#up'); await sleep(1500);
  assert.equal(await copy.evaluate(() => scrollY), 0, 'the other button goes back to the top');
  // An arrow the site puts away as soon as the page has scrolled (an older Squarespace template): below the window's
  // edge, so bringing it into view scrolls the page. It is pressed from the top instead (2026-12-29).
  const AWAY = SITE.replace('theme.test', 'static1.squarespace.com').replace('class="arrow"', 'class="arrow scroll-indicator"').replace('height:90vh', 'height:110vh').replace('</style>', '.away{opacity:0;pointer-events:none}</style>');
  const HIDES = THEME.replace("DOMContentLoaded', function () {", "DOMContentLoaded', function () { addEventListener('scroll', function () { document.getElementById('down').classList.toggle('away', scrollY > 0); });");
  for (const off of ['', 'scrollArrowAtTop']) {
    process.env.PRESERVE_OFF = off;
    const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await c2.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: AWAY }));
    await c2.route('https://static1.squarespace.com/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: HIDES }));
    await c2.addInitScript(LISTEN_INIT);
    const p2 = await c2.newPage(); await p2.goto('https://site.test/'); await sleep(600);
    const r2 = await recordInteractions(p2, 'desktop'), m = await p2.evaluate(() => document.getElementById('down').getAttribute('data-pv-goto'));
    assert.equal(!!m, !off, `${off || 'the arrow that hides'}: ${m} ${JSON.stringify(r2.skipped)}`);
    await c2.close();
  }
  delete process.env.PRESERVE_OFF;
  console.log('acts press scroll: ok');
} finally { await browser.close(); }
