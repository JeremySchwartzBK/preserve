// A third-party frame is saved as a still picture in every copy, so what moves inside it on the live page is no sign
// of a miss: the name of an episode sliding along a Spotify player was "a part that moves by itself on the live page
// and stays still", the one such part on Branchspace's phone page, in four rounds running (Webflow held-back set,
// 2026-12-26). The squares such a still reaches into are not held; a part of the page itself that stopped moving is.
// Usage: node test-motion-frozen-frame.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { probeMotion } from './check.mjs';
import { serve, heldStill } from './gate.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-motion-frame-'));
const inner = '<!doctype html><style>body{margin:0;background:#222;overflow:hidden}@keyframes g{to{transform:translateX(-600px)}}p{margin:60px 0;font:bold 60px sans-serif;color:#fff;white-space:nowrap;animation:g 1.3s linear infinite}</style><p>An episode with a long name that slides along its player, over and over again</p>';
const still = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="200"><rect width="900" height="200" fill="#222"/><rect x="40" y="60" width="500" height="60" fill="#fff"/></svg>');
const page = (live) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:#eee}section{height:900px;position:relative}
@keyframes s{to{transform:translateX(300px)}}.m{position:absolute;top:300px;left:100px;width:300px;height:200px;background:repeating-linear-gradient(90deg,#222 0 6px,#fff 6px 12px)}
.go{animation:s .9s linear infinite alternate}iframe,img{position:absolute;top:300px;left:150px;width:900px;height:200px;border:0}</style>
<section>${live ? `<iframe srcdoc="${inner.replace(/"/g, '&quot;')}"></iframe>` : `<img class="preserve-embed-still" data-preserve-replica="1" src="${still}">`}</section>
<section><div class="m${live ? ' go' : ''}"></div></section>`;
for (const [name, m] of [['live', 1], ['copy', 0]]) { fs.mkdirSync(path.join(root, name), { recursive: true }); fs.writeFileSync(path.join(root, name, 'desktop.html'), page(m)); }
const srv = await serve(root), browser = await launch();
try {
  const at = (n) => `http://127.0.0.1:${srv.address().port}/${n}/desktop`;
  const live = await probeMotion(browser, at('live'), 'desktop'), copy = await probeMotion(browser, at('copy'), 'desktop', { isCopy: true });
  const held = heldStill(live, copy).map(([, m]) => m.at.pageY);
  assert.ok(held.length >= 1 && held.every((y) => y > 900), 'only the part of the page that stopped moving is held, not the frame saved as a still: ' + JSON.stringify(held));
  process.env.PRESERVE_OFF = 'frozenFrameMoves';
  const old = heldStill(live, copy).map(([, m]) => m.at.pageY);
  assert.ok(old.some((y) => y < 900), 'with the switch off the frame is held: ' + JSON.stringify(old));
} finally { await browser.close(); srv.close(); fs.rmSync(root, { recursive: true, force: true }); }
console.log('ok: what moves inside a frame the copy keeps as a still picture is not held');
