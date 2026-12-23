// A site header built from plain boxes (no <header>, no <nav>), pinned to the top of the phone page, whose message
// strip says "Free shipping on orders $120+" and whose closed menu drawer has a close button: the rule for small
// pinned offers took the whole header for one and dropped it, so the copy's phone page had an empty band where the
// logo, the menu button and the search field belong (Primitive Skate, Shopify held-back stores, 2026-12-22). A pinned
// box that holds the site's way around (its logo linked to the home page, a search field, a menu) is not an offer.
// A pinned offer with a close button is still dropped. Not on Squarespace until a site check there.
// Usage: node test-promos-not-header.mjs
import assert from 'node:assert/strict';
const { launch, markPromos } = await import('./lib.mjs');
const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const page = (head) => `<!doctype html><html><head><style>body{margin:0;height:3000px}.site-header,.offer{position:fixed;left:0;width:100%;z-index:99;background:#fff}.site-header{top:0;height:124px}.offer{bottom:0;height:90px}.drawer{display:none}</style></head><body>
${head}
<div class="offer"><p>Free shipping on your first order</p><button class="offer-close" aria-label="Close">×</button></div>
<div style="height:2000px;padding-top:140px">Page</div></body></html>`;
const strip = '<div class="messages"><a href="/pages/sale">Free shipping on orders $120+ U.S. domestic</a></div>';
const drawer = '<div class="drawer"><button class="drawer-close">Close</button><a href="/collections/all">Shop</a></div>';
const cases = {
  logo: `<div class="site-header">${strip}<button class="menu-button" aria-label="Menu"></button><a href="/"><img src="${px}" alt="Shop" width="120" height="30"></a>${drawer}</div>`,
  // With a sign-up field in its shut menu drawer (Primitive Skate, 2026-12-23): the pinned sign-up rule took it.
  signup: `<div class="site-header">${strip}<button class="menu-button" aria-label="Menu"></button><a href="/"><img src="${px}" alt="Shop" width="120" height="30"></a><div class="drawer"><button class="drawer-close">Close</button><form><input type="email" name="contact[email]"><button>Join</button></form></div></div>`,
  search: `<div class="site-header">${strip}<form action="/search"><input type="text" name="q" placeholder="Search Products"></form>${drawer}</div>`,
};
const b = await launch();
try {
  for (const [name, head] of Object.entries(cases)) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.goto('http://localhost/', { waitUntil: 'commit' }).catch(() => {});
    await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: page(head) }));
    await p.goto('http://shop.test/');
    await p.evaluate(markPromos);
    const got = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.className));
    assert.deepEqual(got, ['offer'], `${name}: the offer is dropped and the header is kept: ${JSON.stringify(got)}`);
    await p.close();
  }
  // The same header with its phone menu open over the whole window (every tap lands in it): still the header.
  {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    await p.goto('http://localhost/', { waitUntil: 'commit' }).catch(() => {});
    const open = `<div class="site-header" style="height:100%;z-index:200">${strip}<button class="menu-button" aria-label="Menu"></button><a href="/"><img src="${px}" alt="Shop" width="120" height="30"></a><div class="drawer" style="display:block"><button class="drawer-close">Close</button>${'<a href="/collections/all">Shop</a> '.repeat(8)}<form><input type="email" name="contact[email]"><button>Join</button></form></div></div>`;
    await p.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: page(open).replace('<div class="offer">', '<div class="offer" hidden style="display:none">') }));
    await p.goto('http://shop.test/');
    await p.evaluate(markPromos);
    const got = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.className));
    assert.deepEqual(got, [], `menu open: the header is kept: ${JSON.stringify(got)}`);
    await p.close();
  }
  console.log('promos not header: ok');
} finally { await b.close(); }
