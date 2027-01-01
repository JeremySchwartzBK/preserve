// A part that travels by itself (a strip of repeated words running across the page) isn't reported as sitting in a
// different place: it is somewhere else at every moment on both pages. A still part that really moved is still
// reported. Girlfriend's "Loved by over 860,000 customers" strip (first Shopify round, 2026-12-09).
// Usage: node test-layout-moving-strip.mjs
import http from 'node:http';
process.env.PRESERVE_PLATFORM = 'shopify';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout, rowStarts } from './layout.mjs';

const page = (delay, pad) => `<!doctype html><title>Home</title><style>body{margin:0}@keyframes run{to{transform:translateX(-4000px)}}
.strip{display:flex;width:max-content;animation:run 20s linear infinite;animation-delay:${delay}s}.strip div{width:400px;height:60px;flex:none}
.still{width:300px;height:200px;margin-left:${pad}px;background:#ccd}</style>
<section data-section-id="s1" style="overflow:hidden;width:1200px"><div class="strip">${Array.from({ length: 20 }, () => '<div data-block-id="word">Loved by over 860,000 customers</div>').join('')}</div></section>
<section data-section-id="s2" style="width:1200px;height:240px"><div data-block-id="card" class="still">A card that stands still in its section</div></section>`;
// A page that grows as it is scrolled, with a part near its end that takes its size once seen (SoccerMaxx's phone page).
const grows = `<!doctype html><title>Home</title><style>body{margin:0}</style><section data-section-id="g1"><div data-block-id="top" style="height:1500px">Top</div></section>
<section data-section-id="g2"><div data-block-id="late" style="height:500px">Icons that become a small slideshow</div></section><section data-section-id="g3"><div data-block-id="foot" style="height:200px">Footer</div></section>
<script>addEventListener('scroll',function(){if(scrollY>500)document.querySelector('[data-block-id=top]').style.height='4000px'});new IntersectionObserver(function(l){if(l[0].isIntersecting&&scrollY>2500)l[0].target.style.height='250px'},{threshold:[0,.01,.5,1]}).observe(document.querySelector('[data-block-id=late]'))</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.includes('grows') ? grows : q.url.includes('copy-moved') ? page(-9, 500) : q.url.includes('copy') ? page(-9, 0) : page(0, 0)); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/live`), copy = await probeLayout(b, `${u}/copy`, { isCopy: true }), moved = await probeLayout(b, `${u}/copy-moved`, { isCopy: true });
const lateH = async (off) => { if (off) process.env.PRESERVE_OFF = off; const m = await probeLayout(b, `${u}/grows`); delete process.env.PRESERVE_OFF; return m.blocks.late?.box; };
const reached = await lateH(''), stopped = await lateH('layoutWalkGrows');
// A row that plays by itself is left out by the copy's own note, however long it waits (Rosie Ray's reviews, 2027-01-01).
{
  const rp = await b.newPage(); const names = ['tee', 'mug', 'cap', 'sock', 'coat', 'belt'];
  const made = (auto) => `<!doctype html><body style="margin:0"><section id="r" style="width:600px;overflow:hidden"><div data-pv-gal='{"id":0,"auto":${auto}}'><div style="display:flex">${names.map((n) => `<div style="flex:0 0 200px;height:200px">${n}</div>`).join('')}</div></div></section></body>`;
  const seen = async (auto, all) => { await rp.setContent(made(auto)); return rp.evaluate(`window.__preserveAnchor = () => ({ blockId: 'r' }); window.__pvRowsAll = ${all ? 1 : 0}; (${rowStarts})().length`); };
  assert.equal(await seen(0), 1, 'a row that waits for the visitor is compared'); assert.equal(await seen(3000), 0, 'one that plays is not'); assert.equal(await seen(3000, true), 1, 'the rule off: it is, as before');
  await rp.close();
}
await b.close(); srv.close();
assert.notDeepEqual(reached, stopped, 'the part near the end is measured once it has come in: ' + JSON.stringify([reached, stopped]));
assert.equal(live.blocks.word?.moves, true, 'the strip is seen to travel: ' + JSON.stringify(live.blocks.word) + (live.error || ''));
assert.ok(!live.blocks.card?.moves);
assert.deepEqual(compareLayout(live, copy)['part-moved'], [], 'a travelling strip has no place to compare');
const m = compareLayout(live, moved)['part-moved'];
assert.equal(m.length, 1, 'a still part that moved is still reported: ' + JSON.stringify(m));
// A row that starts at another product is reported, a row that starts at the same one is not (The Essential, 2026-12-27).
// Without a browser: the rows as the probe reads them.
const names = ['tee', 'cap', 'mug', 'sock', 'coat'], row = (first, list = names) => ({ blocks: {}, overlaps: {}, rows: [{ key: 'new', names: list, first, label: first, y: 0 }] });
const starts = (l, c) => compareLayout(l, c)['row-starts-elsewhere'].length;
assert.equal(starts(row('tee'), row('sock')), 1, 'a row three along'); assert.equal(starts(row('tee'), row('tee')), 0);
assert.equal(starts(row('tee'), row('sock', ['sock', 'mug', 'tee', 'cap', 'coat'])), 0, 'a shuffled list has no first item to compare');
// Words at the end of the body that the live page holds nowhere: a captcha's notice (Mycurestore, 2026-12-27).
const loosePage = (loose) => ({ blocks: {}, overlaps: {}, words: { loose: [{ words: loose, y: 900, id: 'x' }], all: 'privacy terms skip to content '.repeat(10) } });
const left = (w) => compareLayout(loosePage([]), loosePage(w))['left-over-part'].length;
assert.equal(left(['protected by hcaptcha', 'privacy', 'terms']), 1, 'the notice is reported'); assert.equal(left(['skip to content']), 0, 'words the live page holds are not');
// A slideshow's row of dots that stands twice over (DLG International Trading, 2026-12-28).
const dots = (n) => ({ blocks: {}, overlaps: {}, dots: [{ key: 's#0', names: n, y: 0 }] }), two = (l, c) => compareLayout(dots(l), dots(c))['left-over-part'].length;
assert.equal(two(['1', '2', '3'], ['1', '2', '3', '1', '2', '3']), 1, 'the doubled row is reported');
assert.equal(two(['1', '2', '3'], ['1', '2', '3']), 0); assert.equal(two(['1', '2', '3'], ['1', '2', '3', '4', '5', '6']), 0, 'a slideshow with more pages is not a doubled row');
console.log('layout-moving-strip: ok');
process.exit(0);
