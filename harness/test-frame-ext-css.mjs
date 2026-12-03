// A widget frame whose stylesheet comes from yet another site (no CORS, so the frame's own cssRules can't be read) is
// saved with that stylesheet: Borrachito's OpenTable booking widget was saved unstyled (2026-11-30, gap row 105).
// Usage: node test-frame-ext-css.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { saveFrames } from './frames.mjs';

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'frext-'));
fs.mkdirSync(path.join(out, 'frames'), { recursive: true }); fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
const CSS = '.book{background:rgb(255,181,171);color:rgb(0,75,152);padding:12px}.logo{background:url(img/logo.png)}';
fs.writeFileSync(path.join(out, 'raw', 'w.css'), CSS);
const manifest = { 'https://cdn.test/w/w.css': { status: 200, file: 'w.css', ct: 'text/css' } };

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 800, height: 600 } });
await ctx.route('**/*', (rt) => {
  const u = rt.request().url();
  if (u.startsWith('https://site.test/')) return rt.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe src="https://widget.test/book" width="300" height="200"></iframe></body>' });
  if (u.startsWith('https://widget.test/')) return rt.fulfill({ contentType: 'text/html', body: '<html><head><link rel="stylesheet" href="https://cdn.test/w/w.css" media="screen"><style>body{margin:0}</style></head><body><button class="book">Find a table</button><i class="logo"></i></body></html>' });
  if (u === 'https://cdn.test/w/w.css') return rt.fulfill({ contentType: 'text/css', body: CSS });
  return rt.abort();
});
const p = await ctx.newPage();
await p.goto('https://site.test/'); await p.waitForTimeout(500);
const live = await p.frames()[1].evaluate(() => getComputedStyle(document.querySelector('.book')).backgroundColor);
assert.equal(live, 'rgb(255, 181, 171)', 'the widget draws with its stylesheet');
const info = {};
const n = await saveFrames(p, out, 'desktop', info, manifest, ctx.request);
assert.equal(n, 1, 'the frame is saved: ' + JSON.stringify(info.frames));
const saved = JSON.parse(fs.readFileSync(path.join(out, 'frames', 'desktop-0.json'), 'utf8'));
const css = saved.states[0].css;
assert.ok(!css.includes('pv-ext'), 'no marker left');
assert.ok(/@media screen\{[^]*\.book\{background:rgb\(255,181,171\)/.test(css), 'the other site\'s stylesheet is in the saved frame, under its media: ' + css.slice(0, 300));
assert.ok(!css.includes('img/logo.png'), 'its relative addresses were resolved (then saved or dropped), never left relative');
await b.close();
fs.rmSync(out, { recursive: true, force: true });
console.log('frame ext css: ok');
process.exit(0);
