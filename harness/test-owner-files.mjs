// Owner code that loads its own files (Fils de Graphiste's 3D bird: three.js from esm.sh and a model from GitHub,
// 58-site run m6 2026-11-29) is kept when the capture saved every file it names, and runs in the sealed page: its
// modules load from the copy, its fetch reads the model (and the textures it unpacks into blob: addresses) without a
// connection, and it sees
// the page's path as it was at capture. Usage: node test-owner-files.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { ownerScriptKind, ownerWrap, OWNER_LOC, OWNER_FETCH } from './build.mjs';
import { serve } from './gate.mjs';
import { steady } from './steady.mjs';
import { launch } from './lib.mjs';

const BIRD = `(async () => { const C = { modelURL: 'https://site.github.io/assets/bird.glb', homePaths: ['/', '/home'] };
  if (!C.homePaths.includes(location.pathname)) return;
  const THREE = await import('https://esm.sh/three@0.170.0');
  const r = await fetch(C.modelURL, { mode: 'cors' }); const b = await r.arrayBuffer();
  const tex = URL.createObjectURL(new Blob(['feathers'], { type: 'image/png' })); const t = await (await fetch(tex)).text();
  document.body.dataset.bird = THREE.REVISION + ':' + b.byteLength + ':' + t; })();`;
const kind = (code, captured) => { const $ = cheerio.load(`<body><script>${code}</script></body>`); return ownerScriptKind($, $('script')[0], captured); };
const all = new Set(['https://site.github.io/assets/bird.glb', 'https://esm.sh/three@0.170.0']);
assert.equal(kind(BIRD, all), 'plain', 'kept when every file it names was saved');
assert.equal(kind(BIRD, new Set(['https://esm.sh/three@0.170.0'])), null, 'dropped when one is missing');
assert.equal(kind(`fetch('/api/track', { method: 'POST' })`, all), null, 'a call that names no saved file stays out');
assert.equal(kind(`navigator.sendBeacon('https://esm.sh/x.js')`, new Set(['https://esm.sh/x.js'])), null);

// Code that defines a custom element our player already replays is left out: one driver for one part.
{ const el = `(function(){ class S extends HTMLElement { connectedCallback() { setInterval(() => this.next(), 5000); } } customElements.define('slide-show-x1', S); })();`;
  const k = (body) => { const $ = cheerio.load(`<body>${body}<script>${el}</script></body>`); return ownerScriptKind($, $('script')[0], all); };
  assert.equal(k('<slide-show-x1 data-pv-gal="{}"><div></div></slide-show-x1>'), null, 'recorded as a slideshow: ours plays it');
  assert.equal(k('<slide-show-x1><div data-pv-gal="{}"></div></slide-show-x1>'), null);
  assert.equal(k('<slide-show-x1><div></div></slide-show-x1><div data-pv-gal="{}"></div>'), 'plain', 'another part is the slideshow: kept'); }

