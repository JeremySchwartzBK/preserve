// The dots under a row the browser scrolls (row-dots.mjs): the recorder waits for dots that slide into place, presses
// each, notes where the row goes and how the dots look, passes over a line of icons, and leaves the page as it was; in
// the copy (no page script, our player) a press scrolls the row, a scroll lights the right dot, at another width too.
// Usage: node test-row-dots.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { recordRowDots, ROW_DOTS_SCRIPT } = await import('./row-dots.mjs');
// The check: a control out of sight in the copy is not dead when another of its kind in the part answers there.
const { compareControls } = await import('./controls.mjs');
const ctl = (r, more = {}) => ({ kind: 'play', label: 'Play', at: { blockId: 's' }, idle: 0, reacted: r, gap: 0, style: {}, ...more });
const lost = (copy) => compareControls({ controls: { 'g|s|play|0': ctl(1), 'g|s|play|1': ctl(1) } }, { controls: copy }, 'desktop')['control-does-nothing'].length;
assert.equal(lost({ 'g|s|play|0': ctl(0, { away: true }), 'g|s|play|1': ctl(1) }), 0);
assert.equal(lost({ 'g|s|play|0': ctl(0), 'g|s|play|1': ctl(1) }), 1, 'one in sight that does nothing still counts');
assert.equal(lost({ 'g|s|play|0': ctl(0, { away: true }), 'g|s|play|1': ctl(0, { away: true }) }), 2, 'and so do they all when none answers');

