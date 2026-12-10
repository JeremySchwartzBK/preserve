// The lock-screen test before copying: a store with "lock-screen" inside a product's address is not a lock screen
// (Ultra Violette's "unblock-screen-50ml" turned the whole store away, Shopify measuring K16), a Shopify lock
// screen is the one at /password, and Squarespace's is still known by its marks.
// Usage: node test-password-page.mjs
import assert from 'node:assert/strict';
import { passwordPage } from './lib.mjs';

const shop = '<html><body><div id="shopify-section-header"></div><a href="/products/unblock-screen-50ml">Unblock screen</a></body></html>';
assert.equal(passwordPage(shop, 'https://store.example/', ['shopify']), false, 'a product named "unblock-screen" is not a lock screen');
assert.equal(passwordPage(shop, 'https://store.example/', []), false, 'nor by the marks alone: "lock-screen" must be a whole name');
assert.equal(passwordPage('<html><body class="password-page">Opening soon</body></html>', 'https://store.example/password', ['shopify']), true, "a Shopify store's lock screen is at /password");
assert.equal(passwordPage('<html><body><main class="password-page-tips">x</main></body></html>', 'https://store.example/pages/password-page', ['shopify']), false);
assert.equal(passwordPage('<html><body class="squarespace-locked"><div class="lock-screen"></div></body></html>', 'https://site.example/', ['squarespace']), true, "Squarespace's lock screen by its marks");
assert.equal(passwordPage('<html><body><main><div class="lock-screen"></div></main></body></html>', 'https://site.example/', ['squarespace']), false, 'a page with its content is not a lock screen');
console.log('password page: ok');
