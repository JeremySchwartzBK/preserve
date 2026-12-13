// A size the capture never fetched is served from the same picture at another size, never from another picture that
// only shares the address: "/_next/image?url=<picture>&w=<width>" serves every picture of a Next.js site, and ramp.com's
// phone page showed one bill list in five panels (2026-12-12). Squarespace's "?format=750w" sizes still stand in for
// each other. Usage: node test-server-query-pick.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { startServer } from './server.mjs';
import { serverVariants } from './build.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvpick-'));
fs.mkdirSync(path.join(dir, 'raw'));
const pic = (background) => sharp({ create: { width: 640, height: 400, channels: 3, background } }).png().toBuffer();
for (const [f, c] of [['red', '#f00'], ['green', '#0f0'], ['blue', '#00f']]) fs.writeFileSync(path.join(dir, 'raw', f), await pic(c));
const e = (file) => ({ status: 200, ct: 'image/png', file, size: fs.statSync(path.join(dir, 'raw', file)).size, type: 'image' });
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({
  'https://example.com/_next/image?url=https%3A%2F%2Fcdn.example%2Fa&w=640&q=75': e('red'),
  'https://example.com/_next/image?url=https%3A%2F%2Fcdn.example%2Fb&w=640&q=75': e('green'),
  'https://images.squarespace-cdn.com/content/v1/1/a/p.png?format=750w': e('blue'),
}));
fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://example.com/', finalUrl: 'https://example.com/' }));
const srv = await startServer(dir, 0, serverVariants());
const get = (p) => fetch(`http://127.0.0.1:${srv.port}/frozen-opt/x/${p}`, { headers: { accept: 'image/webp,image/*,*/*;q=0.8' } });
const colour = async (r) => { const { data } = await sharp(Buffer.from(await r.arrayBuffer())).raw().toBuffer({ resolveWithObject: true }); return [data[0] > 128, data[1] > 128, data[2] > 128].map(Number).join(''); };
const a = await get('example.com/_next/image?url=https%3A%2F%2Fcdn.example%2Fa&w=256&q=75');
assert.equal(a.status, 200, 'another width of a saved picture is served'); assert.equal(await colour(a), '100', 'from that picture');
const b = await get('example.com/_next/image?url=https%3A%2F%2Fcdn.example%2Fb&w=1080&q=75');
assert.equal(b.status, 200); assert.equal(await colour(b), '010', 'each picture from its own file');
const c = await get('example.com/_next/image?url=https%3A%2F%2Fcdn.example%2Fc&w=256&q=75');
assert.notEqual(c.status, 200, 'a picture that was never saved is not served from another one');
const s = await get('images.squarespace-cdn.com/content/v1/1/a/p.png?format=300w');
assert.equal(s.status, 200, 'sizes named in the query still stand in for each other'); assert.equal(await colour(s), '001');
srv.server.close();
console.log('server-query-pick: ok');
process.exit(0);
