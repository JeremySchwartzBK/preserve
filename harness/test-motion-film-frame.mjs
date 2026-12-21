// A Vimeo or YouTube film in the provider's own player is not watched for moving by itself (check.mjs probeMotion,
// FILM_SEL): the copy's box only starts the player outside our checks, so the live film playing read as "moves by
// itself on the live page but stays still" (Minnie Bird's franchise film, 2026-12-21). Other moving parts still count.
// Usage: node test-motion-film-frame.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';

const film = '<!doctype html><body style="margin:0"><div id="f" style="width:100%;height:100vh"></div><script>var n=0;setInterval(function(){document.getElementById("f").style.background=(n++%2)?"#c30":"#2a4"},300)</script>';
const page = (port) => `<!doctype html><body style="margin:0;background:#fff">
<div id="block-film" style="position:relative;width:640px;height:360px"><iframe src="http://127.0.0.1:${port}/player.vimeo.com/video/1187440682?autoplay=1&muted=1" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div>
<div id="block-blink" style="width:300px;height:100px;margin-top:20px"></div>
<script>var k=0;setInterval(function(){document.getElementById('block-blink').style.background=(k++%2)?'#123':'#fd9'},300)</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.includes('player.vimeo.com') ? film : page(srv.address().port)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
// The frame's address is local here; the selector looks for the provider's name in it.
const b = await launch();
const m = await probeMotion(b, `http://127.0.0.1:${srv.address().port}/`, 'desktop');
await b.close(); srv.close();
assert.equal(m['block-film']?.moving ?? false, false, `a provider film is not watched: ${JSON.stringify(m['block-film'])}`);
assert.equal(m['block-blink']?.moving, true, `a part blinking by itself still counts: ${JSON.stringify(m['block-blink'])}`);
console.log('motion-film-frame: ok');
process.exit(0);
