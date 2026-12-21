// A finding that a spot plays by itself on the live page and stays still in the copy is only counted as fixed when the
// copy's spot is seen changing by itself afterwards. A fix that only made a still picture match was kept, with the
// slideshow as still as before (spot check 3, 2026-12-17, gap row 246). The model is a script of tool calls; made-up pages.
// Usage: node test-fix-pins-moves.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fixPins } from './fix-pins.mjs';

const pg = (h, moves) => `<!doctype html><html><head><style>body{margin:0}#blk{height:${h}px;background:#eee;overflow:hidden;position:relative}#s{position:absolute;top:0;left:0;width:300px;height:100%;background:#123}</style></head><body><div style="height:200px"></div><div id="blk" data-block-id="b2"><div id="s"></div></div><div style="height:900px"></div>${moves ? `<script>${MOVE}</script>` : ''}</body></html>`;
const MOVE = "var x=0;setInterval(function(){x=(x+137)%900;document.getElementById('s').style.left=x+'px'},250)";
const live = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(pg(260, true)); }).listen(0, '127.0.0.1');
await new Promise((r) => live.once('listening', r));
const liveUrl = `http://127.0.0.1:${live.address().port}/`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fixmoves-'));
function fake(script) { let i = 0; return { beta: { messages: { create: async () => { const calls = script[i++] || [{ name: 'finish', input: { matches: false, summary: 'script ended' } }];
  return { stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 }, content: calls.map((c, k) => ({ type: 'tool_use', id: `t${i}_${k}`, name: c.name, input: c.input })) }; } } } }; }
process.env.PRESERVE_AI = 'on'; process.env.PRESERVE_FIX = 'on'; process.env.ANTHROPIC_API_KEY = 'test';
const run = async (name, pin, adds) => {
  const copy = path.join(tmp, name); fs.mkdirSync(copy);
  for (const f of ['desktop.html', 'mobile.html']) fs.writeFileSync(path.join(copy, f), pg(120, false));
  const [r] = await fixPins([{ block_id: 'b2', layout: 'desktop', at: '2026-12-18T00:00:00Z', ...pin }], { liveUrl, copyDir: copy, dir: path.join(tmp, 'w-' + name), client: fake([[{ name: 'add_code', input: { file: 'desktop.html', ...adds } }], [{ name: 'finish', input: { matches: true, summary: name } }]]) });
  return r;
};
try {
  const size = { css: '#blk{height:260px!important}' };
  // The right size but nothing moves: not a fix for "stays still".
  const a = await run('still', { body: 'the slideshow stays still', code: 'gallery-does-not-autoplay' }, size);
  assert.ok(!a.fix && !a.fixed?.kept, 'a still spot is not kept: ' + JSON.stringify(a.fixed));
  assert.match(a.fixed.why, /does not change by itself/, a.fixed.why);
  // The same fix with the motion brought back is kept.
  const b = await run('moving', { body: 'the slideshow stays still', code: 'gallery-does-not-autoplay' }, { ...size, js: MOVE });
  assert.ok(b.fix && b.fixed?.kept, 'a spot that plays again is kept: ' + JSON.stringify(b.fixed));
  // A finding of another kind is judged as before: the size fix alone is kept.
  const c = await run('other', { body: 'box too short', code: 'part-size-differs' }, size);
  assert.ok(c.fix && c.fixed?.kept, 'other findings need no motion: ' + JSON.stringify(c.fixed));
  console.log('fix pins moves: ok');
} finally { live.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(0);
