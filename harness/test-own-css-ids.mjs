// Ids get the builder-name renames that classes get, together with what points at them (own-css.mjs renameIds): a
// plug-in's hidden cart drawer kept the builder's cart box by id and held the Preserve for review (gap row 212).
// Usage: node test-own-css-ids.mjs
import assert from 'node:assert/strict';
import { renameIds } from './own-css.mjs';

const out = renameIds('<div id="sqs-cart-root" class="zaj"><label for="sqs-qty">Qty</label><input id="sqs-qty" aria-describedby="sqs-help other-id"><a href="#sqs-cart-root">Cart</a><a href="/shop#sqs-cart-root">Shop</a><p id="other-id">x</p><svg><use xlink:href="#sqsp-icon"></use></svg></div>');
assert.ok(!/sqsp?-/.test(out.replace('/shop#sqs-cart-root', '')), out);
assert.match(out, /id="ps-cart-root"/); assert.match(out, /for="ps-qty"/); assert.match(out, /id="ps-qty"/);
assert.match(out, /aria-describedby="ps-help other-id"/); assert.match(out, /href="#ps-cart-root"/); assert.match(out, /xlink:href="#ps-icon"/);
assert.match(out, /href="\/shop#sqs-cart-root"/, 'a link to another page is not ours to rename');
assert.match(out, /id="other-id"/);
console.log('own css ids: ok');