const css = '<style>body{margin:0;height:3200px}section{margin-top:900px}.row{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;height:260px}.row a{flex:0 0 80%;scroll-snap-align:start;background:#cde;height:240px;margin-right:10px}.dots{display:flex;justify-content:center;transform:translateY(-90px);transition:transform .6s}.dots.in{transform:none}.dot{width:24px;height:24px;display:flex;align-items:center;justify-content:center}.dot i{width:6px;height:6px;border-radius:50%;background:rgb(200,200,200)}.dot.on i{width:10px;background:rgb(10,10,10)}.icons{display:flex}.icons a,.dot2{width:24px;height:24px;display:block}</style>';
const dots = [0, 1, 2, 3].map((k) => `<div class="dot${k ? '' : ' on'}"><i></i></div>`).join('');
const js = `<script>(function(){var r=document.querySelector('.row'),d=[].slice.call(document.querySelectorAll('.dot')),b=document.querySelector('.dots');
function lit(){var k=Math.round(r.scrollLeft/(r.scrollWidth-r.clientWidth)*3);d.forEach(function(e,i){e.className='dot'+(i===k?' on':'')})}
r.addEventListener('scroll',lit);d.forEach(function(e,i){e.addEventListener('click',function(){r.scrollTo({left:i/3*(r.scrollWidth-r.clientWidth),behavior:'smooth'})})});
new IntersectionObserver(function(l){if(l[0].isIntersecting)setTimeout(function(){b.classList.add('in')},200)}).observe(b)})()</script>`;
const html = (tail) => `<!doctype html><html><head><meta name="viewport" content="width=device-width">${css}</head><body><section><div class="icons"><a href="/a"></a><a href="/b"></a><a href="/c"></a></div><button type="button" class="add"><span class="icons"><b class="dot2"></b><b class="dot2"></b><b class="dot2"></b></span></button><div class="row">${'<a href="/post"></a>'.repeat(5)}</div><div class="dots">${dots}</div></section>${tail}</body></html>`;
const phone = { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true };
const state = (p) => p.evaluate(() => { const r = document.querySelector('.row'); return [+(r.scrollLeft / (r.scrollWidth - r.clientWidth)).toFixed(2), [...document.querySelectorAll('.dot i')].map((e) => (e.getBoundingClientRect().width > 8 ? 1 : 0)).join('')]; });
const b = await launch();
try {
  for (const touch of [false, true]) {
    const cx = await b.newContext(touch ? phone : { viewport: { width: 1200, height: 900 } }), p = await cx.newPage();
    await p.setContent(html(js)); await sleep(200);
    // Taken for arrows by the arrows' recorder, by their words: the dots' own record is the one that stands.
    await p.evaluate(() => document.querySelectorAll('.dot').forEach((e, k) => e.setAttribute('data-pv-scr-by', '0:n:' + (k ? 2 : -2))));
    const out = await recordRowDots(p, { touch });
    assert.equal(await p.evaluate(() => document.querySelectorAll('[data-pv-scr-by]').length), 0, 'one player for a dot');
    assert.equal(out.kept, 1, 'the dots are kept: ' + JSON.stringify(out));
    const rec = await p.evaluate(() => JSON.parse(document.querySelector('.row').getAttribute('data-pv-rd')));
    assert.ok(rec.p === 1 && rec.x.length === 4 && rec.x[0] === 0 && rec.x[3] > 0.98, JSON.stringify(rec.x));
    assert.deepEqual(await state(p), [0, '1000'], 'the row is put back');
    assert.equal(await p.evaluate(() => document.querySelectorAll('.icons [data-pv-rdk],[data-preserve-rd],[data-preserve-rdp],#pv-rd-pass').length), 0);
    const copy = (await p.content()).replace(js, '').replace('</body>', ROW_DOTS_SCRIPT + '</body>'); await cx.close();
    const c2 = await b.newContext(touch ? { ...phone, viewport: { width: 430, height: 800 } } : { viewport: { width: 1000, height: 900 } }), c = await c2.newPage();
    await c.setContent(copy); await sleep(200);
    assert.deepEqual(await state(c), [0, '1000'], 'the copy opens on the first');
    // Saved with another dot lit (Tenn Travel's opened on its second): the copy lights the one the row stands at.
    const c3 = await c2.newPage(); await c3.setContent(copy.replace('class="dot on"', 'class="dot"').replace(/class="dot"(?=[^>]*data-pv-rdk="0:1")/, 'class="dot on"')); await sleep(200);
    assert.deepEqual(await state(c3), [0, '1000'], 'lit by where the row stands'); await c3.close();
    const press = async (k) => { const l = c.locator('.dot').nth(k); if (touch) await l.tap(); else await l.click(); await sleep(1100); return state(c); };
    const two = await press(2); assert.ok(Math.abs(two[0] - rec.x[2]) < 0.12 && two[1] === '0010', 'a press on the third dot: ' + two);
    assert.equal((await press(0)).join(), '0,1000', 'and back to the first');
    await c.evaluate(() => { const r = document.querySelector('.row'); r.scrollLeft = r.scrollWidth; }); await sleep(400);
    assert.equal((await state(c))[1], '0001', 'a swipe to the end lights the last');
    await c2.close();
  }
  // Cards that each hold a few photos and dots that only show the place (Spence's product cards): the second card takes
  // the first one's record, a card with fewer photos gets its own, and nothing that isn't a dot's work is pressed on.
  const card = (n) => `<div class="card"><div class="track">${'<i></i>'.repeat(n)}</div><div class="pips">${Array.from({ length: n }, (_, k) => `<span${k ? '' : ' class="on"'}></span>`).join('')}</div></div>`;
  const cards = `<!doctype html><style>.card{width:260px;margin:20px}.track{display:flex;overflow-x:auto;height:200px}.track i{flex:0 0 100%}.pips{display:flex}.pips span{width:8px;height:8px;background:#ccc}.pips .on{background:#111}</style><body>${card(3)}${card(3)}${card(2)}`;
  const q = await b.newPage(); await q.setContent(cards + `<script>document.querySelectorAll('.card').forEach(function(c){var t=c.firstChild,d=c.lastChild.children;t.addEventListener('scroll',function(){var k=Math.round(t.scrollLeft/t.clientWidth);[].forEach.call(d,function(e,i){e.className=i===k?'on':''})})})</script>`);
  const o = await recordRowDots(q); assert.deepEqual([o.rows, o.kept], [3, 3], JSON.stringify(o));
  assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('.track')].map((t) => { const r = JSON.parse(t.getAttribute('data-pv-rd')); return [r.id, r.x.length, r.p || 0]; })), [[0, 3, 0], [1, 3, 0], [2, 2, 0]]);
  await q.setContent((await q.content()).replace(/<script>[\s\S]*?<\/script>/, '') + ROW_DOTS_SCRIPT);
  await q.evaluate(() => { document.querySelectorAll('.track')[1].scrollLeft = 520; }); await sleep(300);
  assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('.pips')].map((p) => [...p.children].map((e) => (getComputedStyle(e).backgroundColor === 'rgb(17, 17, 17)' ? 1 : 0)).join(''))), ['100', '001', '10'], 'only the second card\'s dots move');
  // Two dots on a photo, each naming an item of the row beside it, showing a label under the pointer (Puntaloca).
  const spots = `<!doctype html><style>@keyframes pulse{to{outline:4px solid red}}body{margin:0;height:2500px}.photo{position:relative;width:500px;height:400px;background:#cde}.spot{position:absolute;left:100px;top:100px;width:40px;height:40px;background:rgba(90,9,20,.6)}#b{left:300px;top:250px}.spot.now{background:rgb(90,9,20);animation:pulse 1s infinite}.spot:hover{background:rgb(255,255,255)}.row{display:flex;overflow-x:auto;width:400px;height:200px}.row li{flex:0 0 100%;list-style:none}</style><div class="photo"><button class="spot now" id="a" aria-describedby="i1"></button><div><button class="spot" id="b" aria-describedby="i2"></button></div></div><ul class="row" style="padding:0"><li id="i1">One</li><li id="i2">Two</li></ul>`;
  const wire = `<script>var r=document.querySelector('.row'),d=[a,b];d.forEach(function(e,k){e.onclick=function(){r.scrollTo({left:k*400,behavior:'smooth'});d.forEach(function(x){x.classList.toggle('now',x===e)})}})</script>`;
  const h = await b.newPage({ viewport: { width: 1200, height: 900 } }); await h.setContent(spots + wire); const ho = await recordRowDots(h);
  assert.equal(ho.kept, 1, JSON.stringify(ho)); await h.setContent((await h.content()).replace(/<script>[\s\S]*?<\/script>/, '') + ROW_DOTS_SCRIPT);
  const look = () => h.evaluate(() => [Math.round(document.querySelector('.row').scrollLeft), ...['a', 'b'].map((i) => { const c = getComputedStyle(document.getElementById(i)); return c.backgroundColor + c.animationName; })].join());
  const A = 'rgb(90, 9, 20)pulse', I = 'rgba(90, 9, 20, 0.6)none'; assert.equal(await look(), [0, A, I].join());
  await h.click('#b'); await sleep(900); assert.ok((await look()).endsWith('rgb(255, 255, 255)pulse'), 'the pointer still shows: ' + await look()); await h.mouse.move(900, 800); await sleep(100); assert.equal(await look(), [400, I, A].join());
  await h.click('#a'); await h.mouse.move(900, 800); await sleep(900); assert.equal(await look(), [0, A, I].join(), 'and back');
  process.env.PRESERVE_OFF = 'namedDots'; await h.setContent(spots + wire); assert.equal((await recordRowDots(h)).rows, 0);
  process.env.PRESERVE_OFF = 'rowDots';
  const p = await b.newPage(); await p.setContent(html(js)); assert.equal((await recordRowDots(p)).rows, 0, 'switched off, nothing is looked for');
  console.log('row dots ok');
} finally { await b.close(); }
