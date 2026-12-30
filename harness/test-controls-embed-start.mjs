// A play button that starts the copy's stand-in film player is a working control (controls.mjs embedStartCounts):
// the check lets the copy reach nothing outside it, so the provider's frame stays empty and the press read as doing
// nothing, and Guardian Direct, whose ten story films play in the copy by hand, was held for "pressing play does
// nothing" (custom-built sites, rounds 7 to 9, 2026-12-25). A copy whose play button starts nothing is still caught.
// Made-up pages. Usage: node test-controls-embed-start.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls, compareControls } from './controls.mjs';
import { EMBED_SCRIPT } from './build.mjs';

// A copy whose film is already in place and nearly still: the press starts it, and next to nothing changes to the eye.
const FILM = `<script>(function(){var f=document.getElementById('film'),c=document.createElement('canvas');c.width=64;c.height=36;var x=c.getContext('2d');x.fillStyle='#888';x.fillRect(0,0,64,36);
var k=0;setInterval(function(){x.fillStyle=(k++%2)?'#888':'#878787';x.fillRect(0,0,1,1)},100);
var v=document.createElement('video');v.muted=true;v.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';v.srcObject=c.captureStream();f.insertBefore(v,f.firstChild);
document.getElementById('play').addEventListener('click',function(){v.play()})})()</script>`;
// A copy that answers with the "this is a replica" note, away from the part (another company's player, not copied).
const NOTED = `<script>document.getElementById('play').addEventListener('click',function(){var n=document.createElement('div');n.style.cssText='position:fixed;right:10px;bottom:10px;width:280px;background:#fff';n.textContent='You\u2019re viewing an interactive replica of a real website: this part is not included.';document.body.appendChild(n)})</script>`;
const page = (kind) => `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif;background:#eee} #film{position:relative;width:640px;height:360px;margin:40px;background:#888}
#play{position:absolute;left:280px;top:140px;width:80px;height:80px;background:#c00;border:0;cursor:pointer}
#film.on{background:#123} #film.on #play{display:none}
</style></head><body><section data-section-id="s1"><div id="film"${kind === 'copy' ? ` data-pv-embed='{"p":"wistia","id":"abc123"}' data-pv-embed-key="e0"` : ''}>
<button id="play" class="w-big-play-button" aria-label="Play Video: A story"${kind === 'copy' ? ' data-pv-embed-go="e0"' : ''}></button></div>
<p style="height:900px">Words of the page.</p></section>
${kind === 'live' ? "<script>document.getElementById('play').addEventListener('click',function(){document.getElementById('film').classList.add('on')})</script>" : ''}
${kind === 'film' ? FILM : ''}
${kind === 'note' ? NOTED : ''}
${kind === 'copy' ? EMBED_SCRIPT : ''}</body></html>`;

// Two films with a play button each; in the copy both answer with the one note, which fades after four seconds.
const pair = (live) => `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif;background:#eee}.f{position:relative;width:500px;height:300px;margin:20px;background:#888}.f button{position:absolute;left:210px;top:110px;width:80px;height:80px;background:#c00;border:0}.f.on{background:#123}</style></head><body><section data-section-id="s1">
${[1, 2].map((n) => `<div class="f"><button class="w-big-play-button" aria-label="Play Video: Story ${n}"></button></div>`).join('')}<p style="height:900px">Words.</p></section><script>var n,t;document.querySelectorAll('button').forEach(function(b){b.addEventListener('click',function(){${live ? "b.parentNode.classList.add('on')" : "if(!n){n=document.createElement('div');n.style.cssText='position:fixed;right:10px;bottom:10px;width:280px;background:#fff';n.textContent='You\u2019re viewing an interactive replica of a real website.'}if(!n.isConnected)document.body.appendChild(n);n.style.opacity=1;clearTimeout(t);t=setTimeout(function(){n.style.opacity=0},4000)"}})})</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'embed-start-'));
for (const k of ['live', 'copy', 'dead', 'film', 'note']) { fs.mkdirSync(path.join(root, k), { recursive: true }); fs.writeFileSync(path.join(root, k, 'desktop.html'), page(k)); }
for (const [k, l] of [['twolive', true], ['twonote', false]]) { fs.mkdirSync(path.join(root, k)); fs.writeFileSync(path.join(root, k, 'desktop.html'), pair(l)); }
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
const off = process.env.PRESERVE_OFF;
try {
  const live = await probeControls(b, `${base}/live/desktop`, 'desktop');
  assert.ok(Object.values(live.controls).some((c) => /Play Video/.test(c.label) && c.reacted >= 0.05), 'pressing play changes the live page');
  const nothing = (r) => (r['control-does-nothing'] || []).length;
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/copy/desktop`, 'desktop', { isCopy: true }), 'desktop')), 0, 'a press that starts the stand-in player works');
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/dead/desktop`, 'desktop', { isCopy: true }), 'desktop')), 1, 'a play button that starts nothing is still caught');
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/film/desktop`, 'desktop', { isCopy: true }), 'desktop')), 0, 'a press that starts a film already in place works');
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/note/desktop`, 'desktop', { isCopy: true }), 'desktop')), 0, 'a play button that shows the replica note has answered');
  // Two such buttons, the second pressed while the first one's note is still up.
  const two = (d) => probeControls(b, `${base}/${d}/desktop`, 'desktop', { isCopy: d !== 'twolive' }), twoLive = await two('twolive');
  assert.equal(Object.values(twoLive.controls).filter((c) => c.reacted >= 0.05).length, 2, 'both change the live page');
  assert.equal(nothing(compareControls(twoLive, await two('twonote'), 'desktop')), 0, 'the second button has answered too');
  process.env.PRESERVE_OFF = 'playNoteCounts';
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/note/desktop`, 'desktop', { isCopy: true }), 'desktop')), 1, 'with that rule off it reads as nothing, as before');
  process.env.PRESERVE_OFF = 'filmStartCounts';
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/film/desktop`, 'desktop', { isCopy: true }), 'desktop')), 1, 'with that rule off a nearly still film reads as nothing, as before');
  process.env.PRESERVE_OFF = 'embedStartCounts';
  assert.equal(nothing(compareControls(live, await probeControls(b, `${base}/copy/desktop`, 'desktop', { isCopy: true }), 'desktop')), 1, 'with the rule off the stand-in press reads as nothing again');
  console.log('ok: a press that starts the copy\'s film player counts as working');
} finally {
  if (off == null) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = off;
  await b.close(); srv.close();
}
