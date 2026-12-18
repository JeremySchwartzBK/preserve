// Every look at the live page leaves out what the capture drops by how it behaves, not only what a list names
// (lib.mjs hideOverlays now runs markPromos): a dimmed layer over the whole window that no selector knows is hidden,
// and so it is in the frames the AI steps are shown (ai-pins.mjs frames, live side). The page's own parts stay.
// Gap rows 242 and 249. Made-up page. Usage: node test-hide-overlays-marked.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { PNG } from 'pngjs';
import { launch, hideOverlays } from './lib.mjs';
import { frames } from './ai-pins.mjs';

const html = `<!doctype html><body style="margin:0"><main><section id="block-hero" class="sqs-block" style="height:500px;background:#0a0"><h1>Welcome</h1></section></main>
<div id="layer" class="xyz-wall" style="position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:9999"><div style="margin:120px auto;width:420px;height:300px;background:#fff"><h2>Join our list</h2><input type="email"><button>Sign up</button><button aria-label="Close">×</button></div></div>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const url = `http://127.0.0.1:${srv.address().port}/`;
const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(url);
  const shown = () => page.evaluate(() => { const e = document.getElementById('layer'); return getComputedStyle(e).display !== 'none'; });
  assert.equal(await shown(), true, 'the layer covers the page to begin with');
  await hideOverlays(page);
  assert.equal(await shown(), false, 'a layer no list names is hidden once it is marked');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('block-hero')).display), 'block', 'the page itself stays');
  await page.close();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvfr-'));
  const live = await frames(b, url, { block_id: 'block-hero', layout: 'desktop' }, dir, 'live');
  assert.ok(live.files.length, 'frames of the spot are taken');
  const png = PNG.sync.read(fs.readFileSync(live.files[0])), i = (Math.floor(png.height / 2) * png.width + 30) * 4;
  assert.ok(png.data[i + 1] > 150 && png.data[i] < 40, `the live frames show the page, not the dimmed layer (got ${[...png.data.slice(i, i + 3)]})`);
} finally { await b.close(); srv.close(); }
console.log('ok');
process.exit(0);
