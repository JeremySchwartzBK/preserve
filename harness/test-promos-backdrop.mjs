// A theme's own pop-up that opens by itself over a dimming backdrop: the pop-up's element lets taps through and takes
// them in a box inside it, the backdrop is a separate, empty, window-sized pinned layer whose colour the browser
// reports in the newer notation (color(srgb 0 0 0 / 0.3)). Most taps across the window land on the backdrop, only the
// ones on the box land in the pop-up, so neither was known for what it is: the live page stayed locked under them
// and the check's live pictures carried a sign-up sheet the copy rightly lacks (Little Big Bikes, Shopify held-back
// stores, 2026-12-22). When an empty pinned layer covers the window, a pinned box above it that holds a control is
// its dialog, and both go. Not on Squarespace until a site check there.
// Usage: node test-promos-backdrop.mjs
import assert from 'node:assert/strict';
const { launch, markPromos } = await import('./lib.mjs');
const page = (bg, pop = true) => `<!doctype html><html><head><style>body{margin:0}popup-promo{position:fixed;inset:0;z-index:9999;display:flex;pointer-events:none}popup-promo .box{pointer-events:auto;width:300px;height:220px;margin:auto;background:#fff}.body-overlay{position:fixed;inset:0;z-index:8888;background:${bg}}.site-head{position:fixed;top:0;left:0;right:0;height:60px;z-index:200;background:#fff}</style></head><body>
<div class="site-head"><a href="/"><img alt="Shop" width="100" height="30"></a><button aria-label="Menu">=</button></div>
<main><h1>Bikes</h1><p style="height:2000px">Page</p></main>
${pop ? '<popup-promo><div class="box"><p>Our elves are taking a break. Orders ship again in January.</p><button class="popup-close">×</button></div></popup-promo>' : ''}
<div class="body-overlay"></div></body></html>`;
const b = await launch();
try {
  const marks = async (html) => {
    const p = await b.newPage({ viewport: { width: 360, height: 800 } });
    await p.route('http://shop.test/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await p.goto('http://shop.test/'); await p.evaluate(markPromos);
    const got = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.tagName.toLowerCase() + (e.className ? '.' + e.className : '')).sort());
    await p.close(); return got;
  };
  assert.deepEqual(await marks(page('color(srgb 0 0 0 / 0.3)')), ['div.body-overlay', 'popup-promo'], 'a dimming backdrop in the newer colour notation, and the pop-up above it');
  assert.deepEqual(await marks(page('transparent')), ['div.body-overlay', 'popup-promo'], 'a see-through backdrop goes with its pop-up');
  // A pop-up left out of the desktop copy, shut again on the phone before it was seen: known by its name there (Milu,
  // 2027-01-01; capture.mjs promosBothLayouts). Not one a press opens, one showing now, or one that is part of the page.
  const { promosOfOther } = await import('./capture.mjs');
  const q = await b.newPage(); await q.setContent(`<style>.f{position:fixed;inset:0}.h{display:none}</style><div id="veil" class="f h"></div><div id="news" class="f" style="opacity:0"><form></form></div><div id="cart" class="f h" data-pv-at="4"></div><div id="open" class="f">x</div><div id="inpage" class="h">x</div>`);
  assert.deepEqual([await q.evaluate(promosOfOther, ['veil', 'news', 'cart', 'open', 'inpage', 'gone']), await q.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id))], [2, ['veil', 'news']], 'the hidden window and its veil'); await q.close();
  assert.deepEqual(await marks(page('transparent', false)), [], 'an empty see-through layer with no pop-up above it is left alone');
  // The veil of the page's own menu, open under the sheet, stays with the menu (LeTAO, 2026-12-27).
  assert.deepEqual(await marks(page('transparent').replace('<div class="body-overlay">', '<div class="body-overlay" id="NavDrawerOverlay">')), ['popup-promo'], "the menu's own veil stays");
  // Dimming, with no pop-up at all: the open menu's own veil stays (Minimad Things, 2026-12-28); with no menu open it goes.
  const nav = (left) => page('color(srgb 0.9 0.9 0.9 / 0.7)', false).replace('<div class="body-overlay">', `<nav class="site-drawer" id="NavDrawer" style="position:fixed;top:0;bottom:0;left:${left};width:300px;z-index:9000;background:#fff"><a href="/a">Shop</a><a href="/b">Ideas</a><a href="/c">Story</a></nav><div class="body-overlay" id="NavDrawerOverlay">`);
  assert.deepEqual(await marks(nav('0')), [], "the open menu's dimming veil stays");
  assert.deepEqual(await marks(nav('-320px')), ['div.body-overlay'], 'a dimmed page with the menu shut is still a pop-up at work');
  // One not named as the menu's (Yellowbox's "page-shade", 2026-12-28): the menu's where its panel stands clear above it,
  // chat bubble or no; a pop-up's where it lies over the menu too, and with the menu shut.
  const shade = (left, z, bubble = '') => nav(left).replace(' id="NavDrawerOverlay"', '').replace('z-index:9000', `z-index:${z}`).replace('0.9 0.9 0.9 / 0.7', '0 0 0 / 0.3').replace('</body>', bubble + '</body>');
  const chat = '<div class="chat" style="position:fixed;right:8px;bottom:8px;width:60px;height:60px;z-index:99999"><button>chat</button></div>';
  assert.deepEqual(await marks(shade('0', 9000)), [], 'an unnamed veil beneath the open menu stays');
  assert.ok(!(await marks(shade('0', 9000, chat))).includes('div.body-overlay'), 'and with a chat bubble over the page');
  const sheet = '<div style="position:fixed;left:8px;bottom:8px;width:280px;height:380px;z-index:99999;background:#fff"><button>join</button></div>';
  assert.ok(!(await marks(shade('0', 9000, sheet))).includes('div.body-overlay'), 'and with a prompt over the lower half of the menu');
  assert.ok((await marks(shade('0', 500))).includes('div.body-overlay'), 'one over the menu goes');
  assert.ok((await marks(shade('-320px', 9000))).includes('div.body-overlay'), 'and one with the menu shut');
  // An owner's own offer on Squarespace: an empty dimmed layer and, beside it, a dialog smaller than half the window that
  // names no offer we know the words of. Both go; a dialog with no way to close it, or one holding a menu, stays.
  // window.__pvNoDimDialog
  const offer = (inside, off = '') => `<!doctype html><html><body style="margin:0"><script>window.Static={SQUARESPACE_CONTEXT:{}};${off}</script><div id="siteWrapper"><h1>Studio</h1><p style="height:2000px">Page</p></div>
<div id="own-overlay" style="position:fixed;inset:0;z-index:99992;background:rgba(0,0,0,.6)"></div>
<div id="own-modal" role="dialog" aria-modal="true" style="position:fixed;z-index:99993;left:50%;top:50%;transform:translate(-50%,-50%);width:300px;height:260px;background:#fff">${inside}</div></body></html>`;
  const shut = '<button aria-label="Close">&times;</button><h2>Founding members</h2><a href="/book">Book Now</a>';
  assert.equal((await marks(offer(shut))).length, 2, 'the dimmed layer and the dialog beside it both go');
  assert.equal((await marks(offer(shut, 'window.__pvNoDimDialog=1'))).length, 1, 'with the rule off the dialog is left behind');
  assert.equal((await marks(offer('<h2>Founding members</h2>'))).length, 1, 'a box with no way to close it stays');
  assert.equal((await marks(offer(shut + '<nav><a href="/">Home</a></nav>'))).length, 1, 'a box holding the site\'s menu stays');
  console.log('promos backdrop: ok');
} finally { await b.close(); }
