// Before-and-after pictures (compare-drag.mjs): the recorder drags the line once and notes how the parts look on the
// way, leaves two plain stacked pictures alone and the page as it was; in the copy (no page script, our player) the
// line follows a mouse, a finger and the arrow keys, at another window width too.
// Usage: node test-compare-drag.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { recordCompareDrag, compareTable, COMPARE_DRAG_SCRIPT } = await import('./compare-drag.mjs');
// The table alone: a length is kept as a share of the box plus what is left over, a fixed number as it is.
assert.deepEqual(compareTable('left', ['80px', '180px', '280px', '380px', '480px'], [0.1, 0.3, 0.5, 0.7, 0.9], 500), [['', 'px'], [{ s: [0.1, 0.3, 0.5, 0.7, 0.9], c: 30 }]]);
assert.equal(compareTable('left', ['5px', '5px', '5px', '5px', '5px'], [0.1, 0.3, 0.5, 0.7, 0.9], 500), null);

// The check drags them on both sides: a section whose line works on the live page and not in the copy is a lost drag.
const { compareBehavior } = await import('./behavior.mjs');
const side = (n) => ({ at: { s1: { blockId: 's1' } }, compare: { s1: n } });
assert.equal(compareBehavior(side(1), side(0), 'desktop')['drag-lost'].length, 1);
assert.equal(compareBehavior(side(1), side(1), 'desktop')['drag-lost'].length + compareBehavior(side(0), side(0), 'desktop')['drag-lost'].length, 0);
assert.equal(compareBehavior(side(1), { at: {}, compare: {} }, 'desktop')['drag-lost'].length, 0, 'a section the copy lacks is told elsewhere');

