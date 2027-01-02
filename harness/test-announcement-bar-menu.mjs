// A theme's announcement bar is left out of a copy, but not one that also holds a menu of the site's own links: Fiesta
// Factory's thin top row carries five of them beside its message (Shopify held-back stores, 2026-12-30). A bar that only
// calls itself navigation (Hikeep's sale bar, with social icons) still goes. No browser. Usage: node test-announcement-bar-menu.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
process.env.PRESERVE_PLATFORM = 'shopify';
const left = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const { OVERLAY_SELECTORS } = await import('./lib.mjs?' + (off || 'on'));
  const bar = (n, inner) => `<div id="shopify-section-sections--${n}__announcement-bar" class="shopify-section shopify-section-group-header-group announcement-bar-wrapper"><div class="announcement-bar">${inner}<div id="announcement-bar-${n}-slide">Free shipping ${n}</div></div></div>`;
  const $ = cheerio.load(`<body>${bar(1, '<div class="announcement-bar__links" data-navigation=""><ul class="navigation__links-list"><li><a href="/pages/story">Our story</a></li><li><a href="/pages/outlet">Outlet stores</a></li></ul></div>')}${bar(2, '<nav aria-label="Announcement bar"><a href="https://facebook.com/x">Facebook</a></nav>')}${bar(3, '')}<header>Logo</header></body>`);
  $(OVERLAY_SELECTORS.join(',')).remove(); return $('body').text().replace(/\s+/g, ' ');
};
assert.equal(await left(''), 'Our storyOutlet storesFree shipping 1Logo', 'the bar with a menu stays whole, the other two go');
assert.equal(await left('barWithMenu'), 'Logo', 'rule off: all three go');
// A country button that stands in the header or the footer stays; the windows that ask which country you are in go, also
// one the theme keeps inside its header (EcoStrong, 2027-01-01).
const country = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const { OVERLAY_SELECTORS } = await import('./lib.mjs?c' + (off || 'on')), w = 'orbe_geolocation_app';
  const $ = cheerio.load(`<body><header><div class="icons"><button class="sel-${w}">US</button></div><div class="${w}-window" role="dialog">Shop in Canada? A</div></header><div class="${w}-window">Shop in Canada? B</div><footer><button class="sel-${w}">EUR</button></footer></body>`);
  $(OVERLAY_SELECTORS.join(',')).remove(); return $('body').text();
};
assert.equal(await country(''), 'USEUR', 'the two buttons stay, both windows go');
assert.equal(await country('countryButton'), '', 'rule off: all go');
// So does a bar that holds the cart (Little Cup Coffee, 2027-01-02).
const cart = async (off) => {
  if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
  const { OVERLAY_SELECTORS } = await import('./lib.mjs?k' + (off || 'on')), $ = cheerio.load('<body><div id="shopify-section-sections--1__announcement_bar" class="shopify-section shopify-section-group-header-group"><div class="announcement-bar-section">USD Save 20% <a href="/collections/all">Shop</a> <a href="/cart">Cart</a></div></div><div id="shopify-section-sections--2__announcement_bar" class="shopify-section shopify-section-group-header-group">Save <a href="/collections/all">Shop</a></div></body>');
  $(OVERLAY_SELECTORS.join(',')).remove(); return $('body').text().trim();
};
assert.equal(await cart(''), 'USD Save 20% Shop Cart', 'the bar with the cart stays whole, the plain one goes');
assert.equal(await cart('barWithCart'), '', 'rule off: both go');
console.log('announcement bar menu: ok');
