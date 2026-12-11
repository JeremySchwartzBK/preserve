// A looping slideshow that moves its slides about while we hover something else (Swiper's loop takes a slide out and
// puts it back at the other end). Ontario Lacrosse's hero slides were moved while the recorder hovered the mega menu,
// counted as elements the hover "added", and went back in hidden for good: two of three slides were an empty blue area
// in the copy (2026-12-10). A moved element is not added; the hover is still recorded. Usage: node test-acts-moved-slides.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#menu{width:120px;height:44px;background:#ccd}#drop{display:none;height:200px;background:#3a6}#drop.open{display:block}
#show{display:flex;height:300px;overflow:hidden}.slide{flex:none;width:100%;height:300px;font-size:60px}</style></head><body>
<a id="menu" href="#">About</a><div id="drop">Menu panel</div>
<div id="show"><div class="slide" style="background:#e33">One</div><div class="slide" style="background:#3e3">Two</div><div class="slide" style="background:#33e">Three</div></div>
<script>
var m = document.getElementById('menu'), d = document.getElementById('drop');
m.addEventListener('mouseenter', function () { d.classList.add('open'); var s = document.getElementById('show'); s.appendChild(s.children[1]); s.insertBefore(s.lastElementChild, s.children[1]); });
m.addEventListener('mouseleave', function () { d.classList.remove('open'); });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  const got = await page.evaluate(() => ({ menu: document.getElementById('menu').hasAttribute('data-pv-at'), hidden: [...document.querySelectorAll('.slide')].filter((s) => s.hasAttribute('data-pv-hide') || s.style.display === 'none').length, slides: document.querySelectorAll('.slide').length }));
  assert.ok(got.menu, 'the menu hover is still recorded: ' + JSON.stringify(rec));
  assert.equal(got.slides, 3, 'all three slides are in the page');
  assert.equal(got.hidden, 0, 'no slide is kept hidden as something the hover added');
  console.log('acts moved slides: ok');
} finally { await browser.close(); }
process.exit(0);
