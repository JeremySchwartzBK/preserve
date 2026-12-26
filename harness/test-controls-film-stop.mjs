// A play button pressed while its film is already running stops it, and that is the button working: the picture a
// moment after looks like the picture a moment before, and six of Mini Mad Things' nine "Play media" buttons on a
// phone were held as "moves it on the live page, not in the copy" (films that play by themselves while their card is
// in the window; Shopify round 5, 2026-12-26). A button that neither starts nor stops anything is still caught.
// Made-up pages. Usage: node test-controls-film-stop.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls, compareControls } from './controls.mjs';

// A nearly still film, running from the start. stop = the button stops and starts it; dead = the button does nothing.
const FILM = (stop) => `<script>(function(){var f=document.getElementById('film'),c=document.createElement('canvas');c.width=64;c.height=36;var x=c.getContext('2d');x.fillStyle='#888';x.fillRect(0,0,64,36);
var k=0;setInterval(function(){x.fillStyle=(k++%2)?'#888':'#878787';x.fillRect(0,0,1,1)},100);
var v=document.createElement('video');v.muted=true;v.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover';v.srcObject=c.captureStream();f.insertBefore(v,f.firstChild);v.play();
${stop ? "document.getElementById('play').addEventListener('click',function(){if(v.paused)v.play();else v.pause()})" : ''}})()</script>`;
const page = (kind) => `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif;background:#eee} #film{position:relative;width:640px;height:360px;margin:40px;background:#888}
#play{position:absolute;left:20px;top:300px;width:40px;height:40px;background:#c00;border:0;cursor:pointer}
#film.on{background:#123}
</style></head><body><section data-section-id="s1"><div id="film">
<button id="play" aria-label="Play media"></button></div>
<p style="height:900px">Words of the page.</p></section>
${kind === 'live' ? "<script>document.getElementById('play').addEventListener('click',function(){document.getElementById('film').classList.add('on')})</script>" : FILM(kind === 'stop')}</body></html>`;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'film-stop-'));
for (const k of ['live', 'stop', 'dead']) { fs.mkdirSync(path.join(root, k), { recursive: true }); fs.writeFileSync(path.join(root, k, 'desktop.html'), page(k)); }
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
const off = process.env.PRESERVE_OFF;
try {
  const live = await probeControls(b, `${base}/live/desktop`, 'desktop');
  assert.ok(Object.values(live.controls).some((c) => /Play media/.test(c.label) && c.reacted >= 0.05), 'pressing play changes the live page');
  const nothing = (r) => (r['control-does-nothing'] || []).length;
  const probe = (k) => probeControls(b, `${base}/${k}/desktop`, 'desktop', { isCopy: true });
  assert.equal(nothing(compareControls(live, await probe('stop'), 'desktop')), 0, 'a press that stops a running film works');
  assert.equal(nothing(compareControls(live, await probe('dead'), 'desktop')), 1, 'a play button that neither starts nor stops anything is still caught');
  process.env.PRESERVE_OFF = 'filmStopCounts';
  assert.equal(nothing(compareControls(live, await probe('stop'), 'desktop')), 1, 'with the rule off a stopped film reads as nothing, as before');
  console.log('ok: a press that stops a running film counts as working');
} finally {
  if (off == null) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = off;
  await b.close(); srv.close();
}
