// The motion check and a slideshow the copy turns by itself (Penti, a never-seen Webflow site, 2026-12-23): four quotes
// of different lengths turned every four seconds in the copy exactly as on the live page. The row under the short
// quotes changes only when the long one comes or goes; the look at the copy fell between two short ones and the copy
// was held as frozen there. Where one of our self-playing slideshows is seen turning in any cell it covers, all the
// cells it covers count as moving. One that is not seen turning anywhere, and a box that is no slideshow of ours, are
// read cell by cell as before. Usage: node test-motion-self-play-cells.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-self-play-'));
// A tall box; only a band at its top changes.
const page = ({ mark = true, turns = true, slow = false }) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;font:20px sans-serif}section{height:900px;border-top:1px solid #ccc}
#box{height:800px;margin:40px;background:#eee;position:relative}#band{position:absolute;left:0;top:0;right:0;height:150px;background:#c33}</style>
<section>First screen, still</section>
<section><div id="box"${mark ? (slow ? ` data-pv-gal='{"id":0,"auto":4000,"steps":[]}'` : ` data-pv-swiper='{"id":0,"autoplay":4000}'`) : ''}><div id="band"></div><p style="position:absolute;top:400px;left:20px">A short quote.</p></div></section><section>End</section>
${slow ? `<script>var b=document.getElementById('band'),n=0;b.setAttribute('data-pv-gi','0');setTimeout(function(){b.style.background='#36c';setInterval(function(){b.style.background=['#c33','#36c'][++n%2]},4000)},4400)</script>` : ''}${turns && !slow ? `<script>var b=document.getElementById('band'),n=0;setInterval(function(){b.style.background=['#c33','#36c','#3a3','#c93'][++n%4]},400)</script>` : ''}`;
const pages = { play: page({}), plain: page({ mark: false }), stuck: page({ turns: false }), slow: page({ slow: true }) };
for (const [name, html] of Object.entries(pages)) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), html); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const moving = (m) => Object.keys(m).filter((k) => k.startsWith('cell:') && m[k].moving);
  const plain = moving(await probeMotion(browser, at('plain'), 'desktop', { isCopy: true }));
  assert.ok(plain.length >= 1, 'the band is seen changing: ' + plain.join(' '));
  const play = await probeMotion(browser, at('play'), 'desktop', { isCopy: true });
  assert.ok(moving(play).length > plain.length, `all the cells the slideshow covers count once it is seen turning (${moving(play).length} against ${plain.length})`);
  assert.ok(moving(play).some((k) => play[k].inRound), 'and the added ones say why');
  const stuck = await probeMotion(browser, at('stuck'), 'desktop', { isCopy: true });
  assert.equal(moving(stuck).length, 0, 'a slideshow that does not turn is still found still');
  const live = await probeMotion(browser, at('play'), 'desktop');
  assert.equal(moving(live).length, plain.length, 'the live page is read cell by cell');
  // One that turns once every 4 s, its first turn after the last look: watched for a turn of its own.
  const slow = await probeMotion(browser, at('slow'), 'desktop', { isCopy: true });
  assert.ok(moving(slow).length >= 2 && moving(slow).some((k) => slow[k].slowTurn), 'a slideshow that turns every 4 s is seen turning: ' + moving(slow).join(' '));
  process.env.PRESERVE_OFF = 'slowSelfPlayWatch';
  assert.equal(moving(await probeMotion(browser, at('slow'), 'desktop', { isCopy: true })).length, 0, 'with that switch off, it reads as still');
  process.env.PRESERVE_OFF = 'selfPlayCells';
  assert.equal(moving(await probeMotion(browser, at('play'), 'desktop', { isCopy: true })).length, plain.length, 'with the switch off, cell by cell as before');
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: self-playing slideshow cells');
