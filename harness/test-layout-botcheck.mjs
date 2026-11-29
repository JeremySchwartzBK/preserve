// A widget whose host's bot check stops our browser shows a "verify your browser" page in its frame on the live page;
// that's not the widget drawing, and the copy keeps the real one, so no frame reads as missing (layout.mjs framesDrawn;
// Colorize's sign-up form behind Vercel's Security Checkpoint, Nov 29 showcase re-run). A real widget still counts.
// Usage: node test-layout-botcheck.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { probeLayout, compareLayout } from './layout.mjs';

const frame = (words) => `<iframe style="width:800px;height:600px;border:0" srcdoc="${`<body style='font:20px sans-serif;background:#fff;color:#111'><h1>${words}</h1><p>Code 21</p></body>`.replace(/"/g, '&quot;')}"></iframe>`;
const page = (inner) => `<!doctype html><title>Home</title><style>body{margin:0;background:#c9a}</style>
<section data-section-id="s1"><div id="block-form" class="sqs-block" style="width:820px;height:640px">${inner}</div><div id="block-map" class="sqs-block" style="width:820px;height:640px">${frame('Our studio map')}</div></section>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url.includes('copy') ? page('<form><input placeholder="Email"><button>Sign up</button></form>') : page(frame('Failed to verify your browser · Vercel Security Checkpoint'))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}`;
const live = await probeLayout(b, `${u}/live`), copy = await probeLayout(b, `${u}/copy-a`, { isCopy: true });
const copy2 = await probeLayout(b, `${u}/copy-b`, { isCopy: true });
await b.close(); srv.close();
assert.equal(live.blocks['block-form']?.frames?.[0]?.drawn, false, `the bot check page isn't the widget drawing (${JSON.stringify(live.blocks['block-form'])} ${live.error || ''})`);
assert.equal(live.blocks['block-map']?.frames?.[0]?.drawn, true, 'a real widget is');
assert.deepEqual(compareLayout(live, copy)['frame-missing'], [], 'no frame reads as missing');
// The copy without the real widget (its frame dropped) is still caught.
const lost = { ...copy2, blocks: { ...copy2.blocks, 'block-map': { ...copy2.blocks['block-map'], frames: [] } } };
assert.equal(compareLayout(live, lost)['frame-missing'].length, 1, 'a lost real widget is still caught');
console.log('layout-botcheck: ok');
process.exit(0);
