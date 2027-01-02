// The colours on product cards (card-colours.mjs): three ways themes do it (the photo's address is changed and a ring
// drawn; the pointer alone shows another of the card's photos, after the card has got them ready; the photo is taken out
// and another put in, with another price), dots whose touch areas lie over one another, a line of sizes that changes no photo, and links to other pages. The page
// being saved is not pressed, and in the copy (no page script, our player) each colour shows its photo.
// Usage: node test-card-colours.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { recordCardColours, CARD_COLOURS_SCRIPT, readCardColours, deadColours } = await import('./card-colours.mjs');

const css = `<style>body{margin:0}main{display:flex;flex-wrap:wrap;gap:20px;padding:700px 10px 900px}.card{width:240px;height:380px;position:relative}.ph{position:relative;height:240px}img{width:240px;height:240px;display:block}
.sw{display:flex;gap:8px;margin:8px 0}.swatch{width:24px;height:24px;border-radius:50%;background:#bbb;border:0;padding:0;display:block}.swatch.on{box-shadow:0 0 0 2px #111}
.b img{position:absolute;inset:0;opacity:0}.b img.show{opacity:1}.b img.wait{display:none}.c .swatch{position:relative}.c .swatch::after{content:"";position:absolute;inset:0 -14px 0 -20px}.late{opacity:0}.f .ph{opacity:.001}.f img{position:absolute;inset:0;opacity:0;transition:opacity .9s}.f img.show{opacity:1}.promo{position:fixed;inset:0;z-index:99}</style>`;
const sw = (n, c = 'swatch', tag = 'button') => `<div class="sw">${Array.from({ length: n }, (_, k) => `<${tag} class="${c}${k ? '' : ' on'}" title="c${k}"></${tag}>`).join('')}</div>`;
const a = (id, more = '') => `<div class="card a${more}"><a href="/p/${id}"><div class="ph"><img src="/${id}0.svg" srcset="/${id}0.svg 1x"></div></a>${sw(3)}<p>Name</p></div>`;
const body = a('a') + a('a', ' late')
  + `<div class="card b"><div class="ph"><img class="show" src="/b0.svg"><img class="wait" src="/b1.svg"></div>${sw(2, 'swatch', 'span')}</div>`
  + `<div class="card c"><div class="ph"><div><img src="/c0.svg"></div></div>${sw(2)}<b class="price">$10</b></div>`
  + `<div class="card d"><div class="ph"><img src="/d0.svg"></div>${sw(3, 'option')}</div>`.replace('<style>', '')
  + `<div class="card e"><div class="ph"><img src="/e0.svg"></div><div class="sw"><a href="/e1" class="swatch"></a><a href="/e2" class="swatch"></a></div></div>`
  // (Burnside: the photos' holder waits to fade in, the photos fade slowly into each other, and the first touch comes before the theme listens.)
  + `<div class="card f"><div class="ph"><img class="show" src="/f0.svg"><img src="/f1.svg"><img src="/f2.svg"></div>${sw(3)}</div>`;
