// A loader that picks a lighter film on a phone (data-src-lite) and empties each film once it leaves the window: the
// emptied-film rule gave it back its data-src, the full film, too large to fetch whole, so Boom Supersonic's phone story
// films stood empty and still in the copy (custom-built sites, round 11, 2026-12-26). The address the browser played
// wins (capture.mjs fillEmptiedVideos, PRESERVE_OFF=playedAddressFirst). No capture run: the rule alone, in a page.
// Usage: node test-capture-emptied-played.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { fillEmptiedVideos } from './capture.mjs';

const browser = await launch();
try {
  const run = async (playedFirst) => {
    const p = await browser.newPage();
    await p.setContent('<video id="s" muted playsinline data-src="https://x.test/story/04.mp4" data-src-lite="https://x.test/story/04-lite.mp4"></video><video id="t" muted data-src="https://x.test/t.mp4"></video>');
    await p.evaluate(() => { const v = document.getElementById('s'); window.__pvPlayedSrc = new Map([['https://x.test/story/04-lite.mp4', [v]]]); });
    const out = await p.evaluate(fillEmptiedVideos, [true, playedFirst]);
    const src = await p.evaluate(() => [document.getElementById('s').getAttribute('src'), document.getElementById('t').getAttribute('src')]);
    await p.close(); return { out, src };
  };
  const on = await run(true);
  assert.equal(on.src[0], 'https://x.test/story/04-lite.mp4', 'the film gets the address it played');
  assert.equal(on.src[1], 'https://x.test/t.mp4', 'one never played keeps its data-src');
  assert.ok(on.out.includes('https://x.test/story/04-lite.mp4'), 'and the played address is the one fetched: ' + JSON.stringify(on.out));
  const off = await run(false);
  assert.equal(off.src[0], 'https://x.test/story/04.mp4', 'switched off, data-src as before');
  console.log('capture emptied played: ok');
} finally { await browser.close(); }
