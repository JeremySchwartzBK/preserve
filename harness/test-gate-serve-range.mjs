// The check's file server answers a request for part of a file with that part, as the viewer's storage does. A film
// asks for its next stretch once it has played what it holds; with whole files only, The Landmark Project's looping
// film stopped after its first seconds during the check and read as frozen (2026-12-13). Usage: node test-gate-serve-range.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-range-'));
fs.mkdirSync(path.join(root, 'a'));
fs.writeFileSync(path.join(root, 'a', 'film.mp4'), Buffer.from('0123456789'));
fs.writeFileSync(path.join(root, 'desktop.html'), '<!doctype html><p>page</p>');
const srv = await serve(root), at = `http://127.0.0.1:${srv.address().port}`;
try {
  const whole = await fetch(at + '/a/film.mp4');
  assert.equal(whole.status, 200); assert.equal(whole.headers.get('accept-ranges'), 'bytes'); assert.equal(whole.headers.get('content-length'), '10');
  assert.equal(await whole.text(), '0123456789');
  const part = await fetch(at + '/a/film.mp4', { headers: { range: 'bytes=2-5' } });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 2-5/10'); assert.equal(await part.text(), '2345');
  const rest = await fetch(at + '/a/film.mp4', { headers: { range: 'bytes=7-' } });
  assert.equal(rest.status, 206); assert.equal(await rest.text(), '789');
  const tail = await fetch(at + '/a/film.mp4', { headers: { range: 'bytes=-3' } });
  assert.equal(await tail.text(), '789');
  assert.equal((await fetch(at + '/a/film.mp4', { headers: { range: 'bytes=50-' } })).status, 416);
  const page = await fetch(at + '/desktop', { headers: { range: 'bytes=0-3' } });
  assert.equal(page.status, 200, 'a page always goes out whole');
} finally { srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: the check\'s server answers part requests');