// The copy as export-static.mjs leaves it: addresses swapped for the copy's files, modules importing each other by
// file name, the model beside the page as a script holding its bytes.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-of-'));
fs.mkdirSync(path.join(dir, 'c', 'a'), { recursive: true });
fs.writeFileSync(path.join(dir, 'c', 'a', 'entry.js'), 'export * from "./three.js";\n');
fs.writeFileSync(path.join(dir, 'c', 'a', 'three.js'), 'export const REVISION = "170";\n');
const model = Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 9, 9]);
fs.writeFileSync(path.join(dir, 'c', 'a', 'bird.glb'), model);
fs.writeFileSync(path.join(dir, 'c', 'a', 'bird.glb.b64.js'), `__pvFile("a/bird.glb",${JSON.stringify(model.toString('base64'))});`);
const code = BIRD.replace('https://site.github.io/assets/bird.glb', 'a/bird.glb').replace('https://esm.sh/three@0.170.0', './a/entry.js');
const wrapped = ownerWrap(code);
// A module's import lines stay at the top of the script, above the wrapper, where they parse.
{ const m = ownerWrap(`import { init } from "./a/x.js";\n  import './a/y.js'\nimport * as Z from './a/z.js';\nconst u = await import('./a/w.js');\ninit(Date.now(), "import x from 'y'");`);
  assert.ok(m.startsWith(`import { init } from "./a/x.js";import './a/y.js';import * as Z from './a/z.js';{const Date=`), m.slice(0, 120));
  assert.ok(m.includes(`await import('./a/w.js')`) && m.includes(`"import x from 'y'"`) && !/try\{[^]*import \{ init \}/.test(m));
  assert.equal(ownerWrap('var a = 1;'), ownerWrap('var a = 1;').replace(/^import/, ''), 'plain code unchanged'); assert.ok(ownerWrap('var a = 1;').startsWith('{const Date=')); }
assert.ok(/location=window\.__pvLoc/.test(wrapped) && /fetch=window\.__pvFetch/.test(wrapped), wrapped.slice(0, 200));
fs.writeFileSync(path.join(dir, 'c', 'desktop.html'), `<!doctype html><html><head>${OWNER_LOC('https://www.site.fr/')}<script id="preserve-files">window.__pvFiles={"a/bird.glb":"model/gltf-binary"}</script>${OWNER_FETCH}</head>
<body><h1>Home</h1><script data-pv-owner="0">${wrapped}</script></body></html>`);
const srv = await serve(dir); const b = await launch();
const p = await b.newPage(); const errs = []; p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(`http://127.0.0.1:${srv.address().port}/c/desktop`);
await p.waitForFunction(() => document.body.dataset.bird, null, { timeout: 10000 }).catch(() => {});
const got = await p.evaluate(() => document.body.dataset.bird);
await b.close(); srv.close();
assert.equal(got, `170:${model.length}:feathers`, `the bird loads its library, model and textures in the sealed page (${got}; ${errs.join(' | ')})`);
// The copy keeps the drawing as captured: a box with that id holding a picture of its canvas (capture.mjs canvasStills),
// which our stylesheet gave a class of its own. The code builds the box again under the same id, so steady.mjs starts
// it from the page as it first arrived (the copy's box makes way) instead of freezing it, and the drawing moves.
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-ofs-'));
fs.mkdirSync(path.join(stage, 'a'));
fs.writeFileSync(path.join(stage, 'a', 'still.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const draw = ownerWrap(`var b=document.createElement('div');b.id='bird';b.style.cssText='position:fixed;inset:0;pointer-events:none';
var c=document.createElement('canvas');c.width=300;c.height=150;b.appendChild(c);document.body.appendChild(b);
var t=0;(function f(){t++;var x=c.getContext('2d');x.clearRect(0,0,300,150);x.fillRect(t%300,40,20,20);requestAnimationFrame(f)})();`);
const birdPage = `<!doctype html><html><head></head><body><h1>Home</h1><p>Some words</p>
<div id="bird" class="z9" data-pv-fixed="" style="position:fixed;inset:0;pointer-events:none"><img src="a/still.png" alt="" data-pv-canvas="0" class="z8"></div>
<script data-pv-owner="0">${draw}</script></body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), birdPage);
const rep = await steady(stage);
const kept = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
assert.ok(/data-pv-owner="0"/.test(kept), `the drawing code is kept (${JSON.stringify(rep.frozen)})`);
assert.ok(!/class="z9"/.test(kept), 'the copy\'s own box made way for the one the code builds');
assert.equal(rep.restarted?.length, 2, 'started from the page as it first arrived, in both layouts');
assert.ok(/data-pv-owner="0"[^>]*data-pv-fixed-ids="bird"|data-pv-fixed-ids="bird"[^>]*data-pv-owner="0"/.test(kept), 'its box stays known as a pinned part of the design');
console.log('owner files: ok');
process.exit(0);
