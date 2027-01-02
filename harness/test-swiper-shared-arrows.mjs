// Two rows the site set up with the same pair of arrows: each arrow moves both rows on the live page, and does in the
// copy (capture.mjs snapshotDom lists the earlier rows beside the arrow's name, build.mjs SLIDER_SCRIPT binds every
// arrow named for a row). Uptut's testimonials and trainings (Webflow held-back set, 2026-12-25) are both given
// "#left-button" and "#right-button", ids the page uses for the arrows of each row and for a picture inside one:
// the copy named all of them for the second row, and the first row never moved (control-does-nothing).
// Made-up page. Usage: node test-swiper-shared-arrows.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { snapshotDom } from './capture.mjs';
import { SLIDER_SCRIPT } from './build.mjs';

const row = (id) => `<div class="head"><a id="left-button" class="${id}-left" role="button" href="#"><img id="left-button" alt="" width="16" height="16" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="></a><a id="right-button" class="${id}-right" role="button" href="#"></a></div>
<div class="swiper swiper-initialized" id="${id}"><div class="swiper-wrapper">${[1, 2, 3, 4, 5, 6].map((j) => `<div class="swiper-slide">${j}</div>`).join('')}</div></div>`;
const html = `<!doctype html><body style="margin:0"><style>.head{display:flex;gap:8px;padding:10px}.head a{display:block;width:32px;height:32px;background:#333}
.swiper{overflow:hidden;width:600px}.swiper-wrapper{display:flex}.swiper-slide{flex:0 0 190px;margin-right:15px;height:100px;background:#9ab}</style>
<section style="width:600px;margin:0 60px">${row('a')}</section><section style="width:600px;margin:40px 60px">${row('b')}</section>
<script>for (const id of ['a', 'b']) document.getElementById(id).swiper = { params: { effect: 'slide', speed: 100, loop: false, slidesPerView: 3, spaceBetween: 15 }, navigation: { nextEl: [...document.querySelectorAll('#right-button')], prevEl: [...document.querySelectorAll('#left-button')] } };</script></body>`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const run = async (on) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } }); await page.setContent(html);
  await page.evaluate(`(() => { ${on ? 'window.__pvSharedArrows = 1;' : ''} (${snapshotDom})(); })()`);
  const marks = await page.evaluate(() => [...document.querySelectorAll('.head a')].map((e) => [e.className, e.getAttribute('data-pv-swiper-next') ?? e.getAttribute('data-pv-swiper-prev'), e.getAttribute('data-pv-swiper-next-too') ?? e.getAttribute('data-pv-swiper-prev-too')]));
  await page.setContent((await page.content()).replace(/<script>[\s\S]*?<\/script>/, '').replace('</body>', (on ? '' : '<script>window.__pvNoSharedArrows=1</script>') + SLIDER_SCRIPT + '</body>'));
  await page.waitForTimeout(300);
  const at = () => page.evaluate(() => ['a', 'b'].map((id) => Math.round(document.querySelector('#' + id + ' .swiper-slide').getBoundingClientRect().left)));
  const press = async (sel) => { const q = await (await page.$(sel)).boundingBox(); await page.mouse.click(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(400); };
  return { page, marks, at, press };
};
{
  const { page, marks, at, press } = await run(true);
  assert.deepEqual(marks, [['a-left', '1', '0'], ['a-right', '1', '0'], ['b-left', '1', '0'], ['b-right', '1', '0']], 'each arrow is named for the last row and lists the first: ' + JSON.stringify(marks));
  const x0 = await at(); await press('.a-right'); const x1 = await at();
  assert.ok(x1[0] < x0[0] - 100 && x1[1] < x0[1] - 100, 'the first row\'s "next" moves both rows, once each: ' + JSON.stringify([x0, x1]));
  assert.equal(x0[0] - x1[0], x0[1] - x1[1], 'by one step each');
  await press('.b-right'); const x2 = await at();
  assert.ok(x2[0] < x1[0] - 100 && x2[1] < x1[1] - 100, 'and so does the second row\'s: ' + JSON.stringify([x1, x2]));
  // (The site's own code, where the copy keeps it running on one of the rows, hears the press too.)
  await page.evaluate(() => { window.__heard = 0; document.querySelector('.a-left').addEventListener('click', () => window.__heard++); });
  await press('.a-left img'); const x3 = await at();
  assert.deepEqual(x3, x1, 'a press on the picture inside "previous" steps both back once: ' + JSON.stringify([x2, x3]));
  assert.equal(await page.evaluate(() => window.__heard), 1, 'and reaches a listener of the site\'s on the arrow');
  await page.close();
}
{
  const { page, marks, at, press } = await run(false);
  assert.ok(marks.every((m) => m[1] === '1' && m[2] == null), 'rule off: every arrow named for the last row alone: ' + JSON.stringify(marks));
  const x0 = await at(); await press('.a-right'); const x1 = await at();
  assert.ok(x1[0] === x0[0], 'and the first row does not move, as before: ' + JSON.stringify([x0, x1]));
  await page.close();
}
// Two slideshows the site tied together (Swiper's "controller"; Robags' hero, bag in front and wall behind, 2026-12-30):
// a press, a drag and the first one's timer take the other along; one that is taken along plays no timer of its own.
for (const on of [true, false]) {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  const one = (id) => `<div class="swiper swiper-initialized" id="${id}" style="margin:20px;width:600px;overflow:hidden"><div class="swiper-wrapper" style="display:flex">${[1, 2, 3, 4].map((j) => `<div class="swiper-slide${j === 1 ? ' swiper-slide-active' : ''}" style="flex:0 0 600px;height:150px">${id}${j}</div>`).join('')}</div></div>`;
  await page.setContent(`<!doctype html><body style="margin:0"><div id="n" class="swiper-button-next" style="width:40px;height:40px">&gt;</div>${one('a')}${one('b')}</body>`);
  await page.evaluate((on) => { const [a, b] = ['a', 'b'].map((id) => { const el = document.getElementById(id); return (el.swiper = { el, params: { effect: 'slide', speed: id === 'a' ? 300 : 50, loop: false, slidesPerView: 1, spaceBetween: 0, autoplay: id === 'a' ? { enabled: true, delay: 2500 } : { enabled: false } }, navigation: id === 'a' ? { nextEl: document.getElementById('n') } : {} }); });
    a.controller = { control: b }; b.controller = { control: [a] }; b.el.__pvSwSelf = 2800; if (on) window.__pvSwPairs = 1; }, on);
  await page.evaluate(`(${snapshotDom})()`);
  const cfg = await page.evaluate(() => ['a', 'b'].map((id) => { const c = JSON.parse(document.getElementById(id).getAttribute('data-pv-swiper')); return [c.ctl || null, c.autoplay]; }));
  assert.deepEqual(cfg, on ? [[[1], 2500], [[0], 0]] : [[null, 2500], [null, 2750]], 'who takes whom along, and who has the timer');
  await page.setContent((await page.content()).replace('</body>', SLIDER_SCRIPT + '</body>')); await page.waitForTimeout(200);
  const at = () => page.evaluate(() => ['a', 'b'].map((id) => Math.round((20 - document.querySelector('#' + id + ' .swiper-slide').getBoundingClientRect().left) / 6) / 100));
  const press = async () => { await page.mouse.click(20, 20); await page.waitForTimeout(450); };
  await press(); assert.deepEqual(await at(), on ? [1, 1] : [1, 0], 'a press on the first one\'s arrow');
  if (on) {
    await page.mouse.move(500, 300); await page.mouse.down(); for (const x of [450, 400, 350]) await page.mouse.move(x, 300); const mid = await at(); assert.ok(Math.abs(mid[0] - 1.25) < 0.03 && mid[0] === mid[1], 'both go along with a drag on the second: ' + mid);
    await page.waitForTimeout(350); await page.mouse.up(); await page.waitForTimeout(500); assert.deepEqual(await at(), [2, 2], 'and come to rest together');
    await page.waitForFunction(() => document.querySelector('#a .swiper-slide').getBoundingClientRect().left < -1700, null, { timeout: 6000 }); await page.waitForTimeout(100); assert.deepEqual(await at(), [3, 3], 'the timer takes both on');
  }
  await page.close();
}
// Photos and words as two slideshows, tied by a listener of the theme's own, the words of the slides that are not up held
// out of sight by its script and let in at each turn (Koiyu's hero, 2027-01-01): seen over a few turns, a swipe on
// either takes both along and every slide has its words.
{
  const { noteSwipers } = await import('./capture.mjs');
  const fade = (id, inner) => `<div class="swiper swiper-initialized" id="${id}" style="width:600px;overflow:hidden"><div class="swiper-wrapper" style="display:flex">${[0, 1, 2].map((j) => `<div class="swiper-slide${j ? '' : ' swiper-slide-active'}" data-swiper-slide-index="${j}" style="flex:0 0 600px;height:150px;opacity:${j ? 0 : 1};transform:translate3d(${-600 * j}px,0,0)">${inner(j)}</div>`).join('')}</div></div>`;
  const site = `<!doctype html><body style="margin:0"><section>${fade('pics', (j) => `<div class="pic" style="height:150px;background:hsl(${j * 90},50%,60%);transform:scale(${j ? 1.08 : 1})"></div>`)}${fade('words', (j) => `<p class="w" style="opacity:${j ? 0 : 1};transform:translateY(${j ? 40 : 0}px)">Words ${j}</p>`)}</section>
<script id="site">const S=['pics','words'].map((id)=>{const el=document.getElementById(id),H=[],w={el,realIndex:0,activeIndex:0,slides:[...el.querySelectorAll('.swiper-slide')],params:{effect:'fade',speed:100,loop:true,slidesPerView:1,spaceBetween:0,autoplay:id==='words'?{enabled:true,delay:900}:{enabled:false}},on:(n,f)=>H.push([n,f]),to(i){if(w.realIndex===i)return;w.realIndex=w.activeIndex=i;w.slides.forEach((e,j)=>{e.style.opacity=j===i?1:0;e.classList.toggle('swiper-slide-active',j===i)});
H.forEach(([n,f])=>f());S.forEach((o)=>o.to(i));const t=w.slides[i].querySelector('.w,.pic'),W=t.className==='w',K=W?{opacity:[0,1],transform:['translateY(40px)','translateY(0px)']}:{transform:['scale(1.08)','scale(1)']};t.animate(K,{duration:W?300:500,delay:W?50:0,easing:'ease-out'});t.style.transform=W?'translateY(0px)':'scale(1)';if(W)t.style.opacity=1;
w.slides.forEach((e,j)=>{const q=e.querySelector('.w');if(q&&j!==i){q.style.opacity=0;q.style.transform='translateY(40px)'}const c=e.querySelector('.pic');if(c&&j===(i+1)%3)c.style.transform='scale(1.08)'})}};return el.swiper=w});setInterval(()=>S[1].to((S[1].realIndex+1)%3),900)</script></body>`;
  const made = async (on) => { const p = await browser.newPage({ viewport: { width: 700, height: 400 } }); await p.setContent(site); await p.evaluate(noteSwipers, { timed: true }); await p.waitForTimeout(4300);
    await p.evaluate(`(() => { window.__pvSwPairs = 1; ${on ? 'window.__pvSwTogether = window.__pvSwInsides = 1;' : ''} (${snapshotDom})(); })()`); const h = (await p.content()).replace(/<script id="site">[\s\S]*?<\/script>/, '').replace('</body>', SLIDER_SCRIPT + '</body>'); await p.close(); return h; };
  const [yes, no] = await Promise.all([made(true), made(false)]);
  const play = async (h) => { const p = await browser.newPage({ viewport: { width: 700, height: 400 } }); await p.setContent(h.replace(/&quot;autoplay&quot;:[1-9]\d*/g, '&quot;autoplay&quot;:0')); await p.waitForTimeout(200); const out = [];
    const look = () => p.evaluate(() => { const up = ['pics', 'words'].map((id) => [...document.querySelectorAll('#' + id + ' .swiper-slide')].findIndex((e) => e.style.opacity === '1')), w = document.querySelectorAll('.w')[up[1]], c = document.querySelectorAll('.pic')[up[0]]; return [up[0] === up[1], +getComputedStyle(w).opacity, c.getBoundingClientRect().width]; });
    for (const y of [200, 80, 200]) { await p.mouse.move(450, y); await p.mouse.down(); await p.mouse.move(200, y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(800); out.push(await look()); } await p.close(); return out; };
  const [good, bad] = await Promise.all([play(yes), play(no)]);
  assert.deepEqual(good, Array(3).fill([true, 1, 600]), 'both go together, with words and the photo at its size: ' + JSON.stringify(good));
  assert.ok(bad.some((x) => !x[0]) && bad.some((x) => x[1] === 0), 'the rules off: apart, and slides without words: ' + JSON.stringify(bad));
  const marks = await (async () => [...yes.matchAll(/data-pv-swin="([^"]*)"/g)].map((m) => JSON.parse(m[1].replace(/&quot;/g, '"'))))();
  assert.ok(marks.length === 6 && marks.some((m) => m[1] === 300 && Math.abs(m[0] - 50) <= 40 && m[2] === 'ease-out') && marks.some((m) => m[1] === 500), 'in the site\'s own time: ' + JSON.stringify(marks));
}
// And one arrow for both of such a pair (Koiyu's hero once more, 2027-01-02): a press takes both on by one slide, not by
// one for each of them, which in a round of three came back to where it was. Saved on different slides, they start on that
// of the one with the timer.
for (const off of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 700, height: 500 } });
  const one = (id) => `<div class="swiper swiper-initialized" id="s${id}" data-pv-swiper='${JSON.stringify({ id, effect: 'fade', speed: 50, loop: true, autoplay: id ? 60000 : 0, spv: 1, gap: 0, ctl: [1 - id] })}' style="width:600px;overflow:hidden"><div class="swiper-wrapper" style="display:flex">${[2, 0, 1, 2, 0].map((j, k) => `<div class="swiper-slide${k === (id ? 1 : 3) ? ' swiper-slide-active' : ''}${k === 0 || k === 4 ? ' swiper-slide-duplicate' : ''}" data-swiper-slide-index="${j}" style="flex:0 0 600px;height:150px">${j}</div>`).join('')}</div></div>`;
  await page.setContent(`<!doctype html><body style="margin:0"><button data-pv-swiper-next="1" data-pv-swiper-next-too="0" style="width:40px;height:40px">&gt;</button>${one(0)}${one(1)}${off ? '<script>window.__pvNoPairOnce=window.__pvNoPairStart=1</script>' : ''}${SLIDER_SCRIPT}</body>`); await page.waitForTimeout(150);
  const up = () => page.evaluate(() => [0, 1].map((i) => document.querySelector('#s' + i + ' .swiper-slide-active').getAttribute('data-swiper-slide-index')).join(''));
  const seen = [await up()]; for (let i = 0; i < 4; i++) { await page.mouse.click(20, 20); await page.waitForTimeout(300); seen.push(await up()); }
  if (off) assert.notDeepEqual(seen, ['00', '11', '22', '00', '11'], 'switched off: two at a time'); else assert.deepEqual(seen, ['00', '11', '22', '00', '11'], 'round by one slide a press: ' + seen);
  if (off) assert.equal(seen[0], '20', 'switched off: each on the slide it was saved on');
  await page.close();
}
await browser.close();
console.log('swiper shared arrows: ok');
process.exit(0);
