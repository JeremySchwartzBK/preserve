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
  console.log('acts owner also: ok');
} finally { await browser.close(); }
process.exit(0);
