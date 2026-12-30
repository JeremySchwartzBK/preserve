// A YouTube or Vimeo block whose player didn't draw in our browser gets the provider's own still, cut to the block's
// shape, with our play button (embed-still.mjs, export-static.mjs embedStills; gap row 130: Rightway black, CAOA empty).
// Usage: node test-embed-still.mjs
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { providerStill, blankShot, playerAddress, MUSIC_PLAYER } from './embed-still.mjs';
const red = await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#c03020' } }).jpeg().toBuffer();
const asked = [];
const resp = (ok, body, json) => ({ ok: () => ok, body: async () => body, json: async () => json });
const heads = [];
const request = { get: async (u, o) => { asked.push(u); heads.push(o?.headers?.referer || ''); if (u.includes('maxresdefault')) return resp(false); if (u.includes('i.ytimg.com')) return resp(true, red);
  if (u.includes('vimeo.com/api/oembed')) return resp(true, null, { thumbnail_url: 'https://i.vimeocdn.com/video/1.jpg' }); if (u.includes('vimeocdn')) return resp(true, red); return resp(false); } };
const yt = await providerStill(request, '{"p":"youtube","id":"Gb2DyjTeJ_M"}', 1267.4, 716);
assert.deepEqual(asked.slice(0, 2), ['https://i.ytimg.com/vi/Gb2DyjTeJ_M/maxresdefault.jpg', 'https://i.ytimg.com/vi/Gb2DyjTeJ_M/sddefault.jpg'], 'falls back to the next size');
const m = await sharp(yt).metadata(); assert.deepEqual([m.format, m.width, m.height], ['webp', 1267, 716], 'cut to the block');
const px = async (buf, x, y) => [...(await sharp(buf).extract({ left: x, top: y, width: 1, height: 1 }).raw().toBuffer())];
const [r, g] = await px(yt, 10, 10); assert.ok(r > 150 && g < 90, 'the still itself');
const c = await px(yt, 640, 358); assert.ok(c[0] > 200 && c[1] > 200, 'a white play triangle in the middle');
// A film that cannot be started in the copy (its player refuses other addresses) gets the still without the button.
const np = await providerStill(request, '{"p":"youtube","id":"Gb2DyjTeJ_M"}', 1267.4, 716, { play: false });
const c2 = await px(np, 640, 358); assert.ok(c2[0] > 150 && c2[1] < 90, 'no play button when it cannot be played');
await providerStill(request, { p: 'vimeo', id: '77' }, 494, 279, { play: false, referer: 'https://site.example/' });
assert.equal(heads[asked.findIndex((u) => u.includes('oembed') && u.includes('%2F77'))], 'https://site.example/', 'Vimeo is asked on the page\'s behalf');
const vm = await providerStill(request, { p: 'vimeo', id: '123' }, 494, 279);
assert.equal((await sharp(vm).metadata()).width, 494);
assert.equal(await providerStill(request, '{"p":"youtube","id":"x"}', 0, 0), null, 'no size, no still');
assert.equal(await providerStill({ get: async () => resp(false) }, '{"p":"youtube","id":"x"}', 300, 200), null, 'no still from the provider');
// Rightway's black shot (a few light pixels from a spinner) counts as nothing drawn; a real picture does not.
assert.ok(blankShot({ min: 0, max: 255, mean: 0.56, stdev: 11.85 }));
assert.ok(!blankShot({ min: 0, max: 255, mean: 96, stdev: 60 }));
// A music player is photographed from its own address, and only a music player (Little Amps' Spotify list, 2026-12-30).
assert.equal(playerAddress('/frozen-opt/x/open.spotify.com/embed/playlist/03Tw?si=1', 'frozen-opt'), 'https://open.spotify.com/embed/playlist/03Tw?si=1');
for (const u of ['/frozen-opt/x/open.spotify.com/user/x', '/frozen-opt/x/player.vimeo.com/video/1', '/embed/playlist/1']) assert.equal(playerAddress(u, 'frozen-opt'), null, u);
assert.ok(MUSIC_PLAYER.test('https://w.soundcloud.com/player/?url=x') && MUSIC_PLAYER.test('http://localhost:80/frozen-opt/x/open.spotify.com/embed/track/1') && !MUSIC_PLAYER.test('https://a.example/?u=https://open.spotify.com/embed/1'));
console.log('embed still: ok');
