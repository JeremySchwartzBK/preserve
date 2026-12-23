// A bot check is never saved or compared as the page (measuring batch a, K1: Cloudflare's "Verify you are human" wall
// became Alabama Appliance's phone copy). isBotWall tells a wall from a page; pastBotWall waits one out, tries again,
// and says so when it stays. Usage: node test-bot-wall.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { launch, isBotWall, pastBotWall } from './lib.mjs';

const WALL = `<!doctype html><html><head><title>Just a moment...</title></head><body><h1>shop.example</h1><p>Verify you are human by completing the action below.</p><form id="challenge-form"></form><p>shop.example needs to review the security of your connection before proceeding.</p></body></html>`;
const WALL2 = `<!doctype html><html><head><title>shop.example</title></head><body><p>Your connection needs to be verified before you can proceed</p><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script></body></html>`;
const STORE = `<!doctype html><html><head><title>Shop</title></head><body><nav><a href="/">Home</a></nav><main><h1>New in</h1>${'<img src="/p.png" alt=""><p>A product</p>'.repeat(6)}<p>Are you a robot fan? Our captcha-free checkout is quick.</p></main><footer>Shop</footer></body></html>`;
const BLOG = `<!doctype html><html><head><title>Just a moment... with our founder</title></head><body><nav></nav><main>${'<p>A long read about slowing down. </p>'.repeat(80)}</main><footer></footer></body></html>`;
const GEO = `<!doctype html><html><head><title>Sofas</title></head><body><div id="art"><svg width="300" height="200"></svg></div><h1>UHH OH!</h1><p>Currently we are not available in your country</p><small>Detected country: US</small></body></html>`;
const GEO2 = `<!doctype html><html><head><title>Jewels</title></head><body class="blockify---body"><div id="blockify---container"><img src="/logo.jpg" alt=""><div>403</div><div>Access denied</div></div></body></html>`;
const LAYER = (words, bg = 'rgb(255,255,255)') => STORE.replace('</body>', `<div style="position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9999;background-color:${bg};display:flex"><div>${words}</div></div></body>`);
const AWAY = LAYER('<b>Access Denied</b><p>The site owner may have set restrictions that prevent you from accessing the site. Please contact the site owner for access.</p>');
const OFFER = LAYER('<b>Join the list</b><p>Members are never denied access to early drops.</p>');
const DIM = LAYER('<b>Access Denied</b>', 'rgba(0,0,0,0.4)');
let hits = 0;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html');
  if (q.url === '/passes') return r.end(++hits < 2 ? WALL : STORE);
  r.end({ '/wall': WALL, '/wall2': WALL2, '/store': STORE, '/blog': BLOG, '/geo': GEO, '/geo2': GEO2, '/away': AWAY, '/offer': OFFER, '/dim': DIM }[q.url] || ''); }).listen(0);
const base = `http://localhost:${srv.address().port}`;
const browser = await launch();
try {
  const page = await browser.newPage();
  const is = async (p) => { await page.goto(base + p); return page.evaluate(isBotWall); };
  assert.equal(await is('/wall'), true); assert.equal(await is('/wall2'), true, 'known by its challenge script and a few words');
  assert.equal(await is('/store'), false, 'a store that mentions robots and captchas'); assert.equal(await is('/blog'), false, 'a page titled like a wall, with a page under it');
  assert.equal(await is('/geo'), true, 'a store that turns our country away'); assert.equal(await is('/geo2'), true, 'the same, known by the blocking app');
  assert.equal(await is('/away'), true, 'a blocking app\'s solid layer over a loaded store'); assert.equal(await is('/offer'), false, 'a full-window offer is not a refusal'); assert.equal(await is('/dim'), false, 'a see-through layer is not the whole page');
  await page.goto(base + '/store'); assert.equal(await pastBotWall(page, base + '/store', { waits: [50] }), true);
  hits = 0; await page.goto(base + '/passes'); assert.equal(await pastBotWall(page, base + '/passes', { waits: [50, 50] }), true, 'a wall that lets the second visit through');
  assert.equal(await page.evaluate(() => document.title), 'Shop');
  await page.goto(base + '/wall'); assert.equal(await pastBotWall(page, base + '/wall', { waits: [50, 50] }), false, 'a wall that stays');
  console.log('bot wall: ok');
} finally { await browser.close(); srv.close(); }
