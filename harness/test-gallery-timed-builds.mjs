// A slideshow on a timer that puts each slide's picture in as the slide comes up (a slick hero on Dear Grain's home
// page, Shopify held-back stores, 2026-12-22): the recorder saw elements arrive, called it a gallery that changes
// its own parts and left it unrecorded, so the copy's hero stood still. Now it is left to play until a few turns
// pass with nothing new and is recorded again. Every platform but Squarespace for now.
// Usage: node test-gallery-timed-builds.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const slides = Array.from({ length: 3 }, (_, i) => `<div class="slide${i ? '' : ' is-active'}"><div class="bg">${i ? '' : `<picture><img src="${px}"></picture>`}</div><h2>Slide ${i + 1}</h2><img class="badge" src="${px}"></div>`).join('');
const html = `<!doctype html><html><head><style>body{margin:0;height:3000px}.hero-slideshow{position:relative;width:1200px;height:500px}.slide{position:absolute;inset:0;opacity:0;transition:opacity .3s}.slide.is-active{opacity:1}.bg,.bg img{position:absolute;inset:0;width:100%;height:100%}.badge{width:40px;height:40px}</style></head><body>
<section class="shopify-section" id="shopify-section-hero"><div class="hero-slideshow">${slides}</div></section>
<script>
var s=[].slice.call(document.querySelectorAll('.slide')),i=0;
setInterval(function(){s[i].classList.remove('is-active');i=(i+1)%3;var bg=s[i].querySelector('.bg');if(!bg.firstChild)bg.innerHTML='<picture><img src="${px}"></picture>';s[i].classList.add('is-active')},1500);
</script></body></html>`;
const b = await launch();
try {
  const rec = async (anyKeys) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(html);
    const all = await recordGalleries(p, { watchMs: 4000, ...(anyKeys ? {} : { anyKeys: false }) });
    await p.close(); return all.filter((x) => x.auto);
  };
  const on = await rec(true);
  const kept = on.find((x) => !x.skip);
  assert.ok(kept, `recorded once its slides are built: ${JSON.stringify(on)}`);
  assert.equal(kept.how, 'timer'); assert.ok(kept.steps >= 3, `steps ${kept.steps}`);
  const off = await rec(false);
  assert.ok(off.length && off.every((x) => x.skip), `without the rule it is left out: ${JSON.stringify(off)}`);
  // One that asks for more cards as it comes to its last (a review app's strip; Rosie Ray, 2026-12-30): it never came
  // round while it was watched. The request gets no answer while it is, so the row goes round the cards it has.
  const more = html.replace(/if\(!bg.firstChild\).*?<\/picture>';/, `if(i===2)fetch('data:application/json,[1]').then(function(r){return r.json()}).then(function(){var n=s[0].cloneNode(true);n.classList.remove('is-active');s[0].parentNode.appendChild(n);s.push(n)});`).replace('(i+1)%3', '(i+1)%s.length').replace(/<div class="bg"><\/div>/g, `<div class="bg"><picture><img src="${px}"></picture></div>`);
  assert.ok(more.includes('fetch('));
  const asks = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'noMoreAsked'; else delete process.env.PRESERVE_OFF;
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.setContent(more);
    const all = await recordGalleries(p, { watchMs: 4000, maxMs: 9000 });
    const again = await p.evaluate(() => fetch('data:application/json,[2]').then((r) => r.json()));
    assert.deepEqual(again, [2], 'afterwards the page is answered again'); await p.close(); return all.filter((x) => x.auto);
  };
  const w = await asks(false);
  const row = w.find((x) => !x.skip);
  assert.ok(row && row.stop === 'back to the first slide' && row.steps >= 3 && row.unasked >= 1, `goes round the cards it has: ${JSON.stringify(w)}`);
  const w2 = await asks(true); delete process.env.PRESERVE_OFF;
  assert.ok(!w2.some((x) => !x.skip && x.stop === 'back to the first slide'), `without the rule it does not: ${JSON.stringify(w2)}`);
  console.log('gallery timed builds: ok');
} finally { await b.close(); }
