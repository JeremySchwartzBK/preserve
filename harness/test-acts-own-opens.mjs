// A button of the site builder's own that opens a window over the page: a form block set to show only a button, with
// the form built in a panel once the button is pressed. The builder's own controls are not pressed at capture (each
// kind has a stand-in of ours), this kind had none, and the copy kept a button that did nothing (first-copy cause
// no-stand-in:form-block-lightbox-button-opens-form, 2026-12-23). interact.mjs now presses a few such buttons
// ("own-open") and keeps the press only when a window then lies over most of the page; build.mjs ACT_SCRIPT opens it
// in the copy. Here: two buttons that each open their own panel are kept and open in the copy, Escape closes it; a
// builder's button that only shows a line of text in the page is not kept.
// With PRESERVE_OFF=pressOwnOpens none of them is a candidate.
// Usage: node test-acts-own-opens.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif} section{height:500px;padding:40px;background:#cde} section+section{background:#edc}
button{padding:12px 24px;background:#234;color:#fff;border:0}
.over{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center}
.card{width:70%;height:80%;background:#fff;padding:30px;box-sizing:border-box} .x{float:right;cursor:pointer}
#more-text{display:none}
</style></head><body>
<section><button id="b1" class="handle">Get in touch</button> <button id="more" class="readmore">Read more</button><p id="more-text">More words.</p></section>
<section><button id="b2" class="handle">Get in touch</button></section>
<script src="https://static1.squarespace.com/static/site.js"></script></body></html>`;
// The builder's own code: served from the builder's address, which is how the capture tells it from an add-on.
const OWN = `
function openForm(title) {
  var o = document.createElement('div'); o.className = 'over';
  o.innerHTML = '<div class="card"><span class="x" role="button" aria-label="Close">×</span><h2>' + title + '</h2><form><input name="email"><textarea name="msg"></textarea></form></div>';
  document.body.appendChild(o);
  function shut() { o.remove(); document.removeEventListener('keydown', key); }
  function key(e) { if (e.key === 'Escape') shut(); }
  o.querySelector('.x').addEventListener('click', shut); document.addEventListener('keydown', key);
}
document.getElementById('b1').addEventListener('click', function () { openForm('Project inquiry'); });
document.getElementById('b2').addEventListener('click', function () { openForm('Ask a question'); });
document.getElementById('more').addEventListener('click', function () { document.getElementById('more-text').style.display = 'block'; });
`;

const browser = await launch();
try {
  const run = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
    await ctx.route('https://static1.squarespace.com/static/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: OWN }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(400);
    const rec = await recordInteractions(page, 'desktop');
    return { ctx, page, rec };
  };

  const { page, rec } = await run();
  assert.equal(rec.candidates, 3, 'the three buttons of the builder\'s own are pressed: ' + JSON.stringify(rec));
  assert.equal(rec.kept, 2, 'the two that open a window over the page are kept: ' + JSON.stringify(rec));
  assert.equal(rec.skipped['not a control that opens a window'], 1, 'the one that shows a line in the page is not: ' + JSON.stringify(rec));

  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  html = html.replace(/<script src="https:\/\/static1\.squarespace\.com\/static\/site\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await copy.setContent(html); await sleep(300);
  const open = () => copy.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2), c = e && e.closest('.card'); return c ? c.querySelector('h2').textContent : null; });
  assert.equal(await open(), null, 'closed at rest');
  assert.equal(await copy.evaluate(() => getComputedStyle(document.getElementById('more-text')).display), 'none', 'the line of text is as the page had it');
  await copy.click('#b1'); await sleep(600);
  assert.equal(await open(), 'Project inquiry', 'a press on the first button opens its form over the page');
  await copy.keyboard.press('Escape'); await sleep(600);
  assert.equal(await open(), null, 'Escape closes it');
  await copy.evaluate(() => document.getElementById('b2').scrollIntoView({ block: 'center', behavior: 'instant' })); await sleep(200);
  await copy.click('#b2'); await sleep(600);
  assert.equal(await open(), 'Ask a question', 'the second button opens its own form');

  // A menu button of the builder's own on a template our menu stand-in does not know (60-site test, 2026-12-27): in
  // a bar pinned to the bottom of a phone screen, it opens a tray by a class on the page, hides, and a close button of
  // the template's own shows beside where it was, outside both the bar and the tray. It is pressed ("own-menu"), kept
  // with that close button, and both work in the copy. PRESERVE_OFF=pressOwnMenu
  const MENU = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>
body{margin:0;font:16px sans-serif} main{height:1600px;background:#cde}
#bar{position:fixed;left:0;right:0;bottom:0;height:60px;background:#fff;display:flex;align-items:center}
#navToggleMobile{display:block;width:110px;height:20px;margin-left:20px;background:#234} body.nav-open #navToggleMobile{visibility:hidden}
#navCloseToggle{position:fixed;left:20px;bottom:20px;width:26px;height:20px;background:#a22;display:none;z-index:9} body.nav-open #navCloseToggle{display:block}
#tray{position:fixed;left:0;top:0;right:0;bottom:60px;background:#fff;transform:translateX(-100%)} body.nav-open #tray{transform:none}
#tray a{display:block;padding:20px}</style></head><body><main>Words</main>
<div id="tray"><a href="/about">About</a><a href="/services">Services</a><a href="/contact">Contact</a></div>
<label id="navCloseToggle" class="nav-toggle-close-label"></label>
<div id="bar"><a id="navToggleMobile" class="nav-toggle-label nav-toggle-label--mobile"></a></div>
<script src="https://static1.squarespace.com/static/site.js"></script></body></html>`;
  const MENU_OWN = `document.getElementById('navToggleMobile').addEventListener('click', function () { document.body.classList.add('nav-open'); });
document.getElementById('navCloseToggle').addEventListener('click', function () { document.body.classList.remove('nav-open'); });`;
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const runMenu = async () => {
    const ctx = await browser.newContext(phone);
    await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: MENU }));
    await ctx.route('https://static1.squarespace.com/static/site.js', (r) => r.fulfill({ contentType: 'text/javascript', body: MENU_OWN }));
    await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage();
    await page.goto('https://site.test/'); await sleep(400);
    return { page, rec: await recordInteractions(page, 'mobile') };
  };
  const m = await runMenu();
  assert.equal(m.rec.kept, 1, 'the menu button is pressed and kept: ' + JSON.stringify(m.rec));
  assert.ok(m.rec.states[0].u.close, 'with the close button the template shows in its place: ' + JSON.stringify(m.rec));
  let mh = await m.page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  mh = mh.replace(/<script src="https:\/\/static1\.squarespace\.com\/static\/site\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const mc = await (await browser.newContext(phone)).newPage();
  await mc.setContent(mh); await sleep(300);
  const links = () => mc.evaluate(() => [...document.querySelectorAll('#tray a')].filter((a) => { const r = a.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; }).length);
  assert.equal(await links(), 0, 'the menu is closed at rest');
  await mc.tap('#navToggleMobile'); await sleep(600);
  assert.equal(await links(), 3, 'a tap on the menu button opens the menu in the copy');
  await mc.tap('#navCloseToggle'); await sleep(600);
  assert.equal(await links(), 0, 'and a tap on the close button closes it');
  process.env.PRESERVE_OFF = 'pressOwnMenu';
  const moff = await runMenu(); delete process.env.PRESERVE_OFF;
  assert.equal(moff.rec.candidates, 0, 'with the rule off the menu button is not pressed: ' + JSON.stringify(moff.rec));

  process.env.PRESERVE_OFF = 'pressOwnOpens';
  const off = await run(); delete process.env.PRESERVE_OFF;
  assert.equal(off.rec.candidates, 0, 'with the rule off none is pressed: ' + JSON.stringify(off.rec));
  console.log('acts own opens: ok');
} finally { await browser.close(); }
