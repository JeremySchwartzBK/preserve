// A picture drawn from its list of sizes, whose plain address was never fetched, is shown from the file that was on
// screen at capture, and sizes we have no file for are left out of its list (shown-picture.mjs). Element Matcha's
// first Instagram picture came out empty in the copy (first Shopify round, 2026-12-09).
// Usage: node test-shown-picture.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { sizesWithFiles, useShownPictures } from './shown-picture.mjs';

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
console.log('shown picture: ok');
