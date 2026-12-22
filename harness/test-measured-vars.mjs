// Sizes a theme measures and writes as style variables (window height, header height, announcement bar height) are
// marked at capture and worked out again in the copy: with the bar dropped its height counts for nothing, a sum of two
// parts follows, the window's height follows the window, and a variable that measures nothing is left alone
// (Lachenaie's hero, Shopify round 2). Usage: node test-measured-vars.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch } = await import('./lib.mjs');
const { markMeasuredVars } = await import('./capture.mjs');
const { MEASURED_VARS_SCRIPT } = await import('./build.mjs');

const PAGE = `<!doctype html><html style="--announcement-bar-height: 48px; --header-height: 70.5px; --header-group-height: 118.5px; --window-height: 600px; --vh: 6px; --one-half: 300px; --brand-size: 48px; --accent: #123"><body style="margin:0; --nav-height: 30px">
<div class="announcement-bar" style="height:48px">Free shipping</div><header class="site-header" style="height:70.5px"><nav style="height:30px">menu</nav></header>
<div id="hero" style="height:calc(var(--window-height) - var(--announcement-bar-height) - var(--header-height))">hero</div></body></html>`;
const b = await launch();
try {
  const page = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await page.setContent(PAGE);
  assert.equal(await markMeasuredVars(page), 7, 'seven variables are measures');
  const list = await page.evaluate(() => JSON.parse(document.documentElement.getAttribute('data-pv-mvars')));
  const by = Object.fromEntries(list.map((x) => [x.n, x]));
  assert.equal(by['--window-height'].t, 'w'); assert.equal(by['--vh'].f, 0.01); assert.equal(by['--one-half'].f, 0.5);
  assert.equal(by['--header-group-height'].ids.length, 2, 'the group is the bar and the header added up');
  assert.equal(by['--nav-height'].o, 'b', 'one written on body is found too');
  assert.ok(!by['--brand-size'] && !by['--accent'], 'a variable that measures nothing is left alone');
  assert.equal(await page.evaluate(() => document.getElementById('hero').offsetHeight), 482);
  // The copy: the bar is dropped, the script runs.
  await page.evaluate((s) => { document.querySelector('.announcement-bar').remove(); const x = document.createElement('script'); x.textContent = /<script[^>]*>([\s\S]*)<\/script>/.exec(s)[1]; document.body.appendChild(x); }, MEASURED_VARS_SCRIPT);
  const v = (n, body) => page.evaluate(([n, body]) => (body ? document.body : document.documentElement).style.getPropertyValue(n), [n, body]);
  assert.equal(await v('--announcement-bar-height'), '0px'); assert.equal(await v('--header-height'), '70.5px'); assert.equal(await v('--header-group-height'), '70.5px');
  assert.equal(await v('--nav-height', true), '30px'); assert.equal(await v('--brand-size'), '48px');
  assert.equal(await page.evaluate(() => document.getElementById('hero').offsetHeight), 530, 'the hero takes the room the bar left');
  await page.setViewportSize({ width: 800, height: 3000 }); await page.waitForTimeout(250);
  assert.equal(await v('--window-height'), '600px', 'a change of height alone (a full-page photo, a phone address bar) is left alone');
  await page.setViewportSize({ width: 700, height: 500 }); await page.waitForTimeout(250);
  assert.equal(await v('--window-height'), '500px'); assert.equal(await v('--vh'), '5px'); assert.equal(await v('--one-half'), '250px');
  // A theme that adds up the bars above its header (Horizon): 103 px with two bars, and the numbers alone also fit "one
  // bar plus the header". The site's own code is asked: with the bars hidden it writes 0, and the copy takes that.
  const p2 = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await p2.setContent(`<!doctype html><body style="margin:0"><div id="header-group"><div id="s-announcement-bar-1" style="height:43px">a</div><div id="s-announcement-bar-2" style="height:60px">b</div><header class="header" style="height:60px">logo</header></div>
<script>function sum(){var h=0;[].forEach.call(document.getElementById('header-group').children,function(e){if(e.tagName!=='HEADER')h+=e.offsetHeight});document.body.style.setProperty('--header-group-height',h+'px');document.body.style.setProperty('--header-height',document.querySelector('header').offsetHeight+'px')}sum();addEventListener('resize',sum)</script></body>`);
  assert.equal(await p2.evaluate(() => document.body.style.getPropertyValue('--header-group-height')), '103px');
  await markMeasuredVars(p2);
  const l2 = Object.fromEntries((await p2.evaluate(() => JSON.parse(document.documentElement.getAttribute('data-pv-mvars')))).map((x) => [x.n, x]));
  assert.deepEqual([l2['--header-group-height'].t, l2['--header-group-height'].v], ['s', '0px'], 'the reading with the bars hidden is the one kept');
  assert.equal(l2['--header-height'].t, 'e', 'the header height is still measured from the header');
  assert.equal(await p2.evaluate(() => document.body.style.getPropertyValue('--header-group-height')), '103px', 'the page is left as it was for the rest of the capture');
  await p2.evaluate((s) => { document.querySelectorAll('[id*="announcement-bar"],script').forEach((e) => e.remove()); const x = document.createElement('script'); x.textContent = /<script[^>]*>([\s\S]*)<\/script>/.exec(s)[1]; document.body.appendChild(x); }, MEASURED_VARS_SCRIPT);
  assert.equal(await p2.evaluate(() => document.body.style.getPropertyValue('--header-group-height')), '0px');
  // The same theme as it really behaves (Horizon): the bar going, or a made-up resize event, makes it write 0; a
  // real change of the window's width makes it write what is left of the group, the header. The copy takes that.
  const p3 = await (await b.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  await p3.setContent(`<!doctype html><body style="margin:0"><div id="header-group"><div id="s-announcement-bar-1" style="height:44px">a</div><header class="header" style="height:66px">logo</header></div>
<script>var g=document.getElementById('header-group'),w=innerWidth;function set(h){document.body.style.setProperty('--header-group-height',h+'px')}
function all(){var h=0;[].forEach.call(g.children,function(e){h+=e.offsetHeight});set(h)}all();document.body.style.setProperty('--header-height','66px');
addEventListener('resize',function(){if(innerWidth!==w){w=innerWidth;all()}else set(0)});var gh=g.offsetHeight;new ResizeObserver(function(){if(g.offsetHeight!==gh){gh=g.offsetHeight;if(gh<110)set(0)}}).observe(g)</script></body>`);
  await p3.waitForTimeout(200);
  assert.equal(await p3.evaluate(() => document.body.style.getPropertyValue('--header-group-height')), '110px');
  await markMeasuredVars(p3);
  const l3 = Object.fromEntries((await p3.evaluate(() => JSON.parse(document.documentElement.getAttribute('data-pv-mvars')))).map((x) => [x.n, x]));
  const g3 = l3['--header-group-height'];
  assert.ok(g3 && ((g3.t === 's' && g3.v === '66px') || (g3.t === 'e' && g3.ids.length === 1)), 'the group is what a real resize leaves, the header: ' + JSON.stringify(g3));
  assert.deepEqual(await p3.evaluate(() => [innerWidth, document.body.style.getPropertyValue('--header-group-height')]), [1200, '110px'], 'the page and the window are left as they were');
  console.log('measured vars: ok');
  // A header that folds to nothing once the page is scrolled (its menu pinned instead) keeps its reading: the site
  // measured when it opened. A change of size waits for the page's top (Diane Hill, 2026-12-22).
  const p4 = await (await b.newContext({ viewport: { width: 900, height: 600 } })).newPage();
  await p4.setContent(`<!doctype html><html style="--header-height: 80px" data-pv-mvars='[{"n":"--header-height","o":"r","t":"e","ids":[1]}]'><body style="margin:0"><header data-pv-mv="1" style="height:80px">logo</header><main style="height:3000px">page</main></body></html>`);
  await p4.evaluate((s) => { const x = document.createElement('script'); x.textContent = /<script[^>]*>([\s\S]*)<\/script>/.exec(s)[1]; document.body.appendChild(x); }, MEASURED_VARS_SCRIPT);
  const hh = () => p4.evaluate(() => document.documentElement.style.getPropertyValue('--header-height'));
  assert.equal(await hh(), '80px');
  await p4.evaluate(() => { scrollTo(0, 400); document.querySelector('header').style.height = '0px'; }); await p4.waitForTimeout(250);
  assert.equal(await hh(), '80px', 'folded while scrolled: the reading from the top stays');
  await p4.evaluate(() => { document.querySelector('header').style.height = '90px'; }); await p4.waitForTimeout(250);
  assert.equal(await hh(), '80px', 'still scrolled: nothing is written');
  await p4.evaluate(() => scrollTo(0, 0)); await p4.waitForTimeout(250);
  assert.equal(await hh(), '90px', 'back at the top the waiting change is read');
} finally { await b.close(); }
