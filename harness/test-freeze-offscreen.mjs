// Freezing animated pictures on their first frame never waits on a picture the page hasn't loaded: a moving picture
// marked to load only when scrolled near, out of view, never finishes decoding, and hello-world-kosa's copy held the
// size check until the 45-minute cap ended the job, twice (2026-12-04). Usage: node test-freeze-offscreen.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, FREEZE_ANIMATED_IMAGES } from './lib.mjs';
const gif = { '/moving.gif': 'R0lGODlhKAAoAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAKAAoAAAIQwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzgJBgQAIfkEARQAAQAsAAAAACgAKACBAAD/AAAAAAAAAAAACEMAAQgcSLCgwYMIEypcyLChw4cQI0qcSLGixYsYM2rcyLGjx48gQ4ocSbKkyZMoU6pcybKly5cwY8qcSbOmzZs4CQYEACH5BAEUAAEALAAAAAAoACgAgQD/AAAAAAAAAAAAAAhDAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmTKFOqXMmypcuXMGPKnEmzps2bOAkGBAA7', '/still.gif': 'R0lGODdhKAAoAIEAAP8AAAAAAAAAAAAAACwAAAAAKAAoAEAIQwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzgJBgQAOw==' };
const page = '<!doctype html><body style="margin:0"><img src="moving.gif" width="200" height="100" style="display:block"><div style="height:30000px"></div><img src="moving.gif" loading="lazy" width="200" height="100"></body>';
const srv = http.createServer((q, r) => { if (gif[q.url]) { r.writeHead(200, { 'content-type': 'image/gif' }); r.end(Buffer.from(gif[q.url], 'base64')); } else { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); } }).listen(0);
const b = await launch();
const p = await b.newPage();
await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
const t = Date.now();
const n = await Promise.race([p.evaluate(FREEZE_ANIMATED_IMAGES), new Promise((r) => setTimeout(() => r('hung'), 30000))]);
assert.notEqual(n, 'hung', 'freezing pictures finishes although one is waiting to be scrolled to');
assert.ok(Date.now() - t < 20000, `took ${Date.now() - t} ms`);
assert.ok(n >= 1, 'the picture in view is still frozen');
await b.close(); srv.close();
console.log('freeze-offscreen: ok');
process.exit(0);
