// The motion check and parts the copy takes round on a timer more slowly than the looks are apart (sendhark.com, a
// never-seen Webflow site, 2026-12-26): one word of a heading changed every 3 s in the copy as on the live page, where
// each change is typed out, and a row of quotes turned every 3 s; the looks (three pictures 2 s apart, a change needed
// between each pair) saw neither and the copy was held as frozen at both. A round's parts in view are now watched for
// one change of their own when the pictures show none, a part much smaller than a cell counts for the cell that holds
// it, and a slideshow of ours is watched from any rhythm over 2 s. A round that does not go is still found still.
// Usage: node test-motion-slow-round.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-slow-round-'));
// One word that changes every 5 s: never twice within the four seconds of a look.
const word = ({ goes = true, mark = true }) => `<!doctype html><html${mark ? ` data-pv-tparts='{"n":2,"dt":[5000,5000],"cur":0}'` : ''}><meta charset="utf-8"><style>body{margin:0;font:20px sans-serif}section{height:900px;border-top:1px solid #ccc}
#w{display:inline-block;width:120px;height:50px;font:700 40px sans-serif;margin:300px 0 0 420px}</style>
<section>First screen, still</section>
<section><span id="w"${mark ? ` data-pv-tp='{"v":[],"s":[[],[]],"t":["talk","keep"]}'` : ''}>talk</span></section><section>End</section>
${goes ? `<script>var w=document.getElementById('w'),n=0;setInterval(function(){w.textContent=['talk','keep'][++n%2]},5000)</script>` : ''}</html>`;
// A slideshow of ours that turns every 3 s exactly.
const show = `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:20px sans-serif}section{height:900px;border-top:1px solid #ccc}
#box{height:500px;margin:40px;background:#eee;position:relative}#band{position:absolute;left:0;top:0;right:0;height:150px;background:#c33}</style>
<section>First screen, still</section>
<section><div id="box" data-pv-gal='{"id":0,"auto":3000,"steps":[]}'><div id="band" data-pv-gi="0"></div></div></section><section>End</section>
<script>var b=document.getElementById('band'),n=0;setInterval(function(){b.style.background=['#c33','#36c'][++n%2]},3000)</script>`;
const pages = { word: word({}), stuck: word({ goes: false }), plain: word({ mark: false }), show };
for (const [name, html] of Object.entries(pages)) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), html); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const moving = (m) => Object.keys(m).filter((k) => k.startsWith('cell:') && m[k].moving);
  const w = await probeMotion(browser, at('word'), 'desktop', { isCopy: true });
  assert.ok(moving(w).length >= 1 && moving(w).every((k) => w[k].slowTurn), 'the word that changes every 5 s is seen going round: ' + moving(w).join(' '));
  assert.ok(moving(w).length <= 2, 'only where the word is: ' + moving(w).join(' '));
  assert.equal(moving(await probeMotion(browser, at('stuck'), 'desktop', { isCopy: true })).length, 0, 'a round that does not go is still found still');
  assert.equal(moving(await probeMotion(browser, at('plain'), 'desktop', { isCopy: true })).length, 0, 'a word that is no part of a round of ours is read by the pictures as before');
  assert.equal(moving(await probeMotion(browser, at('word'), 'desktop')).length, 0, 'and so is the live page');
  const s = await probeMotion(browser, at('show'), 'desktop', { isCopy: true });
  assert.ok(moving(s).length >= 2, 'a slideshow of ours that turns every 3 s is seen turning: ' + moving(s).join(' '));
  process.env.PRESERVE_OFF = 'slowRoundWatch';
  assert.equal(moving(await probeMotion(browser, at('word'), 'desktop', { isCopy: true })).length, 0, 'with the watch off, the word reads as still');
  process.env.PRESERVE_OFF = 'smallRoundParts';
  assert.equal(moving(await probeMotion(browser, at('word'), 'desktop', { isCopy: true })).length, 0, 'and with small parts not counted for their cell');
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: slow rounds are watched');
