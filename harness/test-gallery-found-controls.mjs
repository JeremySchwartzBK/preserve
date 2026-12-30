// A carousel the capture steps with the keys, whose arrows and dots are the site's own with nothing to name them:
// "button.arrow.left" and "button.arrow.right" with no words and no label, and a row of dots, the one for the slide
// on screen wearing "active". The dots were passed over because they are themselves among the parts that change,
// the arrows because no list names them, and all of them did nothing in the copy (Primitive's hero and product rows,
// Shopify working set, 2026-12-23). The dots are pickers, and a pair of buttons is tried on the live page: the one
// that brings up the second slide is "next". Not on Squarespace. Usage: node test-gallery-found-controls.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const slides = Array.from({ length: 4 }, (_, i) => `<div class="slide" style="flex:0 0 1200px"><div class="card">Slide ${i + 1} <button class="inside">More</button></div></div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.hero-slider{margin:300px 40px;width:1200px;position:relative}.view{overflow:hidden}.track{display:flex;transition:transform .2s}.card{height:200px;border:1px solid #888;margin:0 8px}
.arrow{position:absolute;top:0;width:60px;height:200px;border:0;background:#0002}.arrow.left{left:0}.arrow.right{right:0}.dot{width:12px;height:12px;border-radius:6px;border:0;background:#bbb;margin:4px}.dot.active{background:#222}</style></head><body>
<section class="shopify-section" id="shopify-section-hero"><div class="hero-slider"><div class="view" tabindex="0"><div class="track" style="transform:translateX(0px)">${slides}</div></div>
<div class="arrows"><button class="arrow left"><span class="icon"></span></button><button class="arrow right"><span class="icon"></span></button></div>
<div class="dots">${[0, 1, 2, 3].map((i) => `<button class="dot${i ? '' : ' active'}"></button>`).join('')}</div></div></section>
<script>
var v=document.querySelector('.view'),t=v.querySelector('.track'),d=[].slice.call(document.querySelectorAll('.dot')),i=0;
function go(n){i=(n+4)%4;t.style.transform='translateX('+(-1200*i)+'px)';d.forEach(function(b,k){b.className=k===i?'dot active':'dot'})}
v.addEventListener('keydown',function(e){if(document.activeElement!==v)return;if(e.keyCode===39)go(i+1);if(e.keyCode===37)go(i-1)});
document.querySelector('.arrow.left').onclick=function(){go(i-1)};document.querySelector('.arrow.right').onclick=function(){go(i+1)};
d.forEach(function(b,k){b.onclick=function(){go(k)}});
</script></body></html>`;
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(html);
  const r = (await recordGalleries(p, { watchMs: 1500 })).find((x) => x.kind === 'hero-slider');
  assert.ok(r, 'the carousel is found');
  assert.equal(r.how, 'keys', JSON.stringify(r)); assert.equal(r.steps, 4, JSON.stringify(r));
  const marks = await p.evaluate(() => ({ next: [...document.querySelectorAll('[data-pv-gal-next]')].map((e) => e.className), prev: [...document.querySelectorAll('[data-pv-gal-prev]')].map((e) => e.className), picks: [...document.querySelectorAll('[data-pv-gal-pick]')].map((e) => e.getAttribute('data-pv-gal-pick')), at: document.querySelector('.track').style.transform, dot: document.querySelector('.dot.active') === document.querySelector('.dot') }));
  if ((process.env.PRESERVE_OFF || '').split(',').includes('galleryFoundControls')) { assert.deepEqual([marks.next.length, marks.prev.length, marks.picks.length], [0, 0, 0], 'switched off: none is found'); console.log('gallery found controls: off'); process.exit(0); }
  assert.deepEqual(r.pick, [0, 1, 2, 3], 'each dot brings up its slide: ' + JSON.stringify(r));
  assert.equal(marks.picks.length, 4, 'the four dots are pickers');
  assert.deepEqual(marks.next, ['arrow right'], 'the right arrow is "next": ' + JSON.stringify(marks));
  assert.deepEqual(marks.prev, ['arrow left'], 'the left one "previous"');
  assert.equal(marks.at, 'translateX(0px)', 'the page is put back on its first slide'); assert.ok(marks.dot, 'with its first dot on');
  // A row that stops at its ends and switches its arrows off there: the arrows are then changing parts themselves, and
  // were left out for it (Primitive's product row, 2026-12-24).
  const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p2.setContent(html.replace('<button class="arrow left">', '<button class="arrow left disabled">').replace('.arrow.left{left:0}', '.arrow.left{left:0}.arrow.disabled{opacity:.3}')
    .replace("function go(n){i=(n+4)%4;", "function go(n){i=Math.max(0,Math.min(3,n));document.querySelector('.arrow.left').classList.toggle('disabled',i===0);document.querySelector('.arrow.right').classList.toggle('disabled',i===3);"));
  const r2 = (await recordGalleries(p2, { watchMs: 1500 })).find((x) => x.kind === 'hero-slider');
  const m2 = await p2.evaluate(() => [document.querySelector('.arrow.right').hasAttribute('data-pv-gal-next'), document.querySelector('.arrow.left').hasAttribute('data-pv-gal-prev')]);
  assert.deepEqual(m2, [true, true], 'arrows that switch off at the ends are found too: ' + JSON.stringify(r2));
  // One that plays by itself: its arrows are found from whichever slide it is on (Primitive's message strip, 2026-12-28).
  // A pair of buttons that says it opens something, in the same bar, is never pressed.
  for (const off of ['', 'autoFoundArrows']) {
    process.env.PRESERVE_OFF = off; const p3 = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p3.setContent(html.replace(/<div class="dots">.*?<\/div>/, '<div class="tools"><button aria-expanded="false" class="tool" onclick="window.opened=1"></button><button aria-expanded="false" class="tool" onclick="window.opened=1"></button></div>')
      .replace('</script></body>', 'var T=setInterval(function(){go(i+1)},2500);[].forEach.call(document.querySelectorAll(".arrow"),function(a){a.addEventListener("click",function(){clearInterval(T);T=setInterval(function(){go(i+1)},2500)})});</script></body>'));
    const r3 = (await recordGalleries(p3, { watchMs: 6000 })).find((x) => x.kind === 'hero-slider');
    assert.ok(r3 && r3.auto > 0, 'it plays by itself: ' + JSON.stringify(r3));
    const m3 = await p3.evaluate(() => [[...document.querySelectorAll('[data-pv-gal-next]')].map((e) => e.className).join(), [...document.querySelectorAll('[data-pv-gal-prev]')].map((e) => e.className).join(), window.opened || 0]);
    assert.deepEqual(m3, off ? ['', '', 0] : ['arrow right', 'arrow left', 0], (off || 'on') + ': ' + JSON.stringify([m3, r3])); await p3.close();
  }
  // Arrows that are plain pictures, each in a box of its own named by its side, the one that leads nowhere faded out, on
  // a slideshow that stops at its ends (Premiata's hero, 2026-12-29).
  for (const off of ['', 'boxArrows']) {
    process.env.PRESERVE_OFF = off; const p4 = await b.newPage({ viewport: { width: 1440, height: 900 } });
    const pic = (n) => `<div class="nav"><div class="row--${n}" tabindex="-1"><img class="menu-${n}" width="16" height="12" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="></div></div>`;
    await p4.setContent(html.replace(/<div class="dots">.*?<\/div>/, '').replace('</style>', '.row--prev,.row--next{position:absolute;top:90px;z-index:3;cursor:pointer}.row--prev{left:30px}.row--next{right:30px}.gone{opacity:0}</style>')
      .replace(/<button class="arrow left">.*?<\/button>/, pic('prev')).replace(/<button class="arrow right">.*?<\/button>/, pic('next'))
      .replace(/function go\(n\)\{[\s\S]*?\n/, "function go(n){i=Math.max(0,Math.min(3,n));t.style.transform='translateX('+(-1200*i)+'px)';document.querySelector('.row--prev').classList.toggle('gone',i===0);document.querySelector('.row--next').classList.toggle('gone',i===3)}go(0);\n")
      .replace(/document\.querySelector\('\.arrow\.left'\)[^\n]*/, "document.querySelector('.menu-prev').onclick=function(){go(i-1);t.setAttribute('data-way','back');again()};document.querySelector('.menu-next').onclick=function(){go(i+1);t.setAttribute('data-way','on');again()};var T;function again(){clearInterval(T);T=setInterval(function(){go(i===3?0:i+1)},2500)}again();"));
    const r4 = (await recordGalleries(p4, { watchMs: 6000 })).find((x) => x.kind === 'hero-slider');
    assert.ok(r4 && r4.auto > 0, 'it plays by itself: ' + JSON.stringify(r4));
    const m4 = await p4.evaluate(() => ['next', 'prev'].map((k) => [...document.querySelectorAll(`[data-pv-gal-${k}]`)].map((e) => e.className.split(' ')[0]).join()));
    assert.deepEqual(m4, off ? ['', ''] : ['row--next', 'row--prev'], (off || 'on') + ': ' + JSON.stringify([m4, r4])); await p4.close();
  }
  delete process.env.PRESERVE_OFF;
  console.log('gallery found controls: ok');
} finally { await b.close(); }
process.exit(0);
