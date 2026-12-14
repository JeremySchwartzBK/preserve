// A picture fitted inside a cell that something around it shrinks with a transform (an add-on that scales a block down)
// is sized from the cell's own size, not its shrunk one: sized from the shrunk one, the picture was shrunk twice
// (service icons 23 px for live's 38 at 1280, 30 for 49 at 1920; gap row 176).
// Usage: node test-fit-scaled-box.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FLUID_IMAGE_SCRIPT } from './build.mjs';
// The cell is 90 x 63 before the scale and holds a square picture: the box is 63 x 63, drawn at 0.6 = 38 px.
const page = (scale) => `<div style="transform:scale(${scale});transform-origin:0 0"><div class="fe-block c" style="width:90px;height:63px"><div class="fluid-image-component-root image-component-container-fit" style="height:100%;--image-component-native-aspect-ratio:1;--image-component-container-height:100%;--image-component-container-width:69px"><div class="fluid-image-container" style="height:100%"></div></div></div></div>`;
const b = await launch();
try {
  const size = (p) => p.evaluate(() => { const e = document.querySelector('.fluid-image-container'), q = e.getBoundingClientRect(); return [e.offsetWidth, Math.round(q.width)]; });
  let p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.setContent(page(0.6) + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.deepEqual(await size(p), [63, 38], 'sized from the cell before the scale, drawn once shrunk');
  await p.close();
  // Nothing scaled: as before, the exact measured size.
  p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.setContent(page(1) + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.deepEqual(await size(p), [63, 63], 'an unscaled cell as before');
  console.log('fit-scaled-box: ok');
} finally { await b.close(); }
