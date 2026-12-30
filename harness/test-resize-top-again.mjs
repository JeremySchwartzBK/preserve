// The other-widths check compares the first screen again from the tops of the whole-page photos when the first photos
// differ: a page whose first screen settles a moment late is not held, one whose first screen is really different is.
// Usage: node test-resize-top-again.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { resizeCheck } = await import('./resize.mjs');
// The late page shows its hero only once the whole-page photo begins (its first jump to the top), so the first photo
// always misses it, whatever the machine's speed.
const page = (hero, late) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}
#hero{height:560px;background:${hero}}</style><div id="hero"></div>
${'<div style="height:37px;background:#124"></div><div style="height:53px;background:#fd8"></div>'.repeat(20)}
${late ? `<script>var h=document.getElementById('hero'),st=window.scrollTo.bind(window);h.style.visibility='hidden';
window.scrollTo=function(a,b){if(a&&typeof a==='object'&&a.top===0&&a.behavior==='instant')h.style.visibility='';return b===undefined?st(a):st(a,b)};</script>` : ''}`;
const srv = http.createServer((q, s) => { s.setHeader('content-type', 'text/html'); s.end(q.url.startsWith('/live') ? page('#a33') : q.url.startsWith('/late') ? page('#a33', true) : page('#3a7')); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;
const run = async (copy) => { const r = (await resizeCheck(`${base}/live`, `${base}/${copy}`, fs.mkdtempSync(path.join(os.tmpdir(), 'pv-rta-')), { widths: { mobile: [360] } })).mobile[0]; assert.ok(!r.error, r.error); return r; };
const [late, other] = await Promise.all([run('late'), run('other')]);
process.env.PRESERVE_OFF = 'widthsTopAgain';
const off = await run('late');
srv.close();
console.log('late', late.firstScreen.pct, late.firstScreenEarly, 'off', off.firstScreen.pct, 'other', other.firstScreen.pct);
assert.ok(off.firstScreen.pct > 20, `the first photo catches the late screen: ${off.firstScreen.pct}%`);
assert.ok(late.firstScreen.pct < 1 && late.firstScreenEarly > 20, `the settled screen counts: ${late.firstScreen.pct}%`);
assert.ok(other.firstScreen.pct > 20, `a first screen that is really different is still held: ${other.firstScreen.pct}%`);
console.log('resize top again: ok');
process.exit(0);
