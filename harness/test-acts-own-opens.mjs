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

  process.env.PRESERVE_OFF = 'pressOwnOpens';
  const off = await run(); delete process.env.PRESERVE_OFF;
  assert.equal(off.rec.candidates, 0, 'with the rule off none is pressed: ' + JSON.stringify(off.rec));
  console.log('acts own opens: ok');
} finally { await browser.close(); }
