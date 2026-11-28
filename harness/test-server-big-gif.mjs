// An animated picture too big for sharp to turn into WebP (more pixels over its frames than it will read) is not lost:
// the copy showed an empty box in its place (server.mjs resized; guchagucha's intro GIF, yarza twins' project GIFs,
// 2026-11-28). The size the site served nearest above the one asked for is used instead (as WebP when it can be), and
// with no other size, the picture as it is. Usage: node test-server-big-gif.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { startServer } from './server.mjs';
import { serverVariants } from './build.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvbiggif-'));
fs.mkdirSync(path.join(dir, 'raw'));
const big = await sharp({ create: { width: 17000, height: 17000, channels: 3, background: '#c33' }, limitInputPixels: false }).gif().toBuffer();
await assert.rejects(sharp(big, { animated: true }).webp().toBuffer(), /pixel limit/, 'the picture is past what sharp reads');
const small = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#3c3' } }).gif().toBuffer();
const big750 = await sharp({ create: { width: 750, height: 750, channels: 3, background: '#c33' } }).gif().toBuffer();
fs.writeFileSync(path.join(dir, 'raw', 'big'), big);
fs.writeFileSync(path.join(dir, 'raw', 'big750'), big750);
fs.writeFileSync(path.join(dir, 'raw', 'only'), big);
fs.writeFileSync(path.join(dir, 'raw', 'small'), small);
const u = 'https://images.squarespace-cdn.com/content/v1/1/a/';
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
  [`orig:${u}big.gif`]: { status: 200, ct: 'image/gif', file: 'big', size: big.length, type: 'image-original' },
  [`${u}big.gif?format=750w`]: { status: 200, ct: 'image/gif', file: 'big750', size: big750.length, type: 'image' },
  [`orig:${u}only.gif`]: { status: 200, ct: 'image/gif', file: 'only', size: big.length, type: 'image-original' },
  [`orig:${u}small.gif`]: { status: 200, ct: 'image/gif', file: 'small', size: small.length, type: 'image-original' },
}));
fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://example.com/', finalUrl: 'https://example.com/' }));
const srv = await startServer(dir, 0, serverVariants());
const get = (f, w = 750) => fetch(`http://127.0.0.1:${srv.port}/frozen-opt/x/images.squarespace-cdn.com/content/v1/1/a/${f}?format=${w}w`, { headers: { accept: 'image/webp,image/*,*/*;q=0.8' } });
for (const w of [500, 750, 1500]) {
  const r = await get('big.gif', w);
  assert.equal(r.status, 200, `${w}: the big picture is served`);
  assert.equal(r.headers.get('content-type'), 'image/webp', `${w}: from the size the site served, made WebP`);
  const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
  assert.equal(m.width, Math.min(w, 750), `${w}: at the size asked for, or the largest there is`);
}
const r1 = await get('only.gif');
assert.equal(r1.status, 200, 'with no other size, the big picture is served');
assert.equal(r1.headers.get('content-type'), 'image/gif', 'as it is');
assert.equal(Buffer.from(await r1.arrayBuffer()).length, big.length);
const r2 = await get('small.gif');
assert.equal(r2.status, 200);
assert.equal(r2.headers.get('content-type'), 'image/webp', 'a usual picture is still made smaller as WebP');
srv.server.close();
console.log('server-big-gif: ok');
process.exit(0);
