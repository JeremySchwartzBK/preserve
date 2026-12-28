// A header that folds by heights its script writes, on a site with no <header>: Primitive Skate's phone header is a
// plain box held at the window's top, and once the page leaves the top it folds its search row away by writing
// "height: 0px" on one box and taking the height off another, drawn out over a moment; no class changes. Nothing of
// it was watched, and the copy's header stayed 124 px tall where the live one is 89 (Shopify working set,
// 2026-12-25). The box is found by its place (PRESERVE_OFF=headerByPlace), the heights are noted once they have
// settled (PRESERVE_OFF=headerScrollHeight), and our stand-in writes them from the same depth down.
// Also a state the theme writes on a box around the <header> that holds nothing else (B2B Lifelikes' <sticky-block>,
// 2026-12-27; PRESERVE_OFF=headerOuterBoxes): the copy's bar stays with the window.
// Usage: node test-header-scroll-height.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { headerScroll } = await import('./capture.mjs');
const { HEADER_SCROLL_SCRIPT } = await import('./build.mjs');
const html = `<!doctype html><html><head><style>body{margin:0;height:4000px}.site-top{position:fixed;top:0;left:0;right:0;background:#fff}
.bar{height:50px}.fold{overflow:hidden;transition:height .3s linear}.row{height:36px;background:#ddd}.under{overflow:hidden;background:#eee;transition:height .3s linear}</style></head>
<body><div class="site-top"><div class="bar"><nav><a href="/">Shop name</a></nav></div><div class="fold"><div class="row">Search</div></div><div class="under" style="height: 35px;">Free delivery</div></div>
<script>var on=false;addEventListener('scroll',function(){var s=scrollY>60;if(s===on)return;on=s;var f=document.querySelector('.fold'),u=document.querySelector('.under');
if(s){f.style.height='36px';f.offsetHeight;f.style.height='0px';u.style.height='0px';setTimeout(function(){if(on)u.style.removeProperty('height')},320);u.classList.toggle('gone',true)}
else{f.style.removeProperty('height');u.classList.remove('gone');u.style.height='35px'}})</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 800 } });
  const run = async (off) => { if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF; await p.setContent(html); const r = await headerScroll(p); delete process.env.PRESERVE_OFF; return r; };
  const on = await run();
  assert.ok(on.header, 'the box held at the top with the menu is taken as the header');
  assert.ok(on.marks.includes('~height=0px@61'), 'the height written on the folding row is noted: ' + on.marks);
  const saved = await p.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); return document.documentElement.outerHTML; });
  await p.setContent(saved.replace('.gone{', '.gone{').replace('</body>', HEADER_SCROLL_SCRIPT + '</body>'));
  const tall = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(500); return p.evaluate(() => Math.round(document.querySelector('.fold').getBoundingClientRect().height)); };
  assert.equal(await tall(0), 36, 'the copy at the top: the search row shows');
  assert.equal(await tall(400), 0, 'the copy scrolled: the row is folded away');
  assert.equal(await tall(0), 36, 'and back at the top it shows again');
  assert.equal((await run('headerByPlace')).header, false, 'switch off: a site with no <header> has none, as before');
  assert.ok(!(await run('headerScrollHeight')).marks.some((m) => m.startsWith('~height')), 'switch off: heights are not noted, as before');
  const WRAP = `<!doctype html><html><head><style>body{margin:0;height:4000px}sticky-block{display:block}header{position:relative;height:90px;background:#fff}[data-revealed="true"] header{position:fixed;top:0;left:0;right:0}</style></head>
<body><div class="page"><div class="sec"><sticky-block data-revealed="false"><header><nav><a href="/">Shop</a></nav></header></sticky-block></div><p>Words</p></div>
<script>addEventListener('scroll',function(){var s=scrollY>120,e=document.querySelector('sticky-block');e.setAttribute('data-revealed',s);if(s)e.style.height='90px';else e.style.removeProperty('height')})</script></body></html>`;
  const wrapped = async (off) => { if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF; await p.setContent(WRAP); const r = await headerScroll(p); delete process.env.PRESERVE_OFF; return r.marks; };
  assert.deepEqual(await wrapped('headerOuterBoxes'), [], 'switch off: nothing is noted, as before');
  assert.deepEqual((await wrapped()).sort(), ['@data-revealed=true@121', '~height=90px@121'], 'the setting and height on the box around the header');
  const w2 = await p.evaluate(() => { document.querySelectorAll('script').forEach((x) => x.remove()); return document.documentElement.outerHTML; });
  await p.setContent(w2.replace('</body>', HEADER_SCROLL_SCRIPT + '</body>'));
  const barAt = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(400); return p.evaluate(() => [Math.round(document.querySelector('header').getBoundingClientRect().top), Math.round(document.querySelector('p').getBoundingClientRect().top + scrollY)]); };
  const t0 = await barAt(0), t1 = await barAt(900), t2 = await barAt(0);
  assert.equal(t1[0], 0, 'the copy scrolled: the bar stays at the top of the window');
  assert.equal(t1[1], t0[1], 'and the page below it has not jumped'); assert.deepEqual(t2, t0, 'back at the top it is as it was');
  console.log('header scroll height: ok');
} finally { await b.close(); }
