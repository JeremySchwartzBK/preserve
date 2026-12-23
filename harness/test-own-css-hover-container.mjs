// A hover rule inside @container holds only for an element whose own container is the size the rule asks for, in the
// hover state as at rest (own-css-engine.js captureHover). A theme hides its "add to cart" button when a product
// card's picture is pointed at in cards under 70 px wide; the rule was taken to hold for every card, so in the copy
// the button vanished on the very card being pointed at, where the live store shows it (Vino Disco, Shopify round 4,
// 2026-12-22). Usage: node test-own-css-hover-container.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';

const ENGINE = fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8');
const b = await launch();
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent(`<style>
.card{width:310px;position:relative} .tiny{width:60px;position:relative} .form{container-type:inline-size}
.add{display:flex;opacity:0} .card:hover .add,.tiny:hover .add{opacity:1}
@container (max-width: 70px){.gallery:hover .add{display:none}}
</style>
<div class="card" data-pz=1><div class="gallery" data-pz=2><div class="form" data-pz=3><button class="add" data-pz=4>add to cart</button></div></div></div>
<div class="tiny" data-pz=5><div class="gallery" data-pz=6><div class="form" data-pz=7><button class="add" data-pz=8>add</button></div></div></div>`);
  await page.addScriptTag({ content: ENGINE });
  await page.evaluate(() => window.__oc.hoverTargets(400));
  const at = (t, pz) => page.evaluate(([t, pz]) => Object.fromEntries(((window.__oc.captureHover(t)[pz] || {})[''] || []).map(([k, v]) => [k, v])), [t, pz]);
  const wide = await at(2, 4), narrow = await at(6, 8);
  assert.equal(wide.display, 'flex', 'in a card 310 px wide the button stays when the picture is pointed at: ' + JSON.stringify(wide));
  assert.equal(wide.opacity, '1', 'and shows, by the rule outside the container query: ' + JSON.stringify(wide));
  assert.equal(narrow.display, 'none', 'in a card 60 px wide the rule holds: ' + JSON.stringify(narrow));
  console.log('own-css hover container: ok');
} finally { await b.close(); }