const pic = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="${c}"/></svg>`);
const box = (id, upper) => `<div class="cmp" id="${id}" data-pv-unit="${id}"><img class="a" src="${pic('teal')}"><div class="upper" style="${upper}"><img class="b" src="${pic('tomato')}"></div>${id === 'plain' ? '' : '<div class="line"><button class="knob" aria-label="Compare">||</button></div>'}</div>`;
const css = '<style>body{margin:0;height:3400px}.cmp{position:relative;width:60vw;height:300px;margin:700px 10vw 0}.cmp img{position:absolute;left:0;top:0;width:60vw;height:300px;display:block}.upper{position:absolute;left:0;top:0;width:100%;height:100%}#held .upper{overflow:hidden}.line{position:absolute;top:0;left:50%;width:4px;margin-left:-2px;height:100%;background:#fff}.knob{position:absolute;left:-18px;top:130px;width:40px;height:40px}</style>';
const js = `<script>document.querySelectorAll('.cmp').forEach(function(b){var u=b.querySelector('.upper'),l=b.querySelector('.line'),on=false;if(!l)return;
function go(x){var r=b.getBoundingClientRect(),f=Math.max(0,Math.min(1,(x-r.left)/r.width));l.style.left=f*100+'%';if(b.id==='cut')u.style.clipPath='inset(0px '+(1-f)*100+'% 0px 0px)';else u.style.width=f*r.width+'px'}
function near(e){return e.target.closest('.line')}
b.addEventListener('mousedown',function(e){if(near(e)){e.preventDefault();on=true}});addEventListener('mousemove',function(e){if(on)go(e.clientX)});addEventListener('mouseup',function(){on=false});
b.addEventListener('touchstart',function(e){if(near(e))on=true},{passive:true});b.addEventListener('touchmove',function(e){if(on){e.preventDefault();go(e.touches[0].clientX)}},{passive:false});b.addEventListener('touchend',function(){on=false})})</script>`;
const html = (tail) => `<!doctype html><html><head><meta name="viewport" content="width=device-width">${css}</head><body>${box('cut', 'clip-path:inset(0px 50% 0px 0px)')}${box('held', 'width:50%')}${box('plain', '')}${tail}</body></html>`;
const phone = { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true };
const looks = (p) => p.evaluate(() => ['cut', 'held'].map((id) => { const b = document.getElementById(id), r = b.getBoundingClientRect(), u = b.querySelector('.upper'), l = b.querySelector('.line').getBoundingClientRect(); return [Math.round((l.left + 2 - r.left) / r.width * 100), id === 'cut' ? Math.round(100 - parseFloat(getComputedStyle(u).clipPath.split(' ')[1])) : Math.round(u.getBoundingClientRect().width / r.width * 100)]; }));
const b = await launch();
try {
  for (const touch of [false, true]) {
    const cx = await b.newContext(touch ? phone : { viewport: { width: 1440, height: 900 } }), p = await cx.newPage();
    await p.setContent(html(js)); await sleep(200);
    const before = await p.evaluate(() => document.body.innerHTML);
    const out = await recordCompareDrag(p, { touch });
    assert.equal(out.kept, 2, 'both sliders are kept: ' + JSON.stringify(out));
    assert.deepEqual(out.units, { cut: 1, held: 1 });
    assert.equal(await p.evaluate(() => { const d = document.body.cloneNode(true); for (const e of d.querySelectorAll('*')) { e.removeAttribute('data-pv-cmp'); e.removeAttribute('data-pv-cmpi'); } return d.innerHTML; }), before, 'the page is left as it was');
    assert.equal(await p.evaluate(() => document.getElementById('plain').hasAttribute('data-pv-cmp')), false, 'pictures that are not cut are left alone');
    const copy = (await p.content()).replace(js, '').replace('</body>', COMPARE_DRAG_SCRIPT + '</body>'); await cx.close();
    const c2 = await b.newContext(touch ? { ...phone, viewport: { width: 430, height: 800 } } : { viewport: { width: 1100, height: 900 } }), c = await c2.newPage();
    await c.setContent(copy); await sleep(200);
    assert.deepEqual(await looks(c), [[50, 50], [50, 50]], 'the copy opens in the middle');
    const cdp = touch ? await c2.newCDPSession(c) : null;
    for (const id of ['cut', 'held']) {
      const r = await c.evaluate((id) => { const e = document.getElementById(id); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top + 150, w: r.width }; }, id);
      const drag = async (from, to) => {
        const X = (f) => r.x + r.w * f, send = (type, f) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X(f), y: r.y }] });
        if (touch) { await send('touchStart', from); for (let k = 1; k <= 8; k++) await send('touchMove', from + (to - from) * k / 8); await send('touchEnd'); }
        else { await c.mouse.move(X(from), r.y); await c.mouse.down(); await c.mouse.move(X(to), r.y, { steps: 8 }); await c.mouse.up(); await c.mouse.move(X(0.95), r.y); }
        await sleep(60);
      };
      const i = id === 'cut' ? 0 : 1;
      await drag(0.9, 0.7); assert.deepEqual((await looks(c))[i], [50, 50], `${id}: a drag that starts away from the line does nothing, as on the page`);
      await drag(0.5, 0.75); let l = (await looks(c))[i]; assert.ok(l.every((v) => Math.abs(v - 75) <= 1), `${id}: dragged to three quarters: ${l}`);
      await drag(0.75, 0.3); l = (await looks(c))[i]; assert.ok(l.every((v) => Math.abs(v - 30) <= 1), `${id}: and taken hold of again: ${l}`);
      if (!touch) { await c.focus(`#${id} .knob`); await c.keyboard.press('ArrowRight'); l = (await looks(c))[i]; assert.ok(l.every((v) => Math.abs(v - 35) <= 1), `${id}: an arrow key moves it a step: ${l}`); }
    }
    assert.deepEqual((await recordCompareDrag(c, { touch })).units, { cut: 1, held: 1 }, 'the check finds the copy\'s lines working');
    await c.setContent(copy.replace(COMPARE_DRAG_SCRIPT, '')); await sleep(200);
    assert.deepEqual((await recordCompareDrag(c, { touch })).units, { cut: 0, held: 0 }, 'and dead without the player');
    await c2.close();
  }
  // A picture that slides in as the page is reached (the capture's entrance record): the line goes with the cut.
  {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.setContent(html(js)); await recordCompareDrag(p);
    const opening = `<script>(function(){var u=document.querySelector('#cut .upper');u.setAttribute('data-pv-reveal','{}');u.animate([{clipPath:'inset(0px 0% 0px 0px)'},{clipPath:'inset(0px 50% 0px 0px)'}],{duration:1500,delay:400,fill:'backwards'})})()</script>`;
    const c = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await c.setContent((await p.content()).replace(js, '').replace('</body>', opening + COMPARE_DRAG_SCRIPT + '</body>'));
    const seen = await c.evaluate(async () => { document.getElementById('cut').scrollIntoView({ block: 'center' }); const l = [], b = document.getElementById('cut'), r = b.getBoundingClientRect(); for (let i = 0; i < 24; i++) { await new Promise((o) => requestAnimationFrame(() => requestAnimationFrame(o))); l.push([(b.querySelector('.line').getBoundingClientRect().left + 2 - r.left) / r.width * 100, 100 - parseFloat(getComputedStyle(b.querySelector('.upper')).clipPath.split(' ')[1])]); await new Promise((o) => setTimeout(o, 80)); } return l; });
    assert.ok(seen.some((v) => v[1] > 60) && seen.every((v) => Math.abs(v[0] - v[1]) < 6), 'the line stands at the cut all the way: ' + JSON.stringify(seen.map((v) => v.map(Math.round))));
    await sleep(600); assert.deepEqual((await looks(c))[0], [50, 50]); assert.equal(await c.evaluate(() => document.querySelector('#cut .line').style.left), '', 'and is let go of once it has opened');
  }
  process.env.PRESERVE_OFF = 'compareDrag';
  const p = await b.newPage(); await p.setContent(html(js)); assert.equal((await recordCompareDrag(p)).boxes, 0, 'switched off, nothing is looked for');
  console.log('compare drag ok');
} finally { await b.close(); }
