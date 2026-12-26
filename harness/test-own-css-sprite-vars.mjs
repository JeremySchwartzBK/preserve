// Parts drawn through <use> take their variables from the place they are used. Loox draws every review star from
// one icon sheet: "[data-fill=full]{--pct:100%}" on the star that uses the sheet decides how much of the filled
// shape shows. Our stylesheet filled the variable in where the sheet is written, where it is unset, and every star in
// The Essential's copy was an empty outline (Shopify round 5, 2026-12-26). The sheet's rules keep their var() and
// each star is given its own value. With PRESERVE_OFF=spriteVars the stars come out empty, as before.
// Made-up page: three large stars (full, half, empty) from one sheet.
// Usage: node test-own-css-sprite-vars.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { ownCss } = await import('./own-css.mjs');

const page = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#fff}.row{display:flex;gap:10px;padding:20px}svg.star{width:200px;height:200px;color:#111}
.s-fill{--fw:calc(100% - var(--pct, 0%));clip-path:inset(0 var(--fw, 0) 0 0)}.s-line{clip-path:inset(0 0 0 var(--pct, 0%))}
[data-fill="empty"]{--pct:0%}[data-fill="half"]{--pct:50%}[data-fill="full"]{--pct:100%}</style></head><body>
<svg style="display:none"><symbol id="st-fill" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" fill="currentColor"/></symbol>
<symbol id="st-line" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"/></symbol>
<g id="st"><use href="#st-line" class="s-line"></use><use href="#st-fill" class="s-fill"></use></g></svg>
<div class="row"><svg class="star" viewBox="0 0 24 24" data-fill="full"><use href="#st"></use></svg><svg class="star" viewBox="0 0 24 24" data-fill="half"><use href="#st"></use></svg><svg class="star" viewBox="0 0 24 24" data-fill="empty"><use href="#st"></use></svg></div>
<p>Words under the stars</p></body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvspr-'));
  fs.mkdirSync(path.join(stage, 'a'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const rep = (await ownCss(stage)).layouts.desktop;
  return { rep, html: fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8') };
};
const on = await run();
assert.ok(!on.rep.error, `desktop: ${on.rep.error}`);
if (process.env.SHOW) console.log(JSON.stringify(on.rep).slice(0, 900));
assert.ok(/--pct:\s*100%/.test(on.html) && /--pct:\s*50%/.test(on.html), 'each star that uses the sheet carries its own value');
assert.ok(/clip-path:\s*inset\(0(px)? var\(--fw/.test(on.html), 'and the sheet\'s rule still reads the variable');
assert.ok((on.rep.diffPct ?? 0) < 0.3, `the page looks as the site does: ${on.rep.diffPct}`);
const off = await run('spriteVars');
assert.ok((off.rep.diffPct ?? 0) > 1 || !/--pct:\s*100%/.test(off.html), `the rule off: the stars are not the site's (the test sees what it means to): ${off.rep.diffPct}`);
delete process.env.PRESERVE_OFF;
console.log('own css sprite variables: ok');
process.exit(0);
