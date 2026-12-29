// A menu heading that is also a link to another page (aria-controls + a real address, as most Shopify themes write
// "Shop") shows the snapshot note when pressed instead of leaving the Preserve (Little Howdy, La Chenaie, Shopify
// round 1). A button that only opens something, and a link to a spot on this page, are still left alone.
// Usage: node test-replica-menu-link.mjs
import http from 'node:http';
import assert from 'node:assert/strict';
import { launch, sleep, PROFILES } from './lib.mjs';
import { REPLICA_SCRIPT } from './build.mjs';

const PAGE = `<!doctype html><title>Home</title><body style="margin:0">
<a id="shop" href="/collections/all" aria-haspopup="true" aria-expanded="false" aria-controls="tier2">Shop</a>
<button id="open" aria-controls="tier2" onclick="window.opened=1">More</button>
<a id="spot" href="#about" aria-controls="about">About</a>
<div id="tier2"></div><div id="about" style="margin-top:2000px">About</div>${REPLICA_SCRIPT}`;
const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(q.url === '/' ? PAGE : '<title>Away</title>away'); }).listen(0);
await new Promise((o) => srv.once('listening', o));
const b = await launch(), u = `http://127.0.0.1:${srv.address().port}/`;
try {
  const page = await b.newPage({ viewport: { width: 1200, height: 800 } });
  await page.goto(u);
  const note = () => page.locator('text=/viewing a snapshot of how this page|interactive replica of a real website/').count();
  await page.click('#open'); await sleep(200);
  assert.equal(await page.evaluate(() => window.opened), 1, 'a button that opens something still does'); assert.equal(await note(), 0, 'and shows no note');
  await page.click('#spot'); await sleep(200);
  assert.equal(page.url(), u + '#about', 'a link to a spot on this page still goes there'); assert.equal(await note(), 0);
  await page.click('#shop'); await sleep(400);
  assert.equal(page.url(), u + '#about', 'a menu heading that links to another page does not leave'); assert.equal(await note(), 1, 'it shows the note');
  // On a phone, a menu that slides the page aside makes it lay out wider than the screen: the note still stands where
  // the visitor sees it (Bezier Games), and is back at the middle once the menu is shut.
  const c = await b.newContext(PROFILES.mobile.context), ph = await c.newPage();
  await ph.route('http://wide.test/**', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;height:3000px}.open #page{margin-left:320px;width:390px}</style><div id="page"><button id="m" onclick="document.documentElement.classList.toggle('open')" style="width:60px;height:44px">=</button><p><a id="l" href="/a" style="display:block;height:44px">Shop</a></p></div>${REPLICA_SCRIPT}` }));
  await ph.goto('http://wide.test/');
  const box = () => ph.evaluate(() => { const r = document.querySelector('[role=status]').getBoundingClientRect(), v = visualViewport; return { in: r.left >= v.offsetLeft && r.right <= v.offsetLeft + v.width && r.bottom <= v.offsetTop + v.height && r.bottom > v.offsetTop + v.height - 60, wide: innerWidth > v.width + 20 }; });
  await ph.evaluate(() => { document.documentElement.classList.add('open'); }); await sleep(300);
  await ph.evaluate(() => document.querySelector('#l').click()); await sleep(500); assert.deepEqual(await box(), { in: true, wide: true }, 'in sight with the page laid out wide');
  await ph.evaluate(() => { document.documentElement.classList.remove('open'); }); await sleep(300);
  await ph.evaluate(() => document.querySelector('#l').click()); await sleep(500); assert.equal((await box()).in, true, 'in sight again as usual');
  console.log('replica-menu-link: ok');
} finally { await b.close(); srv.close(); }
process.exit(0);
