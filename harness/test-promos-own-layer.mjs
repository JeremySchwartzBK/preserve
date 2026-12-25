// A window of the site's own that one of its controls opens is not a marketing pop-up. Mackage's "Choose options"
// window (a dialog over a dimmed page) stood open from our own press when pop-ups were looked for, was marked, and
// the copy dropped it: the one button whose press we had recorded did nothing (Shopify working set, 2026-12-23).
// A marked layer that a control names as what it controls loses the mark; a sign-up window nothing names keeps it.
// Usage: node test-promos-own-layer.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markPromos, keepOwnLayers } from './lib.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
try {
  const WIN = (id, inside, at) => `<div id="${id}" role="dialog" aria-modal="true" ${at ? 'data-pv-at="5"' : ''} style="position:fixed;inset:0;z-index:999"><div style="position:absolute;inset:0;background:rgba(0,0,0,.4)"></div><div style="position:absolute;left:340px;top:120px;width:600px;height:460px;background:#fff">${inside}<button aria-label="Close">x</button></div></div>`;
  const QUICK = WIN('quick', '<h2>Clyde coat</h2><p>Pick a size</p><form><select><option>S</option></select><input type="email" name="email" placeholder="Email me when back"><button>Add to cart</button></form>', true);
  const SIGNUP = WIN('signup', '<h2>Sign-up</h2><p>Subscribe for the latest in private shopping.</p><form><input type="email" name="email"><button>Subscribe</button></form>', true);
  const run = async (win, args) => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.setContent(`<!doctype html><style>body{margin:0}</style><header style="height:60px">Shop <button>Menu</button></header><main><h1>New season</h1>${'<p>Four products and a story.</p>'.repeat(40)}<button aria-controls="quick" data-pv-at="6">Choose options</button><button aria-controls="plain">Size guide</button></main>${win}`);
    await p.evaluate(markPromos);
    const before = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id).filter(Boolean).sort());
    const n = await p.evaluate(keepOwnLayers, args);
    const after = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id).filter(Boolean).sort());
    await p.close(); return { before, n, after };
  };
  const q = await run(QUICK, [true, false]);
  assert.deepEqual(q.before, ['quick'], `the made-up page's open window is taken for a pop-up (${q.before})`);
  assert.deepEqual([q.n, q.after], [1, []], 'the window a recorded control opens keeps its place');
  const u = await run(SIGNUP, [true, false]);
  assert.deepEqual([u.before, u.n, u.after], [['signup'], 0, ['signup']], 'a sign-up window nothing names stays marked');
  const f = await run(QUICK.replace(' data-pv-at="5"', ''), [true, false]);
  assert.deepEqual([f.n, f.after], [0, ['quick']], 'asked for recorded ones only, a window with no recorded press is left alone');
  assert.equal((await run(QUICK.replace(' data-pv-at="5"', ''), [false, true])).n, 1, 'during the press pass, a freshly marked window that a control names is kept');
  // A drawer a plain link opens (nothing names it), changed by a recorded press: kept during the press pass, with the
  // rule off or outside the pass left marked.
  assert.deepEqual([(await run(SIGNUP, [false, true, true])).n, (await run(SIGNUP, [false, true, true])).after], [1, []], 'a freshly marked layer that a recorded press changes is kept');
  assert.deepEqual((await run(SIGNUP, [false, true, false])).after, ['signup'], 'left marked with the rule off');
  assert.deepEqual((await run(SIGNUP.replace(' data-pv-at="5"', ''), [false, true, true])).after, ['signup'], 'a layer no press of ours changed stays marked');
  // Once the presses are saved: the layer a saved press changes from a control outside it is kept; one changed only
  // from inside itself (its own close button) stays marked.
  const saved = async (t) => { const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.setContent(`<!doctype html><style>body{margin:0}</style><header style="height:60px">Shop <a href="#" data-pv-at="6">Menu</a></header><main><h1>New season</h1>${'<p>Four products and a story.</p>'.repeat(40)}</main>${SIGNUP.replace('<button aria-label="Close">', '<button aria-label="Close" data-pv-at="7">')}<script type="application/x-preserve-acts" id="preserve-acts-data">[{"k":"c","t":["${t}"],"ch":{"5":{"c":[["active"],[]]}},"add":[],"u":{"again":true}}]</scr` + `ipt>`);
    await p.evaluate(markPromos); const n = await p.evaluate(keepOwnLayers, [true, false, true]);
    const after = await p.evaluate(() => [...document.querySelectorAll('[data-preserve-promo]')].map((e) => e.id).filter(Boolean)); await p.close(); return [n, after]; };
  assert.deepEqual(await saved('6'), [1, []], 'a layer a saved press opens from a control outside it is kept');
  assert.deepEqual(await saved('7'), [0, ['signup']], 'a layer changed only by its own close button stays marked');
  console.log('promos own layer: ok');
  // A layer a press adds is kept hidden until that press (its own display in data-pv-hide). Losing the pop-up mark
  // must not show it: Little Cup Coffee's first Instagram film window was saved open over the whole phone page.
  {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.setContent(`<!doctype html><body><button aria-controls="film" data-pv-at="6">Open</button><div id="film" data-pv-at="5" data-pv-hide="" data-preserve-promo="1" style="display: none !important;position:fixed;inset:0">Film</div>
      <div id="menu" data-pv-at="7" data-preserve-promo="1" style="display: none !important;position:fixed;inset:0">Menu</div><button aria-controls="menu" data-pv-at="8">Menu</button></body>`);
    const n = await p.evaluate(keepOwnLayers, [true, false, true]);
    const got = await p.evaluate(() => ['film', 'menu'].map((id) => [document.getElementById(id).hasAttribute('data-preserve-promo'), getComputedStyle(document.getElementById(id)).display]));
    assert.equal(n, 2); assert.deepEqual(got, [[false, 'none'], [false, 'block']], 'the layer hidden until its press stays hidden; the other shows again: ' + JSON.stringify(got));
    await p.close();
  }
  // A layer that stood there as a pop-up before any press stays one, though a recorded press changes it too: a
  // theme's shared backdrop behind its newsletter pop-up, which the search button also raises (Little Big Bikes).
  {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await p.setContent(`<!doctype html><body><button data-pv-at="9">Search</button><div id="shade" data-pv-at="12" data-preserve-promo="1" style="display: none !important;position:fixed;inset:0;background:rgba(0,0,0,.3)"></div>
      <div id="drawer" data-pv-at="13" data-preserve-promo="1" style="display: none !important;position:fixed;inset:0">Menu</div>
      <script type="application/x-preserve-acts" id="preserve-acts-data">[{"k":"c","t":["9"],"ch":{"12":{"s":{"z-index":["8888","9998"]}},"13":{"c":[[],["open"]]}}}]</script></body>`);
    await p.evaluate(() => { document.getElementById('shade').__pvPromoRest = 1; });
    const n = await p.evaluate(keepOwnLayers, [true, false, true, true]);
    const got = await p.evaluate(() => ['shade', 'drawer'].map((id) => document.getElementById(id).hasAttribute('data-preserve-promo')));
    assert.equal(n, 1); assert.deepEqual(got, [true, false], 'the backdrop that was a pop-up at rest keeps its mark; the drawer a press opened loses it');
    assert.equal(await p.evaluate(keepOwnLayers, [true, false, true, false]), 1, 'rule off: the backdrop loses its mark too');
    await p.close();
  }
  // A window that is only another site's frame is not given back because a press of ours opened it (a chat app's
  // window over the whole phone: Yellowbox Shoes); a drawer of the site's own still is.
  {
    const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
    await p.setContent(`<!doctype html><body><div id="chat" data-pv-at="9" data-preserve-promo="1" style="position:fixed;inset:0"><iframe title="Chat" style="width:100%;height:100%"></iframe><button aria-label="Close"></button></div>
      <div id="drawer" data-pv-at="13" data-preserve-promo="1" style="position:fixed;inset:0"><a href="/shop">Shop all the things we make</a><a href="/about">About the people behind it</a></div></body>`);
    assert.equal(await p.evaluate(keepOwnLayers, [false, true, true, true, true]), 1);
    assert.deepEqual(await p.evaluate(() => ['chat', 'drawer'].map((id) => document.getElementById(id).hasAttribute('data-preserve-promo'))), [true, false], 'the chat frame stays marked; the drawer is given back');
    assert.equal(await p.evaluate(keepOwnLayers, [false, true, true, true, false]), 1, 'rule off: the chat window is given back too');
    // ...and a window that holds a film's player is the page's own (a play button's film window).
    await p.evaluate(() => { document.getElementById('chat').setAttribute('data-preserve-promo', '1'); window.__pvFilm = (n) => n.tagName === 'IFRAME' && n.title === 'Film'; const d = document.createElement('div'); d.id = 'film'; d.setAttribute('data-pv-at', '20'); d.setAttribute('data-preserve-promo', '1'); d.innerHTML = '<iframe title="Film"></iframe>'; document.body.appendChild(d); });
    assert.equal(await p.evaluate(keepOwnLayers, [false, true, true, true, true]), 1, 'the film window is given back');
    assert.deepEqual(await p.evaluate(() => ['chat', 'film'].map((id) => document.getElementById(id).hasAttribute('data-preserve-promo'))), [true, false]);
    await p.close();
  }
} finally { await browser.close(); }
