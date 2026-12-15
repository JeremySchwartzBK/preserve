// A header menu that ignores the pointer leaving while it is still opening (it waits a moment, its script plays the opening, and it only
// listens for "close" once that has finished) was left open by the recorder's own short second visit, the one that
// records how a hover moves. Our undo then took its "open" marks off, and what the script animation still held in view
// lay over the header: every other menu link read as covered and only the first menu was kept (Jubilee Housing and
// Ontario Lacrosse, gap rows 163 and 220). The recorder now makes sure the menu has closed after that visit, going
// back for a longer one when it has not. No platform set: this is general. Usage: node test-acts-hover-stuck.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
const { LISTEN_INIT, recordInteractions } = await import('./interact.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
header{height:60px;background:#fff;display:flex;gap:40px;padding:0 40px;align-items:center;position:relative;z-index:2}
header a{padding:10px}
.menu{position:fixed;top:var(--top,0px);left:0;width:100%;z-index:3;visibility:hidden;opacity:0;pointer-events:none}
.menu.open{visibility:visible;opacity:1}
.wrap{pointer-events:auto;height:300px;background:#224;color:#fff}
.item{display:none;padding:40px}.item.active{display:block}
.arrow{position:absolute;top:-6px;width:12px;height:12px;background:#224}
main{height:1400px;padding:40px;background:#eee}</style></head><body>
<header><a href="/a" class="t" data-i="0">About</a><a href="/b" class="t" data-i="1">Work</a><a href="/c" class="t" data-i="2">Media</a><a href="/d">Contact</a></header>
<div class="menu" id="menu"><div class="arrow" id="arrow"></div><div class="wrap"><div class="item">About us and the people</div><div class="item">Work we have done, by year</div><div class="item">Media, press and films</div></div></div>
<main>Page</main>
<script>
var menu = document.getElementById('menu'), arrow = document.getElementById('arrow'), items = menu.querySelectorAll('.item');
var isOpen = false, busy = false, timer = 0;
function show(i) { items.forEach(function (e, k) { e.classList.toggle('active', k === i); }); }
function openMenu(t) {
  var i = +t.dataset.i, r = t.getBoundingClientRect(); arrow.style.left = (r.left + r.width / 2 - 6) + 'px';
  if (isOpen) { show(i); return; }
  if (busy) return; busy = true; show(i); menu.style.setProperty('--top', '60px');
  var a = menu.animate([{ opacity: 0, visibility: 'visible' }, { opacity: 1, visibility: 'visible' }], { duration: 400, fill: 'forwards' });
  menu.classList.add('open'); a.onfinish = function () { isOpen = true; busy = false; };
}
function closeMenu() {
  if (busy) return; if (!isOpen) return; busy = true;
  var a = menu.animate([{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'hidden' }], { duration: 200, fill: 'forwards' });
  a.onfinish = function () { menu.classList.remove('open'); menu.style.removeProperty('--top'); isOpen = false; busy = false; };
}
document.querySelectorAll('.t').forEach(function (t) {
  t.addEventListener('mouseenter', function () { clearTimeout(timer); timer = setTimeout(function () { openMenu(t); }, 150); });
  t.addEventListener('mouseleave', function () { timer = setTimeout(closeMenu, 60); });
});
menu.addEventListener('mouseenter', function () { clearTimeout(timer); });
menu.addEventListener('mouseleave', function () { timer = setTimeout(closeMenu, 60); });
</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/'); await sleep(500);
  const rec = await recordInteractions(page, 'desktop');
  assert.equal(rec.kept, 3, 'each of the three menus is recorded: ' + JSON.stringify(rec));
  assert.ok(!(rec.skipped || {})['covered or off screen'], 'no menu link is left covered: ' + JSON.stringify(rec.skipped));
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('menu')).visibility), 'hidden', 'the menu is shut when the recorder is done');
  console.log('acts hover stuck: ok', JSON.stringify({ releave: rec.releave }));
} finally { await browser.close(); }
process.exit(0);