const js = `<script>(function(){function on(c,k){[].forEach.call(c.querySelectorAll('.swatch'),function(e,i){e.classList.toggle('on',i===k)})}
window.pressed=0;document.querySelectorAll('.card').forEach(function(c){var S=c.querySelectorAll('.swatch,.option');[].forEach.call(S,function(s,k){
if(c.matches('.a'))s.addEventListener('click',function(e){window.pressed++;if(!e.isTrusted)return;var i=c.querySelector('img');setTimeout(function(){i.srcset='/a'+k+'.svg 1x';i.src='/a'+k+'.svg';on(c,k)},120)});
if(c.matches('.f'))s.addEventListener('click',function(e){if(e.pointerType==='touch'&&k&&!c.woke)return c.woke=1;[].forEach.call(c.querySelectorAll('img'),function(i,q){i.classList.toggle('show',q===k)})});
if(c.matches('.b')){s.addEventListener('mouseenter',function(){var I=c.querySelectorAll('img');[].forEach.call(I,function(i,q){i.classList.toggle('show',q===k)})})}
if(c.matches('.c'))s.addEventListener('click',function(){window.pressed++;var d=document.createElement('div');d.innerHTML='<img src="/c'+k+'.svg">';var p=c.querySelector('.ph');p.removeChild(p.firstChild);p.appendChild(d);c.querySelector('.price').textContent=k?'$12':'$10';on(c,k)})});
if(c.matches('.b'))c.addEventListener('mouseenter',function(){[].forEach.call(c.querySelectorAll('.wait'),function(i){i.classList.remove('wait')})})})})()</script>`;
const srv = http.createServer((q, r) => { if (/\.svg/.test(q.url)) { r.setHeader('content-type', 'image/svg+xml'); return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#9ab"/></svg>'); } r.setHeader('content-type', 'text/html'); r.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width">${css}</head><body><main>${body}</main>${js}</body></html>`); });
await new Promise((ok) => srv.listen(0, ok)); const base = `http://localhost:${srv.address().port}/`;
const phone = { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true }, desk = { viewport: { width: 1200, height: 900 } };
const look = (p) => p.evaluate(() => [...document.querySelectorAll('.card')].map((c) => { const i = [...c.querySelectorAll('img')].filter((e) => getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0.5).pop(); return [(i.currentSrc || i.src).split('/').pop()[1], [...c.querySelectorAll('.swatch')].map((s) => (getComputedStyle(s).boxShadow === 'none' ? 0 : 1)).join(''), c.querySelector('.price')?.textContent || ''].join(' ').trim(); }));
const b = await launch();
try {
  await Promise.all([false, true].map(async (touch) => {
    const cx = await b.newContext(touch ? phone : desk), p = await cx.newPage(); await p.goto(base); const before = await look(p);
    const out = await recordCardColours(p, { touch });
    assert.equal(cx.pages().length, 1, 'the other tabs are shut'); assert.ok(!out.error, out.error);
    assert.equal(await p.evaluate(() => window.pressed), 0, 'the page being saved is not pressed'); assert.deepEqual(await look(p), before);
    // (A tap is a pointer and a press in one, so the phone has the third kind too.)
    assert.equal(out.kept, 5, 'both cards of the first product, and the three others: ' + JSON.stringify(out));
    assert.equal(await p.evaluate(() => document.querySelectorAll('.d [data-pv-cck],.e [data-pv-cck]').length), 0, 'sizes and links are not colours');
    assert.equal(await p.evaluate(() => JSON.parse(document.querySelector('.b').getAttribute('data-pv-cc')).h || 0), touch ? 0 : 1, 'the pointer alone');
    const copy = (await p.content()).replace(js, '').replace('</body>', CARD_COLOURS_SCRIPT + '</body>');
    const c = await cx.newPage(); await c.route(base + 'copy', (r) => r.fulfill({ contentType: 'text/html', body: copy })); await c.goto(base + 'copy');
    assert.deepEqual(await look(c), before, 'the copy opens as the page stood');
    const go = async (card, k) => { const l = c.locator(card).first().locator('.swatch').nth(k); const o = card === '.c' ? { position: { x: k ? 20 : 2, y: 12 }, force: true } : {}; if (touch) await l.tap(o); else await l.click(o); await sleep(250); return (await look(c))[await c.evaluate((s) => [...document.querySelectorAll('.card')].indexOf(document.querySelector(s)), card)]; };
    assert.equal(await go('.a', 2), '2 001'); assert.equal(await go('.a', 1), '1 010'); assert.equal(await go('.a', 0), '0 100', 'there and back');
    assert.equal(await go('.late', 1).then(() => c.evaluate(() => document.querySelector('.late img').src.slice(-6))), 'a1.svg', 'a card that had not faded in yet');
    assert.equal(await go('.c', 1), '1 01 $12', 'photo, ring and price'); assert.equal(await go('.c', 0), '0 10 $10');
    assert.equal((await go('.b', 1))[0], '1');
    assert.deepEqual(await p.evaluate(() => [0, 1, 2].map((k) => (document.querySelector('.f [data-pv-ccsrc-0]').getAttribute('data-pv-ccsrc-' + k) || '').slice(-6))), ['f0.svg', 'f1.svg', 'f2.svg'], 'a holder that waits to fade in, a slow cross-fade, a first touch that came too early');
    if (!touch) { await c.locator('.b .swatch').nth(0).hover(); await sleep(250); assert.equal((await look(c))[2][0], '0', 'the pointer alone shows it in the copy'); }
    // The check presses a colour on both pages: fine with our player, a finding without it, and never one the other way round.
    const read = async (path, html) => { const q = await cx.newPage(); if (html) await q.route(base + path, (r) => r.fulfill({ contentType: 'text/html', body: html })); await q.goto(base + path); const r = await readCardColours(q, { touch }); await q.close(); return r; };
    const [live, good, dead] = await Promise.all([read(''), read('copy2', copy), read('copy3', copy.replace(CARD_COLOURS_SCRIPT, ''))]);
    assert.ok(live.some((x) => x.changed), JSON.stringify(live)); assert.deepEqual(deadColours(live, good), [], JSON.stringify([live, good])); assert.ok(deadColours(live, dead).length, JSON.stringify(dead)); assert.deepEqual(deadColours(dead, live), []);
    await cx.close();
  }));
  process.env.PRESERVE_OFF = 'cardColours'; const q = await b.newPage(); await q.goto(base); assert.equal((await recordCardColours(q)).kept, 0, 'the rule off');
  console.log('ok');
} finally { await b.close(); srv.close(); }
