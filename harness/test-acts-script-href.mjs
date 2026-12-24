// A menu button that is a link to a script address ("javascript:void(0);") goes nowhere: its click opens the menu.
// Counted as leaving the page, Gensler's phone menu was left out, and the menu it opened stayed over the page and
// covered every control after it (custom-built sites, round 6, 2026-12-24). Now it is pressed and kept as a menu. With PRESERVE_OFF=scriptHrefStays it is left out again.
// Usage: node test-acts-script-href.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { LISTEN_INIT, recordInteractions } from './interact.mjs';

process.env.PRESERVE_PLATFORM = process.env.PRESERVE_PLATFORM || 'any';
const SITE = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}a{display:block;margin:10px;padding:10px}
.menu{display:none;position:fixed;left:0;right:0;top:60px;height:300px;background:#123;z-index:50}.menu.on{display:block}.gap{height:900px}</style></head>
<body><a href="javascript:void(0);" class="tog" aria-label="Menu">Menu</a><div class="menu"><p style="color:#fff">About</p></div>
<a href="/elsewhere" class="away">Elsewhere</a><div class="gap"></div>
<script>document.querySelector('.tog').addEventListener('click',function(){document.querySelector('.menu').classList.toggle('on')});</script></body></html>`;

const browser = await launch();
const run = async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'mobile');
  await ctx.close(); return { kept: (rec.states || []).map((s) => s.what), skipped: rec.skipped };
};
const on = await run();
assert.ok(on.kept.some((w) => /tog/.test(w)), 'the menu button that links to a script is kept as a menu: ' + JSON.stringify(on));
assert.ok(!on.kept.some((w) => /away/.test(w)), 'a link to another page is not kept: ' + JSON.stringify(on));
process.env.PRESERVE_OFF = 'scriptHrefStays';
const off = await run();
assert.ok(!off.kept.some((w) => /tog/.test(w)), 'with the switch off it is left out again (the test sees what it means to): ' + JSON.stringify(off));
delete process.env.PRESERVE_OFF;
await browser.close();
console.log('acts script href: ok');
