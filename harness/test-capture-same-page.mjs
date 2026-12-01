// A link into the page written with another address of the same page: Squarespace serves the home page at "/" and at
// "/home", and reBuild Workshop's down arrow over the hero points at /home#Video (2026-12-01). The capture asks for the
// other address, finds the same canonical page, and the build points the link at "#Video", so the copy scrolls there
// instead of showing the "snapshot" notice. A link to another page with a part of the same name stays as it was.
// Usage: node test-capture-same-page.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { capture } from './capture.mjs';
import { startServer } from './server.mjs';
import { buildVariant, serverVariants } from './build.mjs';
import { launch } from './lib.mjs';

let base;
const page = (canon, body) => `<!doctype html><title>t</title><meta name="viewport" content="width=device-width"><link rel="canonical" href="${base}${canon}">${body}`;
const home = page('/', `<style>body{margin:0}section{height:1500px}</style>
<section><a id="arrow" href="/home#Video">down</a> <a id="self" href="/#Video">self</a> <a id="about" href="/about#Video">about</a> <a id="nopart" href="/home#Nowhere">x</a></section>
<section id="Video">video</section><section></section>`);
const srv = http.createServer((q, r) => {
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(q.url.startsWith('/about') ? page('/about', '<p id="Video">about</p>') : home);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
base = `http://127.0.0.1:${srv.address().port}`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvsame-'));
await capture(`${base}/`, out);
srv.close();
const info = JSON.parse(fs.readFileSync(path.join(out, 'capture-info.json'), 'utf8'));
assert.deepEqual(info.samePage, ['/home'], 'the other address of this page: ' + JSON.stringify(info.samePage));

const s = await startServer(out, 0, serverVariants());
buildVariant(out, 'frozen-opt', s);
const file = path.join(out, 'variants', 'frozen-opt', 'desktop.html');
const $ = cheerio.load(fs.readFileSync(file, 'utf8'));
assert.equal($('#arrow').attr('href'), '#Video', 'the arrow points into the page');
assert.equal($('#self').attr('href'), '#Video', 'the page\'s own address too');
assert.equal($('#about').attr('href'), '/about#Video', 'another page stays as it was');
assert.equal($('#nopart').attr('href'), '/home#Nowhere', 'a part the page lacks stays as it was');

const b = await launch();
const p = await b.newPage({ viewport: { width: 800, height: 600 } });
await p.goto(`http://127.0.0.1:${s.port}/frozen-opt/desktop.html`).catch(() => {});
await p.click('#arrow');
await p.waitForTimeout(800);
const y = await p.evaluate(() => scrollY);
assert.ok(y > 1000, 'the copy scrolled to the part: ' + y);
await b.close(); s.server.close();
console.log('capture-same-page: ok');
process.exit(0);
