// Addresses of saved files inside owner code are swapped for the copy's files with their quotes left as written
// (lib.mjs swapOwnerRefs, used by export-static.mjs). Text held inside a string of its own, as a framework pushes its page
// data, writes each quote with a backslash: both stay, or the script no longer parses (2026-12-14).
// Usage: node test-owner-ref-escaped.mjs
import assert from 'node:assert/strict';
import { swapOwnerRefs } from './lib.mjs';
const to = { '/frozen-opt/x/cdn.example/a/poster.webp': 'a/517b.webp', '/frozen-opt/x/cdn.example/lib.js': './a/lib.js' };
const swap = (code, blank = true) => swapOwnerRefs(code, 'frozen-opt', to, blank);
const plain = `load('/frozen-opt/x/cdn.example/lib.js'); var p = "/frozen-opt/x/cdn.example/a/poster.webp";`;
assert.equal(swap(plain), `load('./a/lib.js'); var p = "a/517b.webp";`, 'plain quotes as before');
const pushed = String.raw`self.__data.push([1,"{\"poster\":\"/frozen-opt/x/cdn.example/a/poster.webp\",\"label\":\"Play\"}"])`;
const out = swap(pushed);
assert.equal(out, String.raw`self.__data.push([1,"{\"poster\":\"a/517b.webp\",\"label\":\"Play\"}"])`, out);
// The swapped script still parses and still carries what it carried.
const got = []; new Function('self', out)({ __data: got });
assert.deepEqual(JSON.parse(got[0][1]), { poster: 'a/517b.webp', label: 'Play' });
// A picture that was never saved (an icon named in an add-on's settings, used nowhere) becomes an empty file, so no
// address of the site's host stays behind (2027-01-01); a folder's address and a script's stay as written.
const other = String.raw`x("{\"a\":\"/frozen-opt/x/cdn.example/none.png?w=2\"}")`, kept = `y("/frozen-opt/x/cdn.example/dir/","/frozen-opt/x/cdn.example/gone.js")`;
assert.equal(swap(other), String.raw`x("{\"a\":\"data:,\"}")`);
assert.equal(swap(kept), kept); assert.equal(swap(other, false), other, 'with the rule off it is left as written');
console.log('owner ref escaped: ok');
