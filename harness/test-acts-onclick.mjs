// A plugin that wires its button through a handler property (button.onclick = ...) instead of addEventListener is
// recorded and replayed like any other: State of Sage's popout phone menu was wired that way, the recorder never saw
// it, and the copy's menu button did nothing (gap row 156). Its newsletter pop-up had also opened over the page by the
// time presses were recorded, so every press was "covered": marketing pop-ups (dropped from the copy) are set aside
// while recording, insides and all. Usage: node test-acts-onclick.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';
import { ACT_SCRIPT } from './build.mjs';

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#hamburger{position:fixed;right:20px;top:20px;width:44px;height:44px;background:#222;border:0;z-index:3}
#pop-out{position:fixed;inset:0;background:#3a6;z-index:2}#pop-out.menu-hidden{display:none}.gap{height:1500px}</style></head><body>
<button id="hamburger" aria-expanded="false"></button>
<div data-ff-type="popup" style="position:fixed;inset:0;z-index:9;background:rgba(0,0,0,.4)"><form style="visibility:visible;position:absolute;inset:0">Join us</form></div><div id="pop-out" class="menu-nav menu-hidden"><a href="/about">About</a></div><div class="gap"></div>
<script src="https://plugin.test/popout.js"></script></body></html>`;
const PLUGIN = `document.addEventListener('DOMContentLoaded', function () { setTimeout(function () {
  var b = document.getElementById('hamburger'), m = document.getElementById('pop-out');
  b.onclick = function () { var hid = m.classList.contains('menu-hidden'); document.body.classList.toggle('header-menu--open');
    this.setAttribute('aria-expanded', hid ? 'true' : 'false'); m.classList.toggle('menu-hidden', !hid); m.classList.toggle('menu-visible', hid); };
}, 300); });`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.route('https://plugin.test/popout.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PLUGIN }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(800);
  const rec = await recordInteractions(page, 'mobile');
  assert.ok(await page.evaluate(() => document.getElementById('hamburger').hasAttribute('data-pv-at')), 'the menu button is recorded: ' + JSON.stringify(rec));
  await page.evaluate(PUT_BACK_TAPS);
  // The copy: the page as recorded, the plugin's script gone, our stand-in instead
  let html = await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML);
  // (the pop-up dropped, as the copy drops it)
  html = html.replace(/<div data-ff-type="popup"[\s\S]*?<\/form><\/div>/, '').replace(/<script src="https:\/\/plugin\.test\/popout\.js"><\/script>/, '').replace('</body>', ACT_SCRIPT + '</body>');
  const copy = await (await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true })).newPage();
  await copy.setContent(html);
  const open = () => copy.evaluate(() => getComputedStyle(document.getElementById('pop-out')).display !== 'none');
  assert.equal(await open(), false, 'the menu is closed at rest');
  await copy.tap('#hamburger'); await sleep(100);
  assert.equal(await open(), true, 'tapping the button opens the menu in the copy');
  await copy.tap('#hamburger'); await sleep(100);
  assert.equal(await open(), false, 'and tapping again closes it');
  console.log('acts onclick: ok');
} finally { await browser.close(); }
process.exit(0);
