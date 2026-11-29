// A file the page asks for at one address that redirects to another (a site's own /s/ uploads, which Squarespace sends
// on to its file store: Naughty Nancy's SquareKicker stylesheet, Nov 28 re-run) is saved under the address the page
// asked for too, so the copy, served by address, finds it. Usage: node test-capture-redirect.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { capture } from './capture.mjs';

const srv = http.createServer((q, r) => {
  if (q.url.startsWith('/s/kit.css')) { r.writeHead(302, { location: '/store/kit-1.2.css' }); return r.end(); }
  if (q.url.startsWith('/store/kit-1.2.css')) { r.writeHead(200, { 'content-type': 'text/css' }); return r.end('h1{color:rgb(200,10,10)}'); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end('<!doctype html><title>Home</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/s/kit.css"><h1>Home page</h1>');
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvredir-'));
await capture(`${base}/`, out);
srv.close();
const manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
const asked = manifest[`${base}/s/kit.css`], landed = manifest[`${base}/store/kit-1.2.css`];
assert.ok(landed, 'saved where it landed: ' + Object.keys(manifest).join(' '));
assert.ok(asked, 'saved under the address the page asked for: ' + Object.keys(manifest).join(' '));
assert.equal(asked.file, landed.file, 'the same file');
assert.equal(fs.readFileSync(path.join(out, 'raw', asked.file), 'utf8'), 'h1{color:rgb(200,10,10)}');
console.log('capture-redirect: ok');
process.exit(0);
