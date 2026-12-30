// A button that says it buys shows the snapshot note wherever it sits (build.mjs REPLICA_SCRIPT): a theme's quick-add
// button is a plain button outside any form, worked by the theme's script, and did nothing in the copy (Besame
// Cosmetics, Shopify round 4, 2026-12-22). Other plain buttons, and a buy button with a recorded press, are left alone.
// Usage: node test-replica-buy-button.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import * as cheerio from 'cheerio';
import { REPLICA_SCRIPT, NO_PLAYER_SCRIPT, otherPlayer } from './build.mjs';
import { currentReplica } from '../platform/worker/src/index.js';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  // (The page itself can carry a recorded press's mark: every one of eleven real copies did.)
  await p.setContent(`<!doctype html><body data-pv-at="0">
    <button type="button" id="q" class="quick-add-btn" title="Add to cart" data-action="add"><span>Add to cart</span></button>
    <button type="button" id="i" aria-label="Buy it now"><svg width="20" height="20"></svg></button>
    <button type="button" id="o" onclick="window.plain=1">Show sizes</button>
    <button type="button" id="c"><span>Choose options</span></button>
    <button type="button" id="l"><span>Quick look</span></button>
    <button type="button" id="d" aria-controls="quick-buy-2"><span>Choose options</span></button>
    <button type="button" id="k" aria-controls="quick-buy-1" data-pv-at="7" onclick="window.kept=1"><span>Choose options</span></button>
    <button type="button" id="m" aria-controls="qb-shown" data-pv-at="8" onclick="document.querySelector('#qb-shown div').style.display='block'"><span>Choose options</span></button>
    <button type="button" id="n" aria-controls="qb-empty" data-pv-at="9" data-pv-actc="" onclick="document.getElementById('qb-empty').setAttribute('open','')"><span>Choose options</span></button>
    <div id="qb-shown"><div style="display:none;position:fixed;right:0;top:0;width:300px;height:300px;background:#eee">Sizes</div></div>
    <div id="qb-empty" style="display:contents"><span></span></div>
    <button type="submit" name="add" id="s" data-pv-at="11" data-pv-actc="" onclick="window.sub=1"><span>Quick look</span></button>
    <button type="submit" name="add" id="w" data-pv-at="12" data-pv-actc="" onclick="document.getElementById('over').style.display='block'"><span>Quick look</span></button>
    <div id="over" style="display:none;position:fixed;left:25%;top:25%;width:50%;height:50%;background:#fff" onclick="this.style.display='none'">Window</div>
    <span data-pv-actc="3"><button type="button" id="r" onclick="window.rec=1">Add to bag</button></span>
    <form action="/localization" onsubmit="return false"><button type="button" id="cc" aria-expanded="false" aria-controls="cl">United States (USD $)</button><button type="button" id="cr" aria-controls="cl" data-pv-at="13" onclick="window.lang=1">English</button><ul id="cl" hidden><li>France</li></ul></form>
    <form action="/search"><button type="button" id="cs" aria-controls="cl" onclick="window.other=1">Filters</button></form>
    <details id="cd"><summary id="cart" aria-label="View cart">Open</summary></details>
    <button type="button" id="se" class="header__icon--search" onclick="document.getElementById('sp').style.display='block'">Find</button><div id="sp" style="display:none;position:fixed;right:0;top:0;width:40%;height:100%;background:#fff" onclick="this.style.display='none'">Search panel</div>
    <button type="button" id="sf" aria-label="Search" onclick="document.getElementById('fi').focus()">Find</button><input id="fi">
    ${REPLICA_SCRIPT}</body>`);
  const note = () => p.evaluate(() => [...document.querySelectorAll('[role=status]')].map((e) => e.textContent).join('|'));
  assert.equal(await note(), '', 'no note yet');
  await p.click('#o'); assert.equal(await p.evaluate(() => window.plain), 1, 'a plain button still works'); assert.equal(await note(), '');
  await p.click('#r'); assert.equal(await p.evaluate(() => window.rec), 1, 'a recorded press is left to its player'); assert.equal(await note(), '');
  // (Where that press brings nothing over the window, the note follows half a second on: see the end of this test.)
  await p.waitForTimeout(800); assert.match(await note(), /Forms and checkout/, 'and says so when nothing came of it'); await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  // A country picker whose list nothing recorded opens (Shopify, 2026-12-27); one with a recorded press keeps it, and
  // a button in any other form that names what it opens is left alone as before.
  const wipe = () => p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#cc'); assert.match(await note(), /Forms and checkout/, 'a country picker shows the note'); await wipe();
  await p.click('#cr'); assert.equal(await p.evaluate(() => window.lang), 1, 'a recorded picker opens'); assert.equal(await note(), '');
  await p.click('#cs'); assert.equal(await p.evaluate(() => window.other), 1, 'another form\'s button is left alone'); assert.equal(await note(), '');
  // A cart button that brings nothing up says so; a search button that opens its panel, or goes to a field, does not.
  await p.click('#cart'); await p.waitForTimeout(800); assert.match(await note(), /Forms and checkout/, 'a dead cart button shows the note'); await wipe();
  await p.click('#se'); await p.waitForTimeout(800); assert.equal(await note(), '', 'a search button that opens its panel stays quiet'); await p.evaluate(() => { document.getElementById('sp').style.display = 'none'; });
  await p.click('#sf'); await p.waitForTimeout(800); assert.equal(await note(), '', 'and so does one that goes to its field');
  await p.click('#q'); assert.match(await note(), /Forms and checkout have been disabled/, 'a quick-add button shows the note');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#i'); assert.match(await note(), /Forms and checkout/, 'so does one named only by its label');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#c'); assert.match(await note(), /Forms and checkout/, 'and one that opens a product\'s choices to buy it (Mackage, 2026-12-22)');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#l'); assert.match(await note(), /Forms and checkout/, 'and a product\'s quick look, which opens the same choices (Tilezone, 2026-12-23)');
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.click('#k'); assert.equal(await p.evaluate(() => window.kept), 1, 'one whose drawer was recorded opens it'); assert.equal(await note(), '');
  await p.click('#d'); assert.match(await note(), /Forms and checkout/, 'one that names a drawer nothing recorded shows the note');
  // A recorded press whose window has nothing to show in the copy says so after all (Mackage's quick-buy window is
  // drawn by its component's inner structure, which the copy lacks, 2026-12-23); one whose window shows stays quiet.
  await p.evaluate(() => document.querySelector('[role=status]').textContent = '');
  await p.evaluate(() => document.getElementById('m').click()); await p.waitForTimeout(900); assert.equal(await note(), '', 'a recorded window that shows keeps the press to itself');
  await p.evaluate(() => document.getElementById('n').click()); await p.waitForTimeout(900); assert.match(await note(), /Forms and checkout/, 'a recorded window with nothing to show gets the note');
  // A recorded press on a submit button that says it buys, with no drawer named (a theme's "Quick look" inside its
  // modal opener): where nothing comes over the window the note shows after all; where its window opens it stays
  // quiet (Tilezone, six cards, 2026-12-23).
  await p.evaluate(() => document.querySelectorAll('[role=status]').forEach((e) => { e.textContent = ''; }));
  await p.evaluate(() => document.getElementById('w').click()); await new Promise((r) => setTimeout(r, 800));
  assert.equal(await note(), '', 'a recorded quick look whose window opens stays quiet');
  await p.evaluate(() => document.getElementById('over').click());
  await p.evaluate(() => document.getElementById('s').click()); assert.equal(await p.evaluate(() => window.sub), 1, 'the recorded press is left to its player');
  await new Promise((r) => setTimeout(r, 800));
  assert.match(await note(), /Forms and checkout/, 'and one that brings nothing over the window shows the note');
  console.log('ok');
  // A play button whose film is a player the copy does not start says so too, with the notes a copy and the viewer carry
  // (Squarespace, 2026-12-29). One inside a link, and a box with no player's address, are left alone.
  const $ = cheerio.load('<section style="height:120px"><div class="ps-video-wrapper" id="ig" data-html="&lt;iframe width=&quot;6&quot; src=&quot;https://www.instagram.com/p/x/embed/&quot;&gt;&lt;/iframe&gt;"><div role="button" tabindex="0" id="pl" style="width:40px;height:40px">Play</div></div><a href="/x"><div class="ps-video-wrapper" id="ln" data-html="&lt;iframe src=&quot;https://www.instagram.com/p/x/embed/&quot;&gt;&lt;/iframe&gt;">a</div></a><div class="ps-video-wrapper" id="no" data-html="">b</div></section>');
  assert.deepEqual(['#ig', '#ln', '#no'].map((q) => otherPlayer($, $(q)[0])), [true, false, false]);
  // On a phone the page's body carries the mark of a recorded menu: the play buttons speak all the same, but for one whose
  // own press was recorded.
  const acts = (t) => cheerio.load(`<body data-pv-at="0"><b data-pv-at="1">Menu</b><div id="v" data-html="&lt;iframe src=&quot;https://www.instagram.com/p/x/embed/&quot;&gt;"><i data-pv-at="2">Play</i></div><script type="application/x-preserve-acts" id="preserve-acts-data">[{"k":"c","t":["${t}"],"ch":{"0":{}}}]</script></body>`);
  assert.deepEqual(['1', '2'].map((t) => { const q = acts(t); return otherPlayer(q, q('#v')[0]); }), [true, false]);
  for (const [name, html] of [['the copy', (x) => x], ['the viewer', currentReplica]]) for (const press of ['click', 'Enter']) {
    await p.setContent('<!doctype html>' + html(`<body>${$('section').parent().html()}${REPLICA_SCRIPT}${NO_PLAYER_SCRIPT}</body>`));
    if (press === 'click') await p.click('#pl'); else { await p.focus('#pl'); await p.keyboard.press('Enter'); }
    await p.waitForTimeout(300); assert.match(await note(), /replica|snapshot/, `${name}, ${press}: the note`); assert.equal(await p.locator('a[href*="player.invalid"]').count(), 0);
  }
} finally { await b.close(); }
