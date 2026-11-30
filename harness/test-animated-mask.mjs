// Animated pictures are left out of picture comparisons like videos: which frame a photo catches depends on when it
// loaded (Gucha Gucha's moving hero, 58-site run m7, 2026-11-30). Usage: node test-animated-mask.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, ANIMATED_IMAGE_RECTS } from './lib.mjs';
const gif = { '/moving.gif': 'R0lGODlhKAAoAIEAAP8AAAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAKAAoAAAIQwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzgJBgQAIfkEARQAAQAsAAAAACgAKACBAAD/AAAAAAAAAAAACEMAAQgcSLCgwYMIEypcyLChw4cQI0qcSLGixYsYM2rcyLGjx48gQ4ocSbKkyZMoU6pcybKly5cwY8qcSbOmzZs4CQYEACH5BAEUAAEALAAAAAAoACgAgQD/AAAAAAAAAAAAAAhDAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmTKFOqXMmypcuXMGPKnEmzps2bOAkGBAA7', '/still.gif': 'R0lGODdhKAAoAIEAAP8AAAAAAAAAAAAAACwAAAAAKAAoAEAIQwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmzgJBgQAOw==' };
const page = '<!doctype html><body style="margin:0"><img src="moving.gif" width="200" height="100" style="display:block"><img src="still.gif" width="200" height="100" style="display:block"><img src="moving.gif" width="10" height="10"></body>';
const srv = http.createServer((q, r) => { if (gif[q.url]) { r.writeHead(200, { 'content-type': 'image/gif' }); r.end(Buffer.from(gif[q.url], 'base64')); } else { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page); } }).listen(0);
const b = await launch();
const p = await b.newPage();
await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
const rects = await p.evaluate(ANIMATED_IMAGE_RECTS);
assert.deepEqual(rects, [{ x: 0, y: 0, w: 200, h: 100 }], 'only the animated picture big enough to matter');
await b.close(); srv.close();
console.log('animated-mask: ok');
