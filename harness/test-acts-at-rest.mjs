// The fill a theme slides in under the pointer is not saved with the page when our presses leave it behind
// (SoccerMaxx's black tabs, 2026-12-26). Made-up page: one tab's fill comes
// back in four seconds after the pointer has gone, as on a busy machine, when the recorder has moved on.
// Usage: node test-acts-at-rest.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep, PROFILES } = await import('./lib.mjs');
const { LISTEN_INIT, recordInteractions, noteCurrent } = await import('./interact.mjs');
const PAGE = `<!doctype html><style>body{margin:0;height:900px}[role=tab]{position:relative;overflow:hidden;width:140px;height:44px;border:0;background:#eee}
[role=tab] i{position:absolute;inset:0;background:#111;transform:translateY(-110%)}[role=tab] b{position:relative}section{height:300px}</style>
<div role="tablist" style="margin:200px 100px 20px"><button role="tab" disabled><i></i><b>One</b></button><button role="tab"><i></i><b>Two</b></button><button role="tab"><i></i><b>Three</b></button></div>
<section style="background:#cde">One</section><section style="background:#edc" hidden>Two</section><section style="background:#dec" hidden>Three</section>
<script>var T=[].slice.call(document.querySelectorAll('[role=tab]')),S=[].slice.call(document.querySelectorAll('section'));
T.forEach(function(t,i){var f=t.querySelector('i');t.addEventListener('mouseenter',function(){f.style.transform='translateY(0%)'});t.addEventListener('mouseleave',function(){f.style.transform='translateY(-110%)';if(i===1){clearTimeout(t.w);t.w=setTimeout(function(){f.style.transform='translateY(0%)'},4000)}});
t.addEventListener('click',function(){T.forEach(function(x,k){x.disabled=k===i;S[k].hidden=k!==i})})});</script>`;
const b = await launch();
try {
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(PAGE); await sleep(300);
    const r = await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const fills = await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].filter((t) => !t.disabled).map((t) => t.querySelector('i').style.transform)); await ctx.close();
    return { kept: r.states.length, atRest: r.atRest, skipped: r.skipped, fills };
  };
  const on = await run(), off = await run('controlsAtRest');
  assert.ok(on.atRest >= 1, 'leftovers are found: ' + JSON.stringify(on));
  assert.ok(on.fills.every((t) => !/\(0%\)/.test(t)), 'no tab is left with its fill in: ' + JSON.stringify(on));
  assert.ok(off.fills.some((t) => /\(0%\)/.test(t)), 'the rule off: one is, as before: ' + JSON.stringify(off));
  // Hikeep's red sale labels: a quick view brings its product page's own <style> along and leaves it when it shuts.
  const SHOP = `<!doctype html><style>body{margin:0;height:900px}.badge{background:rgb(255,219,0)}#w{position:fixed;inset:80px 200px;background:#fff;border:1px solid}</style>
<p><span class="badge" id="b">Sale</span></p><button id="q" style="margin:40px;width:140px;height:44px" aria-expanded="false" aria-controls="w">Quick view</button><div id="w" role="dialog" hidden><button id="x" aria-label="Close">x</button><div id="in"></div></div>
<script>var q=document.getElementById('q'),w=document.getElementById('w'),x=document.getElementById('x');q.addEventListener('click',function(){document.getElementById('in').innerHTML='<style>.badge, .none::after{background:rgb(255,42,0)}@media(min-width:1px){.badge{padding:3px}}</style><h2>Bike</h2><span class="badge" id="c">New</span>';w.hidden=false;q.setAttribute('aria-expanded','true')});
var shut=function(){w.hidden=true;q.setAttribute('aria-expanded','false')};x.addEventListener('click',shut);document.addEventListener('keydown',function(e){if(e.key==='Escape')shut()});
//# sourceURL=https://theme.example/quick.js
</script>`;
  const shop = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(SHOP); await sleep(300);
    const r = await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const seen = await page.evaluate(() => { const g = (i) => { const e = document.getElementById(i), s = e && getComputedStyle(e); return s && s.backgroundColor + ' ' + s.paddingLeft; }; return { page: g('b'), inside: g('c') }; }); await ctx.close();
    return { late: r.lateStyles, ...seen };
  };
  const held = await shop(), loose = await shop('lateStylesHeld');
  assert.deepEqual(held, { late: 1, page: 'rgb(255, 219, 0) 0px', inside: 'rgb(255, 42, 0) 3px' }, 'the window keeps its look, the page keeps its own: ' + JSON.stringify(held));
  assert.equal(loose.page, 'rgb(255, 42, 0) 3px', 'the rule off: the page is recoloured, as before: ' + JSON.stringify(loose));
  // Boxes our presses tick are as the site had them when the page is saved (Burnside's "Compare" boxes, 2027-01-01).
  const TICKS = `<!doctype html><style>body{margin:0;height:900px}input{width:30px;height:30px;margin:30px 60px;display:inline-block}button{width:120px;height:40px}</style><p><input type="checkbox" id="a"><button id="m">Compare</button><input type="checkbox" id="b" checked></p><p><input type="radio" name="g" id="c" checked><input type="radio" name="g" id="d"></p><p id="o">0</p>
<script>var a=document.getElementById('a'),b=document.getElementById('b'),d=document.getElementById('d');document.getElementById('m').addEventListener('click',function(){a.checked=true;b.checked=false;d.checked=true;document.getElementById('o').textContent='1'});
//# sourceURL=https://theme.example/compare.js
</script>`;
  const ticks = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(TICKS); await sleep(300);
    const r = await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const on = await page.evaluate(() => ['a', 'b', 'c', 'd'].filter((i) => document.getElementById(i).checked).join('')); await ctx.close(); return { on, n: r.ticksBack || 0 };
  };
  const kept = await ticks(), loose2 = await ticks('ticksBack');
  assert.equal(kept.on, 'bc', 'the boxes stand as the site had them: ' + JSON.stringify(kept)); assert.ok(kept.n >= 1);
  assert.equal(loose2.on, 'ad', 'the rule off: as the press left them, as before: ' + JSON.stringify(loose2));
  // Of several panels the one open at rest is open when the page is saved (Sharge's, 2026-12-27): here the pointer's
  // leaving shuts them all, late.
  const PANELS = `<!doctype html><style>body{margin:0;height:900px}#r div{height:60px;margin:10px 100px;background:#eee}#r div[aria-current=true]{height:140px;background:#9cf}</style><div id="r"><div aria-current="true">A</div><div>B</div><div>C</div></div>
<script>var P=[].slice.call(document.querySelectorAll('#r div'));function on(k){P.forEach(function(p,i){if(i===k)p.setAttribute('aria-current','true');else p.removeAttribute('aria-current')})}
P.forEach(function(p,i){p.addEventListener('mouseenter',function(){on(i)});p.addEventListener('mouseleave',function(){on(-1)})});
//# sourceURL=https://theme.example/panels.js
</script>`;
  const panels = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(PANELS); await sleep(300);
    await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const open = await page.evaluate(() => [...document.querySelectorAll('#r div')].map((e) => e.getAttribute('aria-current'))); await ctx.close(); return open;
  };
  assert.deepEqual(await panels(), ['true', null, null], 'the first panel is open again');
  // (Switched off with it: the rule that reads such a row as a set, which leaves the open panel alone.)
  assert.deepEqual(await panels('currentAtRest,pointedRows'), [null, null, null], 'the rule off: none is, as before');
  // …and it is the one open as the page opened, not the one a step before the presses left open (2026-12-28).
  const passed = async (note) => {
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(PANELS.replace("p.addEventListener('mouseleave',function(){on(-1)})", '')); await sleep(300);
    if (note) assert.equal(await page.evaluate(noteCurrent), 1, 'the open panel is noted');
    await page.mouse.move(300, 200, { steps: 3 }); await page.mouse.move(700, 600); await sleep(200);
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#r div')].findIndex((e) => e.hasAttribute('aria-current'))) > 0, true, 'the pointer left another open');
    await recordInteractions(page, 'desktop');
    const at = await page.evaluate(() => [...document.querySelectorAll('#r div')].findIndex((e) => e.hasAttribute('aria-current'))); await ctx.close(); return at;
  };
  assert.equal(await passed(true), 0, 'the first is open'); assert.ok(await passed(false) > 0, 'not noted: another is, as before');
  // …also for a site that remembers which one it opened last: pointing at the second must shut the first, not the one
  // that earlier step opened (Sharge, 2026-12-29).
  const REMEMBERS = PANELS.replace(/function on\(k\)\{.*?\}\)\}/, "var cur=P[0];function on(k){if(P[k]===cur)return;cur.removeAttribute('aria-current');cur=P[k];cur.setAttribute('aria-current','true')}").replace("p.addEventListener('mouseleave',function(){on(-1)})", '');
  const remembers = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(REMEMBERS); await sleep(300); await page.evaluate(noteCurrent);
    await page.mouse.move(300, 200, { steps: 3 }); await page.mouse.move(300, 300, { steps: 3 }); await page.mouse.move(700, 600); await sleep(200);
    await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    await page.mouse.move(300, 185, { steps: 1 }); await sleep(100);
    const open = await page.evaluate(() => document.querySelectorAll('#r [aria-current]').length); await ctx.close(); return open;
  };
  assert.equal(await remembers(), 1, 'one panel open'); assert.equal(await remembers('currentPointed,pointedRows'), 2, 'the rule off: two, as before');
  // A quantity goes back to one, and the price the store writes from it with it (United Boxing, 2026-12-27).
  const BAG = `<!doctype html><style>body{margin:0;height:900px}button{width:44px;height:44px;margin:40px 0}</style><button type="button" id="m">-</button><input id="q" type="number" name="quantity" value="1"><button type="button" id="p">+</button><p>Add to cart <b id="price">$175.00</b></p>
<script>var q=document.getElementById('q'),w=function(){document.getElementById('price').textContent='$'+(175*q.value).toFixed(2)};q.addEventListener('change',w);
document.getElementById('m').addEventListener('click',function(){q.value=Math.max(1,q.value-1);q.dispatchEvent(new Event('change'))});document.getElementById('p').addEventListener('click',function(){q.value=+q.value+1;q.dispatchEvent(new Event('change'))});
//# sourceURL=https://theme.example/bag.js
</script>`;
  const bag = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(BAG); await sleep(300);
    await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const at = await page.evaluate(() => document.getElementById('q').value + ' ' + document.getElementById('price').textContent); await ctx.close(); return at;
  };
  assert.equal(await bag(), '1 $175.00', 'one bag at its price');
  assert.notEqual(await bag('numbersBack'), '1 $175.00', 'the rule off: more than one, as before');
  // A form's late answer to our press is not the page's (Almada Label's "Invalid e-mail format", 2026-12-30).
  const LETTER = `<!doctype html><style>body{margin:0;height:900px}#e:empty{display:none}button{width:120px;height:44px}</style><div id="f"><input name="email"><button type="button" id="go" aria-expanded="false">Sign up</button><p id="e" role="alert"></p><p id="n" role="alert">Weekly.</p></div>
<script>document.getElementById('go').addEventListener('click',function(){setTimeout(function(){document.getElementById('e').textContent='Invalid e-mail format'},1500)});
//# sourceURL=https://theme.example/letter.js
</script>`;
  const letter = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const ctx = await b.newContext({ ...PROFILES.desktop.context }); await ctx.addInitScript(LISTEN_INIT);
    const page = await ctx.newPage(); await page.setContent(LETTER); await sleep(300);
    await recordInteractions(page, 'desktop'); delete process.env.PRESERVE_OFF;
    const at = await page.evaluate(() => document.getElementById('e').textContent + '|' + document.getElementById('n').textContent); await ctx.close(); return at;
  };
  assert.equal(await letter(), '|Weekly.', 'no answer is left under the form');
  assert.equal(await letter('formAnswers'), 'Invalid e-mail format|Weekly.', 'the rule off: it is, as before');
  console.log('acts at rest: ok');
} finally { await b.close(); }
