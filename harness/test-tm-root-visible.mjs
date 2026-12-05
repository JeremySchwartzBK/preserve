// Testing whether a moving strip stops under the mouse sets aside whatever sits on top of it, and puts it back after.
// It never sets aside the page itself: a turning sticker the mouse can't land on (its centre under nothing but the page) set the
// whole page aside, twice, and the second time recorded "hidden" as the value to put back, so hello-world-kosa's
// desktop Preserve was saved blank (2026-12-05). And the quality check fails a copy whose page stays hidden, which
// read as 0% different because the capture's reference picture was blank too. Usage: node test-tm-root-visible.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { timedMotion } from './capture.mjs';
import { serve } from './gate.mjs';
import { check } from './check.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1000, height: 600 } });
await p.setContent(`<!doctype html><body style="margin:0"><div style="height:300px"></div>
<div id="t" style="width:120px;height:120px;margin-left:400px;background:green;pointer-events:none"></div>
<script>let a=0;setInterval(()=>{a+=3;document.getElementById('t').style.transform='rotate('+a+'deg)'},30)</script></body>`);
await timedMotion(p, { hover: true });
const r = await p.evaluate(() => ({ html: document.documentElement.style.visibility, body: document.body.style.visibility, marks: document.querySelectorAll('[data-preserve-tm-aside]').length, tick: !!document.querySelector('[data-pv-tick]') }));
await b.close();
assert.ok(r.tick, 'the sticker is still recorded as moving: ' + JSON.stringify(r));
assert.equal(r.html, '', 'the page itself is never left hidden: ' + JSON.stringify(r));
assert.equal(r.body, '', 'nor its body: ' + JSON.stringify(r));
assert.equal(r.marks, 0);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-trv-'));
fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html style="visibility: hidden;"><body style="margin:0"><p style="height:2000px">Hello</p></body></html>');
const srv = await serve(dir);
const c = await check(`http://127.0.0.1:${srv.address().port}/index.html`, 'desktop', { shotPrefix: path.join(dir, 'shot'), isCopy: true });
srv.close();
assert.match(c.loadError || '', /stays hidden/, 'a copy whose page stays hidden fails the check: ' + c.loadError);
console.log('tm-root-visible: ok');
process.exit(0);
