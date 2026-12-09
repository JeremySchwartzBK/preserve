// A video the page plays straight from a file is asked for a slice at a time; the recording can hold only the first
// slice (Besame Cosmetics' hero video, 2026-12-09: 1.7 MB of 20 MB, an empty banner in the copy). wholeFiles fetches
// each such file whole; pieces of a stream are left alone.
// Usage: node test-video-whole-file.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { wholeFiles } from './video.mjs';

const whole = Buffer.alloc(300000, 7);
const srv = http.createServer((q, r) => {
  const m = /bytes=(\d+)-/.exec(q.headers.range || '');
  if (m) { const part = whole.subarray(+m[1], +m[1] + 1000); r.writeHead(206, { 'content-type': 'video/mp4', 'content-range': `bytes ${m[1]}-${+m[1] + part.length - 1}/${whole.length}` }); return r.end(part); }
  r.writeHead(200, { 'content-type': 'video/mp4' }); r.end(whole);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'whole-')); fs.mkdirSync(path.join(out, 'raw'));
const u = `http://127.0.0.1:${srv.address().port}`;
const manifest = {
  [`${u}/hero.mp4`]: { status: 206, ct: 'video/mp4', file: 'aaa', size: 1000, type: 'media', partial: whole.length },
  [`${u}/piece.ts`]: { status: 206, ct: 'video/mp2t', file: 'bbb', size: 1000, type: 'media', partial: 5000 },
  [`${u}/logo.png`]: { status: 200, ct: 'image/png', file: 'ccc', size: 10, type: 'image' },
};
fs.writeFileSync(path.join(out, 'raw', 'aaa'), whole.subarray(0, 1000));
const b = await launch(), ctx = await b.newContext();
const report = await wholeFiles(out, manifest, ctx.request);
assert.equal(fs.readFileSync(path.join(out, 'raw', 'aaa')).length, whole.length, `the whole file is saved (${JSON.stringify(report)})`);
assert.deepEqual({ status: manifest[`${u}/hero.mp4`].status, size: manifest[`${u}/hero.mp4`].size, partial: manifest[`${u}/hero.mp4`].partial }, { status: 200, size: whole.length, partial: undefined });
assert.equal(manifest[`${u}/piece.ts`].status, 206, 'a piece of a stream is left as it was');
assert.equal(report.length, 2);
await b.close(); srv.close(); fs.rmSync(out, { recursive: true, force: true });
console.log('video-whole-file: ok');
process.exit(0);
