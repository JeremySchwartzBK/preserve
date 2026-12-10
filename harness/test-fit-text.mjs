// Text a site's code sized in pixels to fill its box (Horizon's big wordmark, Shopify round 2) is marked at capture
// and keeps filling the box in the copy at any width; a heading with a plain written size is left alone.
// Usage: node test-fit-text.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { markFitText } from './capture.mjs';
import { FITTEXT_SCRIPT } from './build.mjs';

const body = `<div class="wrap" style="padding:0 40px"><big-text id="big" style="display:block;line-height:.8;white-space:nowrap;font-size:20px"><span>Billie Rose Teas</span></big-text>
<h2 id="plain" style="font-size:48px;margin:0">A plain heading</h2><h2 id="frac" style="font-size:33.5px;margin:0">Short</h2></div>`;
const theme = `<script>(function(){var e=document.getElementById('big');function fit(){e.style.fontSize='100px';var w=e.firstElementChild.getBoundingClientRect().width;e.style.fontSize=(100*e.clientWidth/w)+'px'}fit();addEventListener('resize',fit)})();</script>`;
const b = await launch();
try {
  const live = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await live.setContent(`<!doctype html><body style="margin:0;font-family:sans-serif">${body}${theme}</body>`);
  assert.equal(await markFitText(live), 1, 'one piece of fitted text');
  const mark = await live.evaluate(() => document.getElementById('big').getAttribute('data-pv-fittext'));
  assert.match(mark, /^s:(0\.99|1\.00)/, 'it fills its own box: ' + mark);
  assert.equal(await live.evaluate(() => document.querySelectorAll('#plain[data-pv-fittext],#frac[data-pv-fittext]').length), 0, 'other headings are not');
  const html = await live.evaluate(() => document.querySelector('.wrap').outerHTML);
  // The copy: none of the theme's code, the size frozen at the capture width, our script added.
  const copy = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await copy.setContent(`<!doctype html><body style="margin:0;font-family:sans-serif">${html}${FITTEXT_SCRIPT}</body>`);
  const fill = () => copy.evaluate(() => { const e = document.getElementById('big'); return e.firstElementChild.getBoundingClientRect().width / e.clientWidth; });
  assert.ok(Math.abs(await fill() - 1) < 0.01, 'fills at the capture width');
  for (const w of [1024, 390]) {
    await copy.setViewportSize({ width: w, height: 900 }); await copy.waitForTimeout(250);
    assert.ok(Math.abs(await fill() - 1) < 0.01, `fills at ${w}: ${await fill()}`);
  }
  assert.equal(await copy.evaluate(() => document.getElementById('plain').style.fontSize), '48px');
  console.log('fit text: ok');
} finally { await b.close(); }
