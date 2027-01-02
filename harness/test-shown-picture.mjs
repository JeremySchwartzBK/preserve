// A picture drawn from its list of sizes, whose plain address was never fetched, is shown from the file that was on
// screen at capture, and sizes we have no file for are left out of its list (shown-picture.mjs). Element Matcha's
// first Instagram picture came out empty in the copy (first Shopify round, 2026-12-09).
// Usage: node test-shown-picture.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { sizesAhead, sizesWithFiles, webAddress, useShownPictures, srcsetParts, dropSidewaysSizes, lyingOnItsSide } from './shown-picture.mjs';

const have = new Set(['/x/p-640.webp', '/x/q-320.webp', '/x/q-640.webp', '/x/r.jpg']);
const saved = async (u) => have.has(u);
const $ = cheerio.load(`<body>
<img id="p" src="/x/p-320.webp" srcset="/x/p-320.webp 320w, /x/p-640.webp 640w, /x/p-960.webp 960w" data-preserve-current="/x/p-640.webp">
<img id="q" src="/x/q-320.webp" srcset="/x/q-320.webp 320w, /x/q-640.webp 640w" data-preserve-current="/x/q-640.webp">
<img id="r" src="/x/r.jpg" data-preserve-current="/x/r.jpg">
<img id="s" src="/x/s-320.webp" data-preserve-current="/x/s-640.webp">
</body>`);
assert.equal(await useShownPictures($, saved), 1);
assert.equal($('#p').attr('src'), '/x/p-640.webp', 'shown from the file that was on screen');
assert.equal($('#q').attr('src'), '/x/q-320.webp', 'a picture whose own file we have is left alone');
assert.equal($('#r').attr('src'), '/x/r.jpg');
assert.equal($('#s').attr('src'), '/x/s-320.webp', 'nothing to show it from: left as it was');
assert.equal(await sizesWithFiles($('#p').attr('srcset'), saved), '/x/p-640.webp 640w', 'sizes with no file are left out');
assert.equal(await sizesWithFiles($('#q').attr('srcset'), saved), '/x/q-320.webp 320w, /x/q-640.webp 640w');
assert.equal(await sizesWithFiles('/x/none.webp 1x', saved), '');
// A list written with no space after the comma (Shopify's stock theme) comes apart the same way; a comma inside an
// address stays in it.
assert.deepEqual(srcsetParts('//h/a.jpg?v=1&width=165 165w,//h/a.jpg?v=1&width=330 330w,//h/a.jpg?v=1 1500w'), ['//h/a.jpg?v=1&width=165 165w', '//h/a.jpg?v=1&width=330 330w', '//h/a.jpg?v=1 1500w']);
assert.deepEqual(srcsetParts(' /x/a.jpg 1x,\n /x/b.jpg 2x '), ['/x/a.jpg 1x', '/x/b.jpg 2x']);
assert.deepEqual(srcsetParts('/i/w_100,h_50/a.jpg 100w, /i/w_200,h_100/a.jpg 200w'), ['/i/w_100,h_50/a.jpg 100w', '/i/w_200,h_100/a.jpg 200w']);
assert.deepEqual(srcsetParts('/x/a.jpg, /x/b.jpg 2x'), ['/x/a.jpg', '/x/b.jpg 2x']);
assert.equal(await sizesWithFiles('/x/q-320.webp 320w,/x/q-640.webp 640w,/x/none.webp 900w', saved), '/x/q-320.webp 320w, /x/q-640.webp 640w');
// Sizes the capture server would answer with another size of the picture are left out where a true one is held (Letao, 2027-01-02).
{
  const all = async () => true, l = '/f/x/h.com/a.jpg?w=550 550w, /f/x/h.com/a.jpg?w=1100 1100w, /f/x/h.com/a.jpg?w=1445 1445w, /f/x/h.com/a.jpg?w=2134 2134w';
  const got = new Set(['https://h.com/a.jpg?w=1100', 'https://h.com/a.jpg?w=1445', 'https://s.com/b.jpg?w=2']), held = (u) => got.has(webAddress(u, 'f', 'https://s.com'));
  assert.equal(await sizesWithFiles(l, all, held), '/f/x/h.com/a.jpg?w=1100 1100w, /f/x/h.com/a.jpg?w=1445 1445w');
  assert.equal(await sizesWithFiles('/b.jpg?w=1 1x, /b.jpg?w=2 2x', all, held), '/b.jpg?w=2 2x', "a path of the site's own");
  assert.equal(await sizesWithFiles('/c.jpg?w=1 1x, /c.jpg?w=2 2x', all, held), '/c.jpg?w=1 1x, /c.jpg?w=2 2x', 'none held: all stay');
  assert.equal(await sizesWithFiles(l, all), l, 'without the list of what is held nothing changes');
}
// Sizes that hold the picture lying on its side (outdoorstoreborn.de, 2026-12-26): the upload carries a note that
// turns it upright, its smaller versions lost the note and were not turned. They are left out of the list.
{
  const shapes = { 'a/full.jpg': { w: 3000, h: 4000, noted: true }, 'a/s1080.jpg': { w: 1080, h: 810, noted: false }, 'a/s1600.jpg': { w: 1600, h: 1200, noted: false },
    'a/ok800.jpg': { w: 600, h: 800, noted: false }, 'a/wide.jpg': { w: 2000, h: 1000, noted: false }, 'a/wide500.jpg': { w: 500, h: 250, noted: false }, 'a/tall.jpg': { w: 1000, h: 2000, noted: false },
    'a/sq.jpg': { w: 1000, h: 1000, noted: true }, 'a/sq2.jpg': { w: 500, h: 500, noted: false } };
  const shape = async (u) => shapes[u] || null;
  const $s = cheerio.load(`<body>
<img id="a" src="a/full.jpg" sizes="940px" srcset="a/s1080.jpg 1080w, a/s1600.jpg 1600w, a/full.jpg 3000w">
<img id="b" src="a/full.jpg" sizes="940px" srcset="a/s1080.jpg 1080w, a/s1600.jpg 1600w">
<img id="c" src="a/full.jpg" srcset="a/ok800.jpg 800w, a/s1080.jpg 1080w">
<img id="d" src="a/wide.jpg" srcset="a/wide500.jpg 500w, a/tall.jpg 1000w, a/wide.jpg 2000w">
<img id="e" src="a/sq.jpg" srcset="a/sq2.jpg 500w, a/sq.jpg 1000w">
<img id="f" src="a/unknown.png" srcset="a/s1080.jpg 1080w">
</body>`);
  assert.equal(await dropSidewaysSizes($s, shape), 5);
  assert.equal($s('#a').attr('srcset'), 'a/full.jpg 3000w', 'the sizes lying on their side are left out');
  assert.equal($s('#b').attr('srcset'), undefined, 'none left: the plain address draws it');
  assert.equal($s('#b').attr('sizes'), undefined);
  assert.equal($s('#c').attr('srcset'), 'a/ok800.jpg 800w', 'a size that stands as the upload does is kept');
  assert.equal($s('#d').attr('srcset'), 'a/wide500.jpg 500w, a/tall.jpg 1000w, a/wide.jpg 2000w', 'no note anywhere: a list of different shapes is the site\'s own choice');
  assert.equal($s('#e').attr('srcset'), 'a/sq2.jpg 500w, a/sq.jpg 1000w', 'a square picture cannot be told');
  assert.equal($s('#f').attr('srcset'), 'a/s1080.jpg 1080w', 'a plain file we cannot read: left alone');
  assert.equal(lyingOnItsSide({ w: 3000, h: 4000, noted: true }, { w: 1080, h: 1440, noted: false }), false);
}
// Every listed size is asked for ahead of time, each once, never more than six at the same moment, and one that fails
// doesn't stop the rest (Dorina, 2027-01-01).
{
  const asked = []; let now = 0, most = 0;
  const lists = [Array.from({ length: 20 }, (_, i) => `/a.jpg?width=${i} ${i + 1}w`).join(', '), '/a.jpg?width=3 4w, /b.jpg 2x', ''];
  const n = await sizesAhead(lists, async (u) => { asked.push(u); most = Math.max(most, ++now); await new Promise((r) => setTimeout(r, 5)); now--; if (u === '/a.jpg?width=2') throw new Error('gone'); });
  assert.equal(n, 21); assert.equal(asked.length, 21); assert.equal(new Set(asked).size, 21); assert.equal(most, 6);
}
console.log('shown picture: ok');
