// A link to another page that carries data-action (a theme's cart icon: a[href="/cart"][data-action="toggle-cart"]) was
// left alone by the note script, for a stand-in of ours to answer, and with none it took the visitor out of the copy
// (Buzzclear, 2026-12-22). It now never leaves: when a stand-in changes the page the press is its own, and when nothing
// changes the "links are disabled" note is shown. A slideshow moving by itself elsewhere on the page is not such a
// change: with one running, the first tap on Buzzclear's cart icon showed nothing (2026-12-22). Usage: node test-replica-action-link.mjs
import assert from 'node:assert/strict';
import { launch, sleep } from './lib.mjs';
import { REPLICA_SCRIPT } from './build.mjs';
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.route('http://copy.test/**', (r) => r.fulfill({ contentType: 'text/html', body: r.request().url().endsWith('/') ? `<!doctype html><body><a id="cart" href="/cart" data-action="toggle-cart">Cart</a>
<a id="open" href="/menu" data-action="open">Menu</a><div id="panel" hidden>Panel</div>
<div class="slick-slider"><div id="track" class="slick-track"></div></div>
<script>document.getElementById('open').addEventListener('click',function(){document.getElementById('panel').hidden=false});var n=0;setInterval(function(){document.getElementById('track').style.transform='translateX('+(n++)+'px)'},40)</script>${REPLICA_SCRIPT}</body>` : 'elsewhere' }));
  await page.goto('http://copy.test/');
  await page.click('#open'); await sleep(700);
  assert.equal(page.url(), 'http://copy.test/', 'a link a stand-in answers stays on the page');
  assert.equal(await page.evaluate(() => document.getElementById('panel').hidden), false, 'and the stand-in still gets the press');
  assert.equal(await page.locator('[role=status]').count(), 0, 'with no note');
  await page.click('#cart'); await sleep(700);
  assert.equal(page.url(), 'http://copy.test/', 'the cart link does not leave the copy');
  assert.match(await page.evaluate(() => document.querySelector('[role=status]')?.textContent || ''), /Links to other pages have been disabled/, 'and says why');
  console.log('replica action link: ok');
} finally { await browser.close(); }
