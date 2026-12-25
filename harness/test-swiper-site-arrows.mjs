// Two Swiper rows on one page, each inset from its box's sides, each with arrows of the site's own: plain boxes with
// no label that call the row's "next slide" from the site's code, never handed to Swiper (Capital Group's news and
// timeline rows, 2026-12-23). In the copy the first row's arrow was only a recorded press (it moved the row once,
// then took it back), the second row's arrows did nothing, and the cards stood wider than live because the room
// for them was counted over the row's side padding too.
// The capture asks each row which boxes around it are its arrows (swiper-arrows.mjs), without moving the row and
// without leaving the page; snapshotDom hands them to our slider player; the player counts the room without the
// padding. With PRESERVE_OFF-style switches the old behaviour is shown too. Made-up page.
// Usage: node test-swiper-site-arrows.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { swiperOwnArrows } from './swiper-arrows.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const row = (id, n) => `<section class="sec" style="margin-bottom:60px"><div class="head"><h2>Row ${id}</h2><div class="btns"><div class="btn prev" id="p${id}"><svg width="20" height="20"></svg></div><div class="btn next" id="n${id}"><svg width="20" height="20"></svg></div>
<div class="btn more" id="m${id}">More</div><div class="play" id="o${id}" style="width:44px;height:44px;cursor:pointer;background:#c00"></div><a class="btn" id="l${id}" href="/elsewhere">Go</a></div></div>
<div class="swiper swiper-initialized" id="s${id}"><div class="swiper-wrapper">${Array.from({ length: n }, (_, j) => `<div class="swiper-slide" style="margin-right:20px">${j + 1}</div>`).join('')}</div></div></section>`;
const html = `<!doctype html><body style="margin:0"><style>.btns{display:flex;gap:8px;padding:0 72px}.btn{width:44px;height:44px;background:#333;color:#fff;cursor:pointer}.more{width:90px}
.swiper{overflow:hidden;padding:0 72px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 auto;width:372px;height:120px;background:#9ab}</style>
${row('a', 6)}${row('b', 8)}
<script>window.moved = []; window.more = 0;
for (const id of ['a', 'b']) { const el = document.getElementById('s' + id);
  const sw = { params: { effect: 'slide', speed: 100, loop: false, slidesPerView: 3, spaceBetween: 20 }, navigation: {}, wrapperEl: el.firstElementChild };
  Object.setPrototypeOf(sw, { slideNext() { window.moved.push(id + '+'); }, slidePrev() { window.moved.push(id + '-'); }, slideTo() { window.moved.push(id + '='); } });
  el.swiper = sw;
  document.getElementById('n' + id).addEventListener('click', () => sw.slideNext());
  document.getElementById('p' + id).addEventListener('click', () => sw.slidePrev());
  document.getElementById('m' + id).addEventListener('click', () => { window.more++; location.href = '/away'; });
  document.getElementById('o' + id).addEventListener('click', () => { window.opened = (window.opened || 0) + 1; }); }
</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 800 } });
  await ctx.route('http://site.test/**', (r) => r.fulfill({ contentType: 'text/html', body: new URL(r.request().url()).pathname === '/' ? html : '<!doctype html><title>away</title>left' }));
  const page = await ctx.newPage(); await page.goto('http://site.test/');
  const found = await swiperOwnArrows(page);
  await page.waitForTimeout(300);
  assert.equal(await page.title(), '', 'the page was not left while the boxes were pressed');
  assert.deepEqual(found.map((f) => [f.next, f.prev]), [[true, true], [true, true]], 'both rows have their two arrows found: ' + JSON.stringify(found));
  assert.deepEqual(await page.evaluate(() => window.moved), [], 'and neither row was moved by the asking');
  assert.deepEqual(await page.evaluate(() => [window.more, window.opened || 0]), [0, 0], 'a lone pressable box beside the row, and a third box of the arrows\' kind, are not pressed');
  const marks = await page.evaluate(() => ['na', 'pa', 'nb', 'pb', 'ma', 'la'].map((id) => { const e = document.getElementById(id); return e.getAttribute('data-pv-sw-next-of') || e.getAttribute('data-pv-sw-prev-of'); }));
  assert.deepEqual(marks, ['0', '0', '1', '1', null, null], 'each arrow carries its own row; "More" and the link carry none: ' + JSON.stringify(marks));
  // The rows still answer the site's own arrows afterwards.
  await page.click('#nb'); assert.deepEqual(await page.evaluate(() => window.moved), ['b+'], 'the site\'s own "next" still works after the asking');
  await page.evaluate(`(${snapshotDom})()`);
  const ids = await page.evaluate(() => ['a', 'b'].map((id) => [JSON.parse(document.getElementById('s' + id).getAttribute('data-pv-swiper')).id, document.getElementById('n' + id).getAttribute('data-pv-swiper-next'), document.getElementById('p' + id).getAttribute('data-pv-swiper-prev')]));
  for (const [sid, n, p] of ids) { assert.equal(n, String(sid), 'snapshot hands "next" to the player: ' + JSON.stringify(ids)); assert.equal(p, String(sid), 'and "previous"'); }
  const saved = (await page.content()).replace(/<script>[\s\S]*?<\/script>/, '');
  // The copy: our player alone, real presses.
  const run = async (padOut) => {
    const copy = await ctx.newPage();
    await ctx.route('http://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: saved.replace('</body>', (padOut ? '<script>window.__pvSwPadOut=1</script>' : '') + SLIDER_SCRIPT + '</body>') }));
    await copy.goto('http://copy.test/'); await copy.waitForTimeout(300);
    const at = (id) => copy.evaluate((id2) => { const s = document.querySelector('#s' + id2 + ' .swiper-slide').getBoundingClientRect(); return [Math.round(s.left), +s.width.toFixed(2)]; }, id);
    const press = async (id) => { const q = await (await copy.$('#' + id)).boundingBox(); await copy.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await copy.waitForTimeout(350); };
    const w = (await at('a'))[1], xs = [(await at('a'))[0]];
    for (let i = 0; i < 3; i++) { await press('na'); xs.push((await at('a'))[0]); }
    const b0 = (await at('b'))[0]; await press('nb'); await press('nb'); const b2 = (await at('b'))[0]; await press('pb'); const b1 = (await at('b'))[0];
    const a3 = (await at('a'))[0];
    await ctx.unroute('http://copy.test/**'); await copy.close();
    return { w, xs, b0, b2, b1, a3 };
  };
  const now = await run(false);
  // 1440 wide, 72 kept clear each side: 1296 for three cards and two gaps of 20.
  assert.ok(Math.abs(now.w - 418.67) < 0.02, 'three cards share the row without its side padding: ' + now.w);
  const step = 418.67 + 20;
  assert.deepEqual(now.xs.map((x) => Math.round((now.xs[0] - x) / step)), [0, 1, 2, 3], 'the first row moves on one card with each press: ' + JSON.stringify(now.xs));
  assert.equal(Math.round((now.b0 - now.b2) / step), 2, 'the second row answers its own "next" twice');
  assert.equal(Math.round((now.b0 - now.b1) / step), 1, 'and its own "previous"');
  assert.equal(now.a3, now.xs[3], 'the first row stays put while the second moves');
  const old = await run(true);
  assert.ok(Math.abs(old.w - 466.67) < 0.02, 'with the old count the cards fill the padding too: ' + old.w);
  console.log('ok: a site\'s own unlabelled arrows are tied to their rows, and a padded row lays out as Swiper does');
} finally { await browser.close(); }
process.exit(0);
