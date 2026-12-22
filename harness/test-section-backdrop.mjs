// A page that gives each section its backdrop while that section is in view, from one layer pinned to the window (a
// made-up page). The copy chooses the wrong section's backdrop, so a dark section is white while it is on screen and
// its white words are gone. Every other check passed such a copy (2026-12-22): the check now reads each section's
// plain backdrop colour while it is in view, on the live page and in the copy, and holds the two against each other.
// Photos and gradients are not plain and are never compared this way.
// Usage: node test-section-backdrop.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { PNG } from 'pngjs';
import { serve } from './gate.mjs';
import { launch } from './lib.mjs';
import { probeBehavior, compareBehavior, flatColour } from './behavior.mjs';

// flatColour by itself: plain, plain with a little noise at the edge, and a gradient.
const pic = (fn) => { const p = new PNG({ width: 200, height: 200 }); for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) { const c = fn(x, y), i = (y * 200 + x) * 4; p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; } return p; };
const R = { x: 0, y: 0, w: 200, h: 200 };
assert.deepEqual(flatColour(pic(() => [25, 49, 82]), R), [25, 49, 82], 'a plain colour is read');
assert.deepEqual(flatColour(pic((x, y) => (y < 10 ? [255, 255, 255] : [25, 49, 82])), R), [25, 49, 82], 'a thin bar across the top does not hide it');
assert.equal(flatColour(pic((x, y) => [y, y, y]), R), null, 'a gradient is not a plain colour');
assert.equal(flatColour(pic((x, y) => [(x * 7 + y * 13) % 255, (y * 5) % 255, 90]), R), null, 'nor is a photo');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-back-'));
// "late" picks the backdrop of the section before the one in view, as the copy did.
const html = (late, photo) => `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{margin:0;font:20px sans-serif}
section{height:900px;position:relative}section p{position:relative;margin:0;padding:80px}#c p{color:#fff}
.layer{position:fixed;inset:0;z-index:-1;background:#fcfcfc}.layer.dark{background:rgb(25,49,82)}.layer.photo{background:linear-gradient(90deg,#c33,#33c)}</style></head><body>
<div class="layer"></div>
<section data-section-id="a"><p>One</p></section><section data-section-id="b"><p>Two</p></section>
<section data-section-id="c" data-look="dark"><p>Our clients</p></section><section data-section-id="d"${photo ? ' data-look="photo"' : ''}><p>Four</p></section><section data-section-id="e"><p>End</p></section>
<script>(function(){var S=[].slice.call(document.querySelectorAll('section')),L=document.querySelector('.layer');
function set(){var k=0;S.forEach(function(s,i){if(s.getBoundingClientRect().top<innerHeight/2)k=i});k=Math.max(0,k-${late ? 1 : 0});L.className='layer '+(S[k].getAttribute('data-look')||'')}
addEventListener('scroll',set,{passive:true});set()})();</script></body></html>`;
for (const [name, late, photo] of [['live', 0, 0], ['good', 0, 0], ['late', 1, 0], ['livephoto', 0, 1], ['latephoto', 1, 1]]) { fs.mkdirSync(path.join(dir, name)); for (const f of ['index.html', 'desktop.html']) fs.writeFileSync(path.join(dir, name, f), html(late, photo)); }
const srv = await serve(dir), base = `http://127.0.0.1:${srv.address().port}`;
const browser = await launch();
try {
  const probe = (name, isCopy) => probeBehavior(browser, `${base}/${name}/${isCopy ? 'desktop' : 'index'}.html`, 'desktop', { isCopy });
  const live = await probe('live', false), good = await probe('good', true), late = await probe('late', true);
  assert.ok(!live.error && !good.error && !late.error, 'the probes run: ' + [live.error, good.error, late.error]);
  assert.deepEqual(live.back['section:c'].slice(0, 3), [25, 49, 82], 'the live page\'s dark section is read as dark: ' + JSON.stringify(live.back));
  assert.deepEqual(compareBehavior(live, good, 'desktop')['section-backdrop-differs'], [], 'a copy with the right backdrops passes');
  const found = compareBehavior(live, late, 'desktop')['section-backdrop-differs'].map((x) => x.at.blockId).sort();
  assert.deepEqual(found, ['section:c', 'section:d'], 'the section that lost its dark backdrop is found, and the next one that wrongly got it: ' + found);
  // A section whose backdrop is not one colour on the live page is never compared.
  const livePhoto = await probe('livephoto', false), latePhoto = await probe('latephoto', true);
  assert.equal(livePhoto.back['section:d'], undefined, 'a gradient backdrop is not read as a colour');
  const f2 = compareBehavior(livePhoto, latePhoto, 'desktop')['section-backdrop-differs'].map((x) => x.at.blockId);
  assert.ok(!f2.includes('section:d'), 'and that section is left to the picture comparisons: ' + f2);
  console.log('section backdrop: ok');
} finally { await browser.close(); srv.close(); }
process.exit(0);
