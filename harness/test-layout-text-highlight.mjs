// A text highlight drawn behind words (Squarespace's TextShape marker) belongs to the words, not a picture: the
// Preserve's stand-in draws it one piece per word, so comparing its pieces with live's one called a "picture at a
// different size" where the heading looked the same (hello-world-kosa, Dec 9, gap 157). Real pictures still count.
// Usage: node test-layout-text-highlight.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const shape = (w, left) => `<div class="TextShape-node" style="position:absolute;top:0;left:${left}px;width:${w}px;height:38px"><svg style="width:100%;height:100%;overflow:visible"><path d="M0,19 L${w},19" style="stroke:#fff;stroke-width:33px;fill:none"></path></svg></div>`;
const pic = (w) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="200"><rect width="${w}" height="200" fill="#7a5"/></svg>`);
const page = (what) => `<!doctype html><title>Home</title><style>body{margin:0;background:#adf}section{position:relative;height:900px;padding:40px}h2{position:relative;margin:0;font:33px sans-serif}h2 span{position:relative}</style>
<section data-section-id="s1"><div id="block-head" class="sqs-block"><h2><span>${what === 'copy' ? shape(43, 0) + shape(43, 70) + shape(160, 140) : shape(101, 0) + shape(226, 70)}The Kosa Experience</span></h2></div>
<div id="block-pic" class="sqs-block" style="margin-top:40px"><img src="${pic(what === 'wide' ? 400 : 300)}"></div></section>
<section data-section-id="s2"><div id="block-list" class="sqs-block" style="width:300px">${Array.from({ length: 12 }, (_, i) => `<p style="margin:0;font:24px/40px sans-serif;${/late|gone/.test(what) && i > 6 ? 'opacity:0;' : ''}${what === 'gone' ? '' : 'transition:opacity .6s'}">Line ${i}</p>`).join('')}</div></section>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.slice(1))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/live`), copy = await probeLayout(b, `${u}/copy`, { isCopy: true });
assert.deepEqual(compareLayout(live, copy)['picture-size-differs'], [], 'highlight pieces behind a heading are not pictures');
const wide = await probeLayout(b, `${u}/wide`);
assert.equal(compareLayout(wide, copy)['picture-size-differs'].length, 1, 'a real picture at a different size still is');
// Lines still waiting to fade in when the live page was measured are lines (2026-12-30); lines hidden for good are not.
const wraps = (l) => compareLayout(l, copy)['text-wraps-differently'].length, late = await probeLayout(b, `${u}/late`);
assert.equal(wraps(live), 0, 'the same list on both sides');
assert.equal(wraps(late), 0, 'five lines not faded in yet on the live page are no different wrapping');
process.env.PRESERVE_OFF = 'linesStillFading'; assert.equal(wraps(late), 1, 'rule off: held as before'); delete process.env.PRESERVE_OFF;
assert.equal(wraps(await probeLayout(b, `${u}/gone`)), 1, 'lines the live page never shows still count as a difference');
await b.close(); srv.close();
console.log('layout-text-highlight: ok');
process.exit(0);
