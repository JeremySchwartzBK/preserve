// A menu that opens over a part that plays by itself is still a press. TAILG's hero is a slideshow on a timer that
// fills the first screen; its menus open over it. The recorder leaves self-playing parts out of "what changed on
// screen", so both the hover menu and the phone menu read as "nothing visible changed" and neither opened in the copy
// (Webflow baseline, 2026-12-21). What the press itself shows over such a part counts; the slideshow's own changes
// still do not make a press out of a control that does nothing. Usage: node test-acts-over-self-moving.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
process.env.PRESERVE_PLATFORM = 'webflow';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#bar{position:relative;z-index:2;height:60px;background:#fff}#tog,#dud{width:120px;height:44px}
#hero{height:700px;background:#124}#hero .s{height:700px;color:#fff}#hero.b .s{color:#fd0}
#panel{display:none;position:absolute;left:0;top:60px;width:100%;height:420px;background:#fff;z-index:3}#panel.open{display:block}
</style></head><body>
<div id="bar"><button id="tog">Menu</button><button id="dud">Nothing</button></div><div id="panel">Models<br>Dealers</div>
<div id="hero" data-pv-gal='{"id":0,"auto":900}'><div class="s" aria-hidden="false">One</div></div>
<script>
document.getElementById('tog').addEventListener('click', function () { document.getElementById('panel').classList.toggle('open'); });
document.getElementById('dud').addEventListener('click', function () { document.getElementById('dud').setAttribute('data-n', String(Date.now())); });
setInterval(function () { var h = document.getElementById('hero'); h.classList.toggle('b'); h.firstElementChild.setAttribute('aria-hidden', h.classList.contains('b') ? 'true' : 'false'); }, 900);
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const got = await page.evaluate(() => ({ tog: document.getElementById('tog').hasAttribute('data-pv-at'), dud: document.getElementById('dud').hasAttribute('data-pv-at') }));
  assert.ok(got.tog, 'the menu that opens over the slideshow is recorded: ' + JSON.stringify(rec));
  assert.equal(got.dud, false, 'a control that shows nothing is not a press, whatever the slideshow does meanwhile: ' + JSON.stringify(rec));
  console.log('acts over self-moving: ok');
} finally { await browser.close(); }
process.exit(0);
