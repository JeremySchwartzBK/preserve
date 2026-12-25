// "Something follows the mouse" is told by the part itself, not by its place in the page's list of parts
// (behavior.mjs probeBehavior, "followersBySelf"). A page that adds a part between the check's two looks shifts every
// later place by one, and a part that happens to sit as far from its neighbour in the list as the mouse moved read as
// following it: SoccerMaxx's live page did, its copy did not, and nothing follows the mouse on either (2026-12-25).
// The made-up page adds a part each time the pointer crosses to the right, with two small boxes placed just so. Rule off:
// fooled as before. A real follower is still found.
// Usage: node test-behavior-followers-self.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

const page = (cursor) => `<!doctype html><title>Home</title><style>body{margin:0}.b{position:absolute;width:60px;height:60px;background:#888}
#cur{position:fixed;left:0;top:0;width:40px;height:40px;background:#123;pointer-events:none}</style>
<div id="top"></div><div class="b" id="a"></div><div class="b" id="b" style="left:68px;top:130px"></div><div style="height:1500px"></div>
<script>var a=document.getElementById('a'),vw=innerWidth,vh=innerHeight;a.style.left=(68+Math.round(vw*0.3))+'px';a.style.top=(130+Math.round(vh*0.3))+'px';
var n=1;addEventListener('mousemove',function(e){${cursor ? "var c=document.getElementById('cur');c.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)';" : ''}
var right=e.clientX>vw*0.45;if(right&&!n)document.body.insertBefore(document.createElement('i'),document.getElementById('top'));n=right?1:0});</script>${cursor ? '<div id="cur"></div>' : ''}`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(q.url.includes('cursor'))); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const base = `http://127.0.0.1:${srv.address().port}`;
const run = async (path, off) => {
  if (off) process.env.PRESERVE_OFF = 'followersBySelf'; else delete process.env.PRESERVE_OFF;
  const { probeBehavior } = await import('./behavior.mjs');
  const b = await launch();
  try { return (await probeBehavior(b, base + path, 'desktop')).followers; } finally { await b.close(); delete process.env.PRESERVE_OFF; }
};
try {
  assert.equal(await run('/plain'), 0, 'a part added between the looks does not make a follower');
  assert.equal(await run('/cursor'), 1, 'a real follower is still found');
  assert.ok(await run('/plain', true) >= 1, 'with the rule off the shifted place reads as a follower, as before');
  console.log('ok: followers are told by the part itself');
} finally { srv.close(); }
process.exit(0);
