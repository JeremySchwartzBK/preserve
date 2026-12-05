// A mega menu dims the page behind it while it is open. Will Myers' plugin adds one dimmer to the page on hovering any
// of the menu's links and takes it out .3s after the menu closes (its own stylesheet fades it in and out). The capture
// keeps that one element for every link's state; it used to note the element's display once per state, so from the
// second on it noted our own "none" and the dimmer never showed in the copy (Field Theory, gap 103).
// Usage: node test-megamenu-dim.mjs   (needs Playwright's Chromium)
import assert from 'node:assert/strict';
import { load } from 'cheerio';
import { launch } from './lib.mjs';
import { LISTEN_INIT, recordInteractions, PUT_BACK_TAPS } from './interact.mjs';
import { ACT_SCRIPT, fixSharedAdds } from './build.mjs';

// Two links; hovering either opens the menu and adds the same dimmer before the page's content.
const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
header{position:fixed;top:0;left:0;right:0;height:60px;background:#222;z-index:10}header a{display:inline-block;margin:20px;color:#fff}
#menu{position:fixed;top:60px;left:0;right:0;height:300px;background:#ddd;visibility:hidden}body.menu--open #menu{visibility:visible}
@keyframes in{from{opacity:0}to{opacity:1}}@keyframes out{from{opacity:1}to{opacity:0}}
.dim{position:fixed;top:0;left:0;width:100%;height:100%;opacity:0;background:rgba(0,0,0,.5);z-index:9;animation:out .3s ease-out forwards}
body.menu--open .dim{animation:in .3s ease-out forwards}main{height:2500px;background:#fff}</style></head><body>
<header><a id="a" href="/shop">Shop</a><a id="b" href="/info">Info</a><div id="menu">menu</div></header><main id="page"><article>Page</article></main>
<script>(function(){var d=document.createElement('div');d.className='dim';var m=document.getElementById('page'),h=document.querySelector('header'),t;
[].forEach.call(document.querySelectorAll('header a'),function(a){a.addEventListener('mouseenter',function(){clearTimeout(t);document.getElementById('menu').textContent=a.id;m.insertBefore(d,m.firstChild);document.body.classList.add('menu--open')})});
h.addEventListener('mouseleave',function(){document.body.classList.remove('menu--open');t=setTimeout(function(){d.remove()},300)})})();</script></body></html>`;

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: SITE }));
  await ctx.addInitScript(LISTEN_INIT);
  const page = await ctx.newPage();
  await page.goto('https://site.test/');
  await recordInteractions(page, 'desktop');
  await page.evaluate(PUT_BACK_TAPS);
  const saved = await page.content();
  const $ = load(saved);
  const acts = JSON.parse($('#preserve-acts-data').html() || '[]').filter((d) => (d.add || []).length);
  assert.ok(acts.length >= 2, 'each link has its own state that adds the dimmer: ' + acts.length);
  assert.equal(new Set(acts.flatMap((d) => d.add)).size, 1, 'one dimmer, shared');
  assert.equal($('.dim').length, 1, 'the dimmer is kept in the page');
  assert.equal($('.dim').attr('data-pv-hide'), '', "the dimmer's own display (none set) is noted, not our hiding");
  assert.match($('.dim').attr('style') || '', /display:\s*none\s*!important/, 'and it is saved hidden');

  // An older capture carries our "none" as the dimmer's display: the build puts that right.
  const old = load(saved); old('.dim').attr('data-pv-hide', 'none!'); fixSharedAdds(old);
  assert.equal(old('.dim').attr('data-pv-hide'), '', 'older capture: a shared element marked with our own "none" is cleared');
  const one = load('<div data-pv-at="5" data-pv-hide="none!"></div><script id="preserve-acts-data" type="application/x-preserve-acts">[{"k":"c","t":["1"],"ch":{},"add":["5"]}]</script>');
  fixSharedAdds(one);
  assert.equal(one('[data-pv-at="5"]').attr('data-pv-hide'), 'none!', "an element only one state adds keeps what the capture noted");

  // The copy: the page without its own code, with our player.
  old('script:not(#preserve-acts-data)').remove(); old('body').append(ACT_SCRIPT);
  for (const w of [1024, 1440, 1920]) {
    const p = await browser.newPage({ viewport: { width: w, height: 900 } });
    await p.setContent(old.html()); await p.mouse.move(w / 2, 700); await p.waitForTimeout(100);
    const look = () => p.evaluate(() => { const e = document.querySelector('.dim'), s = getComputedStyle(e), r = e.getBoundingClientRect(), t = document.elementFromPoint(innerWidth / 2, 700);
      return { shown: s.display !== 'none', op: +s.opacity, bg: s.backgroundColor, w: r.width, h: r.height, over: t === e, head: document.elementFromPoint(40, 30).closest('header') != null }; });
    assert.equal((await look()).shown, false, `${w}: no dimmer while the menu is closed`);
    await p.hover('#a'); await p.waitForTimeout(500);
    let l = await look();
    assert.deepEqual([l.shown, l.op, l.bg, l.w, l.h, l.over, l.head], [true, 1, 'rgba(0, 0, 0, 0.5)', w, 900, true, true], `${w}: open, the page is dimmed in the site's colour, the header stays above it`);
    // On to the next link: the first link's state closing leaves what the next one opened; the dimmer never flickers.
    await p.evaluate(() => { window.__off = 0; const e = document.querySelector('.dim'); new MutationObserver(() => { if (e.style.display === 'none') window.__off++; }).observe(e, { attributes: true, attributeFilter: ['style'] });
      (function f() { if (getComputedStyle(e).opacity < 1) window.__off++; if (!window.__stop) requestAnimationFrame(f); })(); });
    await p.hover('#b'); await p.waitForTimeout(500);
    l = await look();
    assert.deepEqual([l.shown, l.op, await p.evaluate(() => (window.__stop = 1, window.__off)), await p.evaluate(() => document.body.classList.contains('menu--open'))], [true, 1, 0, true], `${w}: menu open and page dimmed all the way from one link to the next`);
    // Leaving: fades out like live, then gone.
    await p.mouse.move(w / 2, 700, { steps: 3 }); await p.waitForTimeout(250);
    l = await look();
    assert.ok(l.shown && l.op > 0 && l.op < 1, `${w}: fading out just after the menu closes (opacity ${l.op})`);
    await p.waitForTimeout(500);
    assert.equal((await look()).shown, false, `${w}: gone once faded`);
    // Shown by our own tools (the stylesheet step), a state closes at once.
    await p.evaluate(() => { window.__pvAct(0, 1); window.__pvAct(0, 0); });
    assert.equal((await look()).shown, false, `${w}: closed by a tool, hidden at once`);
    await p.close();
  }
} finally { await browser.close(); }
console.log('megamenu-dim: ok');
process.exit(0);
