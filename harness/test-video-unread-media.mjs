// A film file whose bytes the browser will not hand over was skipped at capture, so the copy's <video> lost its
// address and showed its still picture for good (Poehland Media's 19 MB hero film, Webflow round f5, 2026-12-23).
// noteUnreadMedia notes it as a slice of nothing and wholeFiles fetches the file itself; a file that cannot be
// fetched leaves no note behind; a readable answer and a stream's piece are never noted.
// Usage: node test-video-unread-media.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { wholeFiles, noteUnreadMedia } from './video.mjs';

const hash = (u) => crypto.createHash('sha1').update(u).digest('hex').slice(0, 16);
const whole = Buffer.alloc(400000, 7);
let gone = false;
const srv = http.createServer((q, r) => {
  if (q.url === '/gone.mp4' && gone) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': 'video/mp4', 'content-length': whole.length }); r.end(whole);
}).listen(0);
await new Promise((o) => srv.once('listening', o));
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'unread-')); fs.mkdirSync(path.join(out, 'raw'));
const u = `http://127.0.0.1:${srv.address().port}`;
const manifest = { [`${u}/had.mp4`]: { status: 200, ct: 'video/mp4', file: 'had', size: 5, type: 'media' } };

// What capture's recorder passes when the browser refuses the bytes.
const film = { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': `bytes 0-${whole.length - 1}/${whole.length}` }, type: 'media' };
assert.equal(noteUnreadMedia(out, manifest, `${u}/hero.mp4`, film, hash), true, 'a film file is noted');
assert.equal(manifest[`${u}/hero.mp4`].partial, whole.length);
assert.equal(noteUnreadMedia(out, manifest, `${u}/gone.mp4`, { status: 200, headers: { 'content-type': 'video/mp4' }, type: 'media' }, hash), true, 'one of unknown size is noted too');
assert.equal(noteUnreadMedia(out, manifest, `${u}/had.mp4`, film, hash), false, 'a file already saved is left alone');
assert.equal(noteUnreadMedia(out, manifest, `${u}/app.js`, { status: 200, headers: { 'content-type': 'text/javascript' }, type: 'script' }, hash), false, 'not a film or sound file');
assert.equal(noteUnreadMedia(out, manifest, `${u}/seg1.ts`, { status: 200, headers: { 'content-type': 'video/mp2t' }, type: 'media' }, hash), false, 'a piece of a stream is not noted');
assert.equal(noteUnreadMedia(out, manifest, `${u}/x.mp4`, { status: 404, headers: { 'content-type': 'video/mp4' }, type: 'media' }, hash), false, 'an answer that is not the file');

gone = true;
const b = await launch(), ctx = await b.newContext();
const report = await wholeFiles(out, manifest, ctx.request);
const m = manifest[`${u}/hero.mp4`];
assert.deepEqual({ status: m.status, size: m.size, partial: m.partial, unread: m.unread }, { status: 200, size: whole.length, partial: undefined, unread: undefined }, `fetched whole (${JSON.stringify(report)})`);
assert.equal(fs.readFileSync(path.join(out, 'raw', m.file)).length, whole.length);
assert.equal(manifest[`${u}/gone.mp4`], undefined, 'a file that could not be fetched leaves no note');
assert.equal(fs.existsSync(path.join(out, 'raw', hash(`${u}/gone.mp4`))), false);
assert.equal(manifest[`${u}/had.mp4`].size, 5);
await b.close(); srv.close(); fs.rmSync(out, { recursive: true, force: true });
console.log('video-unread-media: ok');
process.exit(0);
