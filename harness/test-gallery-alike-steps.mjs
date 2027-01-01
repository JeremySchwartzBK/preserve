// A slideshow on a timer whose progress line the site's code keeps counting in a style variable is recorded with more
// than one step per slide (each reading of the variable is a step). An arrow or a swipe in the copy goes on to the next
// slide, never to the same slide's next reading: Maiden Home's phone carousels sat still under a swipe (Shopify round 3).
// Usage: node test-gallery-alike-steps.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordGalleries } = await import('./capture.mjs');
const { GALLERY_SCRIPT } = await import('./build.mjs');

const SITE = `<script id="site">
var i = 0, t0 = Date.now(), sl = [].slice.call(document.querySelectorAll('.slide')), bar = document.querySelector('.bar');
setInterval(function () { var t = (Date.now() - t0) / 1600; if (t >= 1) { t0 = Date.now(); t = 0; i = (i + 1) % sl.length; sl.forEach(function (e, j) { if (j === i) e.setAttribute('data-active', ''); else e.removeAttribute('data-active'); }); }
  bar.style.setProperty('--intervalTime', String(Math.round(t * 2) / 2)); }, 50);
</script>`;
const html = `<!doctype html><body style="margin:0"><style>.slide{position:absolute;inset:0;opacity:0}.slide[data-active]{opacity:1}.bar{height:4px;background:#000;width:calc(var(--intervalTime) * 100%)}</style>
<div class="shopify-section" id="shopify-section-a"><div class="feature-carousel" style="position:relative;width:900px;height:400px">
${[0, 1, 2].map((j) => `<div class="slide" data-slide="${j}"${j ? '' : ' data-active=""'} style="background:hsl(${j * 90},50%,60%)"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Slide ${j + 1}</div>`).join('')}
<div class="bar" data-indicator="" style="--intervalTime: 0;position:absolute;bottom:0;left:0"></div></div></div>${SITE}</body>`;

const b = await launch();
const page = await b.newPage({ viewport: { width: 1100, height: 700 } });
await page.setContent(html); await page.waitForTimeout(300);
const out = await recordGalleries(page, { watchMs: 4000, maxSteps: 12, maxMs: 30000 });
const g = out.find((r) => r.how === 'timer');
assert.ok(g, 'recorded from its timer: ' + JSON.stringify(out));
const copy = (await page.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>');
const c = await b.newPage({ viewport: { width: 1100, height: 700 } });
await c.setContent(copy); await c.waitForTimeout(200);
await c.evaluate(() => { window.__pvStill = true; });
const cfg = await c.evaluate(() => JSON.parse(document.querySelector('[data-pv-gal]').getAttribute('data-pv-gal')));
if (process.env.DBG) console.log(JSON.stringify(g), cfg.steps.length, JSON.stringify(cfg.steps).slice(0, 600));
const on = () => c.evaluate(() => [...document.querySelectorAll('.slide')].findIndex((e) => e.hasAttribute('data-active')));
const swipe = async (dir) => { await c.mouse.move(450 + 150 * dir, 200); await c.mouse.down(); await c.mouse.move(450 - 150 * dir, 200, { steps: 6 }); await c.mouse.up(); await c.waitForTimeout(150); };
const seen = [await on()];
for (let k = 0; k < 3; k++) { await swipe(1); seen.push(await on()); }
assert.deepEqual(seen.slice(1), [1, 2, 0].map((d) => (seen[0] + d) % 3), 'each swipe shows the next slide: ' + seen);
await swipe(-1); assert.equal(await on(), (seen[0] + 2) % 3, 'and a swipe back the one before');
// A row whose site notes which way it last went: one more press at the end turns only that note. The row keeps one step per
// page, so its dots belong to them and one tap brings its page (Homebred's product rows, 2027-01-01).
const row = `<!doctype html><body style="margin:0"><style>.strip{display:flex;width:900px}.card{width:300px;height:200px;flex:none}.dot{width:10px;height:10px;background:#999}.dot[data-active="true"]{background:#000}</style>
<div class="shopify-section" id="shopify-section-b"><div class="carousel" data-at-end="false"><div style="overflow:hidden;width:300px"><div class="strip carousel-track" data-transition="" style="transform:translateX(0%)">
${[0, 1, 2].map((j) => `<div class="card slide" tabindex="${j ? -1 : 0}"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="10" height="10">Card ${j + 1}</div>`).join('')}</div></div>
<div class="carousel-prev" tabindex="0" role="button">back</div><div class="carousel-next" tabindex="0" role="button">on</div><div style="display:flex">${[0, 1, 2].map((j) => `<div class="dot" tabindex="0" data-active="${!j}"></div>`).join('')}</div></div></div>
<script id="site">var i=0,q=function(s){return [].slice.call(document.querySelectorAll(s))};function go(k){var was=i;i=Math.max(0,Math.min(2,k));var s=q('.strip')[0];s.style.transform='translateX('+(-i*100/3)+'%)';s.setAttribute('data-transition',k>2?'at_start':i>was?'at_end':'backwards');q('.card').forEach(function(e,j){e.tabIndex=j===i?0:-1});q('.dot').forEach(function(e,j){e.setAttribute('data-active',String(j===i))});q('.carousel')[0].setAttribute('data-at-end',String(i===2))}
q('.carousel-next')[0].onclick=function(){go(i+1)};q('.carousel-prev')[0].onclick=function(){go(i-1)};q('.dot').forEach(function(e,j){e.onclick=function(){go(j)}});</script></body>`;
for (const off of [false, true]) {
  if (off) process.env.PRESERVE_OFF = 'endNoteOnly'; else delete process.env.PRESERVE_OFF;
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } }); await p.setContent(row);
  const r = (await recordGalleries(p, { watchMs: 1000, maxSteps: 12, maxMs: 30000 }))[0] || {};
  if (off) { assert.equal(r.steps, 4, 'the rule off: a step too many, as before: ' + JSON.stringify(r)); await p.close(); continue; }
  assert.deepEqual([r.steps, r.pick], [3, [0, 1, 2]], 'one step per page, each with its dot: ' + JSON.stringify(r));
  const made = (await p.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', GALLERY_SCRIPT + '</body>'); await p.close();
  const k = await b.newPage({ viewport: { width: 1100, height: 700 } }); await k.setContent(made); await k.waitForTimeout(200);
  const at = () => k.evaluate(() => document.querySelector('.strip').style.transform), seen = [];
  for (const j of [2, 0, 1]) { await k.locator('.dot').nth(j).click(); await k.waitForTimeout(700); seen.push(Math.abs(Math.round(parseFloat((await at()).replace('translateX(', '')) / 33))); }
  assert.deepEqual(seen, [2, 0, 1], 'each dot brings its own page'); await k.close();
}
delete process.env.PRESERVE_OFF;
await b.close();
assert.ok(cfg.steps.length > 3, "the recording has more than one step per slide");
console.log("ok test-gallery-alike-steps");
