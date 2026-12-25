// A site that limits how often it answers gave one of the quality check's looks at the live page its "429 Too Many
// Requests" page, and the check held a copy that was right for differing from it (the prover's ship check,
// 2026-12-25, gap row 293). The check's looks now wait and ask again, as capture does. A made-up site that answers
// 429 twice (or 503 once) before the page.
// Usage: node test-check-live-busy.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch, gotoSteady } from './lib.mjs';

let left = 0, code = 429, hits = 0;
const srv = http.createServer((q, r) => { if (q.url !== '/') { r.writeHead(204); r.end(); return; } hits++; if (left > 0) { left--; r.writeHead(code, { 'content-type': 'text/html' }); r.end(`<h1>${code} busy</h1>`); return; } r.writeHead(200, { 'content-type': 'text/html' }); r.end('<h1 id="ok">The site</h1>'); });
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const url = `http://127.0.0.1:${srv.address().port}/`;
const was = { w: process.env.PRESERVE_ERROR_WAITS, o: process.env.PRESERVE_OFF };
process.env.PRESERVE_ERROR_WAITS = '150,150,150';
const browser = await launch();
try {
  const page = await browser.newPage();
  const shows = () => page.evaluate(() => !!document.getElementById('ok'));
  left = 2; code = 429; hits = 0; delete process.env.PRESERVE_OFF;
  let r = await gotoSteady(page, url, { waitUntil: 'load', timeout: 30000 });
  assert.ok(r.status() === 200 && (await shows()) && hits === 3, `429 twice, then the page: asked again until the site answered (status ${r.status()}, ${hits} asks)`);
  left = 1; code = 503; hits = 0;
  r = await gotoSteady(page, url, { waitUntil: 'load', timeout: 30000 });
  assert.ok(r.status() === 200 && (await shows()) && hits === 2, `503 once, then the page (status ${r.status()}, ${hits} asks)`);
  left = 0; hits = 0;
  r = await gotoSteady(page, url, { waitUntil: 'load', timeout: 30000 });
  assert.ok(r.status() === 200 && hits === 1, `a site that answers is asked once (${hits} asks)`);
  left = 9; code = 429; hits = 0;
  r = await gotoSteady(page, url, { waitUntil: 'load', timeout: 30000 });
  assert.ok(r.status() === 429 && hits === 4, `a site that stays busy is asked three more times and no more (${hits} asks)`);
  left = 2; code = 429; hits = 0; process.env.PRESERVE_OFF = 'liveErrorReload';
  r = await gotoSteady(page, url, { waitUntil: 'load', timeout: 30000 });
  assert.ok(r.status() === 429 && !(await shows()) && hits === 1, `with the rule off the error page is what the check sees (the miss): status ${r.status()}`);
  console.log('check live busy: ok');
} finally {
  await browser.close(); srv.close();
  if (was.w == null) delete process.env.PRESERVE_ERROR_WAITS; else process.env.PRESERVE_ERROR_WAITS = was.w;
  if (was.o == null) delete process.env.PRESERVE_OFF; else process.env.PRESERVE_OFF = was.o;
}
