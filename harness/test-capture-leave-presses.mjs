// A page whose own router takes it elsewhere when one of its controls is pressed, and that our presses cannot bring
// back, is made once more without that press (capture.mjs, PRESERVE_OFF=leftSkipPress): it was saved "as it was",
// another page in place of the submitted one (Anduril's phone copy was its newsroom; custom-built sites, round 7,
// 2026-12-24), and then, made without any presses, it lost its menu (round 8). Here a button moves the page on twice
// in its history, so a step back still leaves it away; a second button opens a panel, and is kept. Where the press
// is not known, or three have led away, the layout is made without presses (PRESERVE_OFF=leftRedoNoPress).
// Other platforms only. Usage: node test-capture-leave-presses.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'any';
const { capture } = await import('./capture.mjs');

const HOME = `<!doctype html><title>Home</title><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif}button{margin:40px;padding:12px 20px}main{padding:20px}</style>
<main id="m"><h1>Home page</h1><p>Our work.</p><button id="go" aria-label="All articles">All articles</button><button id="mn" aria-expanded="false">Menu</button><div id="pn" style="display:none;padding:30px;background:#036;color:#fff">Panel links</div></main>
<script>document.getElementById('go').addEventListener('click',function(){history.pushState({},'','/news/all');history.pushState({},'','/news');document.title='Newsroom';document.getElementById('m').innerHTML='<h1>Newsroom</h1>'+'<p>Story</p>'.repeat(30)});document.getElementById('mn').addEventListener('click',function(){var p=document.getElementById('pn'),o=p.style.display==='none';p.style.display=o?'block':'none';this.setAttribute('aria-expanded',String(o))})</script>`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(HOME); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const run = async () => { const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pvleavep-')); const { info } = await capture(`http://127.0.0.1:${srv.address().port}/`, out); return { out, info }; };
try {
  const { out, info } = await run();
  const went = info.errors.filter((e) => /went to/.test(e));
  if (!went.length) { console.log('capture-leave-presses: the press never led away here; nothing to test', JSON.stringify(info.interactions)); process.exit(1); }
  for (const l of ['desktop', 'mobile']) if (went.some((e) => e.startsWith(l + ':'))) {
    assert.match(fs.readFileSync(path.join(out, `rendered-${l}.html`), 'utf8'), /<title>Home<\/title>/, `${l} saved as the submitted page: ` + JSON.stringify(went));
    assert.ok(info.errors.some((e) => e.startsWith(l + ':') && /captured again without that press/.test(e)), `${l}: the run notes it: ` + JSON.stringify(went));
    assert.ok(!info.errors.some((e) => e.startsWith(l + ':') && /without presses/.test(e)), `${l}: not made without presses: ` + JSON.stringify(went));
    const ia = info.interactions[l];
    assert.ok(!ia.error && ia.skippedLeft === 1 && ia.kept >= 1, `${l}: the other press is kept (${JSON.stringify({ error: ia.error, skipped: ia.skippedLeft, kept: ia.kept })})`);
  }
  // (The run with the switch off, which saves the other page, is left out here: a whole capture takes about four
  // minutes in CI, and CI's parts are near their time limit. Run it by hand with PRESERVE_OFF=leftSkipPress,leftRedoNoPress.)
  console.log('capture-leave-presses: ok');
} finally { srv.close(); }
process.exit(0);
