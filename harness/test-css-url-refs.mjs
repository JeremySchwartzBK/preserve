// Addresses in a stylesheet's url(...) are all found, brackets in a quoted one included: Linker's section background
// "...features section (1).avif" was read up to its first closing bracket, never matched, and the exported copy kept
// an address it has no file for (second Webflow round, 2026-12-10). Usage: node test-css-url-refs.mjs
import assert from 'node:assert/strict';
import { cssUrlRefs, cssUnescape } from './lib.mjs';
const css = `.a{background-image:url("/frozen-opt/x/cdn.site.com/1/Background%20gradient%20(1).avif");background-size:cover}
.b{background:url('/x/it's.png') , url( /x/plain.png ) no-repeat}.c{mask:url("/x/a(b)(c).svg#m")}.d{src:url(data:font/woff2;base64,AAAA) format("woff2")}`;
const refs = cssUrlRefs(css);
assert.ok(refs.includes('/frozen-opt/x/cdn.site.com/1/Background%20gradient%20(1).avif'), 'a quoted address with brackets: ' + JSON.stringify(refs));
assert.ok(refs.includes('/x/a(b)(c).svg#m'), 'several brackets');
assert.ok(refs.some((r) => r.trim() === '/x/plain.png'), 'an unquoted one as before');
assert.ok(refs.includes('data:font/woff2;base64,AAAA'), 'a data address as before');
const esc = cssUrlRefs('.e{background:url(/x/section%20\\(1\\).avif) 50% / cover}');
assert.deepEqual(esc, ['/x/section%20\\(1\\).avif'], 'an unquoted one with its brackets escaped, as written: ' + JSON.stringify(esc));
assert.equal(cssUnescape(esc[0]), '/x/section%20(1).avif', 'and the address itself');
console.log('css-url-refs: ok');
