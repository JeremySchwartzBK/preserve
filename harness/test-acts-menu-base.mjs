// What PUT_BACK_TAPS puts back is how the page was when the recording began, not how it was when one of our presses
// happened to note it first. On One Mag's phone page the page's own code had opened its menu by the time a press
// noted the body, so the open menu was taken for how the page was, and the copy was saved with the menu open over the
// page (Nov 29 showcase re-run).
// Usage: node test-acts-menu-base.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';

// Pressing "Shop" makes the page open its menu by itself two seconds later, after the recorder has put the press back;
// the menu button toggles it.
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#menu{position:absolute;left:0;top:300px;width:200px;height:80px;background:#eee;display:none}body.menu-open #menu{display:block}
button{display:block;width:120px;height:40px;margin:20px}.gap{height:900px}</style></head><body class="page">
<button id="shop">Shop</button><button id="btn">Menu</button><div id="menu">Issues Info</div><div class="gap"></div>
<script>(function(){document.getElementById('shop').addEventListener('click',function(){var b=this;b.classList.toggle('on');setTimeout(function(){document.body.classList.add('menu-open')},2000)});
document.getElementById('btn').addEventListener('click',function(){document.body.classList.toggle('menu-open')})})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  await recordInteractions(page, 'mobile');
  // Closed again, as a visitor arriving finds it.
  await page.evaluate(() => document.body.classList.remove('menu-open'));
  await page.evaluate(PUT_BACK_TAPS);
  assert.equal(await page.evaluate(() => document.body.classList.contains('menu-open')), false, 'the copy is saved with the menu closed');
} finally { await browser.close(); }
console.log('acts-menu-base: ok');
process.exit(0);
