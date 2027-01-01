// Chrome writes "transition: opacity 0s .5s" (wait, then go) out as "opacity 0.5s" (fade). Every browser we open reads
// such rules and style attributes back with both times (lib.mjs DELAY_KEPT_INIT, 2026-12-30).
// Usage: node test-delay-kept.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
const CSS = `.a{transition:opacity 0ms 500ms,z-index 0ms 0ms}.b{transition:opacity .3s cubic-bezier(.1,0,.2,1),visibility 0s linear .3s!important;color:red}
@media (min-width:1px){.c{transition:visibility 0s .2s}.d{transition:opacity .2s}}.e{transition:transform .4s .1s}.f{transition-duration:0s;transition-delay:1s}.g{transition:none}.h::after{content:"transition: x 1s;";transition:left 0s 1s}`;
const read = async () => {
  const b = await launch();
  try {
    const p = await (await b.newContext()).newPage(); await p.setContent(`<style>${CSS}</style><p id="s">x</p><p id="w" style="transition:opacity 0s .5s">y</p><p id="n" style="transition:opacity .5s">z</p>`);
    return await p.evaluate(() => {
      const s = document.styleSheets[0], again = new CSSStyleSheet(); again.replaceSync([...s.cssRules].map((r) => r.cssText).join('\n'));
      const flat = (S) => [...S.cssRules].flatMap((r) => (r.cssRules && r.cssRules.length ? [...r.cssRules] : [r])).map((r) => [r.selectorText, r.style.transitionProperty, r.style.transitionDuration, r.style.transitionTimingFunction, r.style.transitionDelay, r.style.getPropertyPriority('transition-delay'), r.style.content, r.style.color].join('|'));
      const e = document.getElementById('s'); e.style.transition = 'visibility 0s linear 0.4s';
      const t = window.__pvStyleText, q = document.createElement('i'); if (t && t(e)) q.setAttribute('style', t(e));
      return { was: flat(s), now: flat(again), own: [q.style.transitionDuration, q.style.transitionDelay].join('|'), left: t ? [t(document.getElementById('w')), t(document.getElementById('n'))] : null };
    });
  } finally { await b.close(); }
};
delete process.env.PRESERVE_OFF;
const on = await read();
assert.deepEqual(on.now, on.was, 'the rules read back mean what they meant');
assert.equal(on.own, '0s|0.4s', 'a wait written by a script on a part is kept');
assert.deepEqual(on.left, [null, null], 'a style attribute that is right is left alone');
process.env.PRESERVE_OFF = 'delayKept';
const off = await read();
if (JSON.stringify(off.now) === JSON.stringify(off.was)) console.log('(this Chrome writes the wait out by itself)');
else assert.ok(off.now.some((x) => x.startsWith('.a|') && x.includes('|0.5s') || x.startsWith('.a|') && x.includes('500ms')), 'without it the wait is lost: ' + off.now[0]);
console.log('delay kept: ok'); process.exit(0);
