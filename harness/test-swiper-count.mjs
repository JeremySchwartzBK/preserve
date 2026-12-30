// The number of the slide on show and the line that fills while it stands, both kept by the site's own code beside a
// Swiper slideshow, follow the slides in the copy as well (Bumbede, 2026-12-28). A number that never changes is left.
// Usage: node test-swiper-count.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { recordSwiperCounts } = await import('./swiper-count.mjs');
const { SLIDER_SCRIPT } = await import('./build.mjs');
const page = (body) => `<!doctype html><style>.swiper{width:600px;overflow:hidden}.swiper-slide{height:60px}#line{display:block;width:0;height:4px;background:#000}</style><section><div class="swiper swiper-initialized" data-pv-swiper='${JSON.stringify({ id: 0, effect: 'fade', speed: 100, loop: true, autoplay: 900, spv: 1, gap: 0 })}'><div class="swiper-wrapper">${['a', 'b'].map((x, i) => `<div class="swiper-slide${i ? '' : ' swiper-slide-active'}">${x}</div>`).join('')}</div><b id="n">01</b><i>01</i><span style="display:block;width:100px"><span id="line"></span></span><b>02</b></div></section>${body}`;
// The site: a stand-in for Swiper, the number and the line kept by its own code.
const site = `<script>{const el=document.querySelector('.swiper'),w=el.swiper={params:{loop:true,speed:200,autoplay:{delay:2000}},slides:[...el.querySelectorAll('.swiper-slide')],realIndex:0,slideToLoop(k){w.realIndex=k;document.getElementById('n').textContent='0'+(k+1)}};document.getElementById('line').animate([{width:'0%'},{width:'100%'}],{duration:2200,fill:'forwards'})}</script>`;
const b = await launch();
try {
  const p = await b.newPage(); await p.setContent(page(site)); const got = await recordSwiperCounts(p);
  assert.deepEqual(got, { numbers: 1, lines: 1, dots: 0 }); assert.equal(await p.evaluate(() => document.getElementById('n').textContent), '01', 'left on the slide it was on');
  const marks = await p.evaluate(() => [document.getElementById('n').getAttribute('data-pv-swn'), document.getElementById('line').getAttribute('data-pv-swf'), document.querySelector('i').hasAttribute('data-pv-swn')]); assert.equal(marks[0], '2'); assert.equal(marks[2], false);
  const run = async (kept) => { const q = await b.newPage(); await q.setContent(page('').replace('id="n"', kept ? 'id="n" data-pv-swn="2"' : 'id="n"').replace('id="line"', kept ? `id="line" data-pv-swf='${marks[1].replace('2200', '900')}'` : 'id="line"') + SLIDER_SCRIPT);
    const r = await q.evaluate(async () => { const s = new Set(); let most = 0, falls = 0, last = 0; for (let t = performance.now(); performance.now() - t < 3500;) { const w = document.getElementById('line').offsetWidth, k = [...document.querySelectorAll('.swiper-slide')].findIndex((e) => e.classList.contains('swiper-slide-active')); s.add(k + ':' + document.getElementById('n').textContent); most = Math.max(most, w); if (w < last - 30) falls++; last = w; await new Promise(requestAnimationFrame); } return [[...s].sort(), most > 60, falls >= 1]; }); await q.close(); return r; };
  assert.deepEqual(await run(true), [['0:01', '1:02'], true, true]); assert.deepEqual(await run(false), [['0:01', '1:01'], false, false]);
  // Dots of the site's own making, the marked one filling while its slide stands (Sharge): the mark and the line move with
  // the slides in the copy, and a dot pressed brings its slide.
  {
    const dot = (i, m = '') => `<button class="d${i === 1 ? ' on' : ''}" aria-current="${i === 1}"${m && ` data-pv-swd='${m[0]}'`} aria-label="Slide ${i + 1}"><span><i${m && ` data-pv-swg='${m[1]}'`}></i></span></button>`;
    const own = (m, tail) => `<!doctype html><style>@keyframes go{from{width:0%}to{width:100%}}.swiper{width:600px;overflow:hidden}.swiper-slide{height:60px}.d{width:40px;height:12px;padding:0;border:0}.d span{display:block;width:40px}.d i{display:block;width:0;height:10px;background:#000}.d.on i.go{animation:go 2s linear forwards}</style><section><div class="swiper swiper-initialized" data-pv-swiper='${JSON.stringify({ id: 0, effect: 'slide', speed: 100, loop: false, autoplay: 900, spv: 1, gap: 0 })}'><div class="swiper-wrapper">${['a', 'b', 'c'].map((x, i) => `<div class="swiper-slide${i === 1 ? ' swiper-slide-active' : ''}">${x}</div>`).join('')}</div></div><div id="dots">${[0, 1, 2].map((i) => dot(i, m)).join('')}</div></section>${tail}`;
    const code = `<script>{const el=document.querySelector('.swiper'),D=[...document.querySelectorAll('.d')],w=el.swiper={params:{speed:200,autoplay:{delay:2000}},slides:[...el.querySelectorAll('.swiper-slide')],realIndex:1,slideTo(k){w.realIndex=k;D.forEach((d,i)=>{d.classList.toggle('on',i===k);d.setAttribute('aria-current',String(i===k))})}};document.querySelectorAll('.d i').forEach(e=>e.classList.add('go'))}</script>`;
    const p2 = await b.newPage(); await p2.setContent(own('', code)); assert.deepEqual(await recordSwiperCounts(p2), { numbers: 0, lines: 0, dots: 3 });
    const m = await p2.evaluate(() => [document.querySelector('.d').getAttribute('data-pv-swd'), document.querySelector('.d i').getAttribute('data-pv-swg')]); assert.deepEqual(JSON.parse(m[0]), { 'aria-current': ['true', 'false'], c: [['on'], []] }); assert.equal(JSON.parse(m[1]).d, 2000);
    process.env.PRESERVE_OFF = 'swiperOwnDots'; { const p3 = await b.newPage(); await p3.setContent(own('', code)); assert.equal((await recordSwiperCounts(p3)).dots, 0); } delete process.env.PRESERVE_OFF;
    const q = await b.newPage(); await q.setContent(own([m[0], m[1].replace('2000', '900')], SLIDER_SCRIPT));
    const look = () => q.evaluate(() => { const s = [...document.querySelectorAll('.swiper-slide')].findIndex((e) => e.classList.contains('swiper-slide-active')), D = [...document.querySelectorAll('.d')]; return [s, D.map((d) => (d.getAttribute('aria-current') === 'true' && d.classList.contains('on') ? 1 : 0)).join(''), D.map((d) => (d.querySelector('i').offsetWidth > 1 ? 1 : 0)).join('')]; });
    const seen = new Set(); for (let t = Date.now(); Date.now() - t < 3400;) { const [s, on, fill] = await look(); seen.add(`${s}:${on}`); assert.ok(fill === '000' || fill === on || fill.replace(/1/, '0') === '000', `one line at a time: ${fill}`); if (fill === on) seen.add('fills'); await q.waitForTimeout(40); }
    for (const x of ['0:100', '1:010', '2:001', 'fills']) assert.ok(seen.has(x), `${x} in ${[...seen]}`); for (const x of seen) assert.ok(/^(0:100|1:010|2:001|fills)$/.test(x), x);
    await q.locator('.d').nth(2).click(); assert.equal((await look())[1], '001');
    // A dot saved part way through filling carries the site's animation in its style: it does not stay full (Sharge, 2026-12-29).
    for (const off of [false, true]) {
      const q2 = await b.newPage(); await q2.setContent(own([m[0], m[1].replace('2000', '900')], (off ? '<script>window.__pvNoSwgClear=1</script>' : '') + SLIDER_SCRIPT).replace(/<i (?=data-pv-swg)/, '<i style="animation: go 0.3s linear forwards" ')); await q2.waitForTimeout(1200);
      let two = 0; for (let k = 0; k < 40; k++) { two += await q2.evaluate(() => [...document.querySelectorAll('.d i')].filter((e) => e.offsetWidth > 1).length > 1 ? 1 : 0); await q2.waitForTimeout(40); }
      assert.equal(two > 4, off, `two full dots at ${two} of 40 looks`); await q2.close();
    }
    // Our stylesheet's shared names on the dots, as Sharge had them: the current dot stays the long one (2026-12-30).
    const NAMES = ['z82', 'z85', 'z85'], css = '<style>.d.z85{width:32px}.d.z82{width:80px}.d.u0[aria-current="false"]{width:32px}.d.u1[aria-current="true"],.d.u2[aria-current="true"]{width:80px}</style>';
    for (const off of [false, true]) {
      let k = 0; const q3 = await b.newPage(); await q3.setContent(css + own([m[0], m[1].replace('2000', '900')], (off ? '<script>window.__pvNoDotWay=1</script>' : '') + SLIDER_SCRIPT).replace(/<button class="d/g, (x) => `${x} ${NAMES[k]} u${k++}`));
      let wrong = 0; for (let t = 0; t < 40; t++) { wrong += await q3.evaluate(() => [...document.querySelectorAll('.d')].some((d) => d.offsetWidth !== (d.getAttribute('aria-current') === 'true' ? 80 : 32)) ? 1 : 0); await q3.waitForTimeout(60); }
      assert.equal(wrong > 0, off, `the current dot is the long one: wrong at ${wrong} of 40 looks`); await q3.close();
    }
  }
  console.log('swiper count: ok');
} finally { await b.close(); }
process.exit(0);
