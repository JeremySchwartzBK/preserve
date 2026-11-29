// A see-through header over a hero video that turns solid as you scroll (Xanadu's, Nov 28 showcase re-run). The live page
// and the copy each show the video on their own frame: here one bright, one dark. The scroll check leaves video out of
// its pictures on both, so the header changes alike on both and no scroll effect reads as lost; the header still
// reads as changing, since what's behind the video is the same on both sides.
// The live page's own player rewrites its video's style as the page scrolls, as Xanadu's does (Nov 29 showcase re-run),
// and the header shrinks, showing the video below it: the video stays out of the pictures all the same.
// Usage: node test-behavior-video.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior } from './behavior.mjs';

const px = (c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="${c}"/></svg>`)}`;
const page = (frame, player) => `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#fff}header{position:fixed;top:0;left:0;right:0;height:120px;z-index:5;background:transparent;color:#fff;font:40px sans-serif}
header.solid{background:#1c1c1c;height:30px}.hero{position:relative;height:900px;background:#36c}.hero video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
section{height:900px}section:nth-of-type(even){background:#8fa}</style>
<header>XANADU</header>
<section data-section-id="h1" class="hero"><video muted playsinline poster="${px(frame)}"></video></section>
<section data-section-id="a2"></section><section data-section-id="a3"></section>
<script>addEventListener('scroll',function(){document.querySelector('header').classList.toggle('solid',scrollY>40)${player ? ";document.querySelector('video').setAttribute('style','object-position:50% 50%')" : ''}})</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.includes('copy') ? page('#181818', false) : page('#f6e', true)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch();
const base = `http://127.0.0.1:${srv.address().port}`;
const live = await probeBehavior(b, `${base}/live`, 'desktop');
const copy = await probeBehavior(b, `${base}/copy`, 'desktop', { isCopy: true });
assert.ok(live.scroll['el:header'], `the header was scrolled (${JSON.stringify(live.scroll)} ${live.error || ''})`);
assert.ok(live.scroll['el:header'].scrolled >= 0.2, `the header still reads as changing (${live.scroll['el:header'].scrolled})`);
const lost = compareBehavior(live, copy, 'desktop');
assert.deepEqual(lost['scroll-effect-lost'], [], `no scroll effect lost: ${JSON.stringify(lost['scroll-effect-lost'])} live ${JSON.stringify(live.scroll)} copy ${JSON.stringify(copy.scroll)}`);
await b.close(); srv.close();
console.log('behavior-video: ok');
process.exit(0);
