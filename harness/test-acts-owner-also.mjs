// A control that the site's own kept code also answers still works in the copy. An owner's script that toggles a
// menu is kept in the copy, and the recorded press for the same button is replayed too: each undid the other and
// datagoat.io's phone menu opened only on every second press (Webflow baseline, 2026-12-21). The player notices
// its change was undone at once, makes it once more and leaves the control to the site's code from then on.
// Usage: node test-acts-owner-also.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { ACT_SCRIPT } from './build.mjs';

const page = (owner) => `<!doctype html><html><head><style>#menu{display:none}#menu.open{display:block}</style></head><body>
<button id="b" data-pv-at="1" aria-expanded="false">Menu</button><nav id="menu" data-pv-at="0">Links</nav>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'c', t: ['1'], u: { again: true }, ch: { 0: { c: [['open'], []] }, 1: { a: { 'aria-expanded': ['false', 'true'] } } } }])}</script>
${ACT_SCRIPT}
${owner ? `<script>document.addEventListener('DOMContentLoaded',function(){var m=document.getElementById('menu'),b=document.getElementById('b');b.addEventListener('click',function(){var o=!m.classList.contains('open');m.classList.toggle('open',o);b.setAttribute('aria-expanded',String(o))})});</script>` : ''}
</body></html>`;

const browser = await launch();
try {
  for (const owner of [true, false]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 700 } });
    await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: page(owner) }));
    const p = await ctx.newPage(); await p.goto('https://copy.test/'); await sleep(300);
    const open = () => p.evaluate(() => getComputedStyle(document.getElementById('menu')).display !== 'none');
    const seen = [];
    for (let k = 0; k < 4; k++) { await p.click('#b'); await sleep(120); seen.push(await open()); }
    assert.deepEqual(seen, [true, false, true, false], (owner ? 'with' : 'without') + " the site's own code on the button, each press opens or closes: " + seen);
    await ctx.close();
  }
  // The same for the pointer (60-site test, 2026-12-29): an owner's script lights a card, photo and words, from every move
  // of the mouse, and the recorded hover of the words took the light off both as the pointer went on to the photo. It is
  // left to the script; without one, or with one that never lights anything, the recorded hover plays.
  const cards = (code, off) => `<!doctype html><html><head><style>body{margin:0;height:900px}.c{position:absolute;left:100px;width:300px}#ph{top:100px;height:300px;background:#36c}#wd{top:200px;height:60px;opacity:0}#wd.lit{opacity:1}</style></head><body>
<div class="c" id="ph" data-pv-at="1"></div><div class="c" id="wd" data-pv-at="2">Words</div>
<script type="application/x-preserve-acts" id="preserve-acts-data">${JSON.stringify([{ k: 'h', t: ['2'], u: { leave: true }, ch: { 2: { c: [['lit'], []] } }, add: [] }])}</script>
${code ? `<script data-pv-owner="0">${code}</script>` : ''}${off ? '<script>window.__pvNoHovTheirs=1</script>' : ''}${ACT_SCRIPT}</body></html>`;
  const lights = "var L='lit',on=false;document.addEventListener('mousemove',function(e){var o=e.clientX>100&&e.clientX<400&&e.clientY>100&&e.clientY<400;if(o===on)return;on=o;['ph','wd'].forEach(function(i){document.getElementById(i).classList.toggle(L,o)})})";
  const pointed = async (html) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } }); await ctx.route('https://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    const p = await ctx.newPage(); await p.goto('https://copy.test/'); const lit = () => p.evaluate(() => +getComputedStyle(document.getElementById('wd')).opacity), o = [];
    for (let k = 0; k < 2; k++) for (const [x, y] of [[250, 230], [250, 350], [800, 600]]) { await p.mouse.move(x, y); await sleep(500); o.push(await lit()); }
    await ctx.close(); return o.join('');
  };
  const [own, was, none, idle] = await Promise.all([cards(lights), cards(lights, true), cards(''), cards("var never='lit'")].map(pointed));
  assert.equal(own, '110110', 'lit on the words and on the photo, dark away from both');
  assert.equal(was, '100100', 'before, the photo put the words out: ' + was);
  assert.deepEqual([none, idle], ['100100', '100100'], 'a hover no script answers is played from the record');
  console.log('acts owner also: ok');
} finally { await browser.close(); }
process.exit(0);
