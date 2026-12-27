// A line of the copy that holds a stand-in for a contact detail is as long as the stand-in: DGDM's footer address
// reached the right edge of the live phone page and stopped at two thirds in the copy, and the cell past its end read
// as "shows on the live page, empty in the copy" in two rounds running (Webflow held-back set, 2026-12-25). The cells
// such a line's own box covers count as shown in the copy; a part that is really gone still reads as blank.
// Usage: node test-motion-stand-in-line.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-motion-standin-'));
const page = (live) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:bold 40px sans-serif;background:#111;color:#eee}section{height:900px;position:relative}
p{position:absolute;top:310px;left:40px;right:40px;margin:0;white-space:nowrap;overflow:hidden;font-size:64px;line-height:90px}
.b{position:absolute;top:300px;height:200px;background:repeating-linear-gradient(90deg,#222 0 6px,#fff 6px 12px)}</style>
<section><p>${(live ? ['Head office: 11 avenue des Champs Fleuris, 78180 Montigny-le-Bretonneux', 'Second office: 60 rue du Marechal Francois Premier, 75008 Paris, France', 'Third office: 214 boulevard de la Republique, 69003 Lyon, France, EU'] : ['Head office: 123 Main Street', 'Second office: 123 Main Street', 'Third office: 123 Main Street']).join('<br>')}</p></section>
<section>${live ? '<div class="b" style="left:1000px;width:300px"></div>' : ''}<div class="b" style="left:80px;width:300px"></div></section>
<section><div class="b" style="left:500px;width:300px"></div></section>`;
for (const [name, m] of [['live', 1], ['copy', 0]]) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), page(m)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const read = async () => { const live = await probeMotion(browser, at('live'), 'desktop'), copy = await probeMotion(browser, at('copy'), 'desktop', { isCopy: true });
    return Object.keys(live.__shown).filter((k) => live.__shown[k] && copy.__shown[k] === false).map((k) => live.__shownAt[k]); };
  const empty = await read();
  assert.ok(empty.length >= 1 && empty.every((a) => a.pageY > 900 && a.x > 0.5), 'only the part that is gone reads as blank, not the end of the address line: ' + JSON.stringify(empty));
  process.env.PRESERVE_OFF = 'shownByStandIn';
  const old = await read();
  assert.ok(old.some((a) => a.pageY < 900), 'with the switch off the end of the line reads as blank: ' + JSON.stringify(old));
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: the end of a line that holds a contact stand-in does not read as blank');
