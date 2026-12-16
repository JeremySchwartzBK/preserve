// A picture fitted inside a cell wider than itself keeps the picture's shape at every width: Squarespace writes its
// height as 100% and its width in pixels (the picture's width at the cell's height). The copy kept the capture width,
// so Orestis Georgiou's hero words stayed 715 px wide at 2560 instead of 971 (Dec 7 audit, gap row 136).
// Usage: node test-fit-width-box.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { FLUID_IMAGE_SCRIPT } from './build.mjs';
const page = (cellH) => `<style>.c{width:1596px;height:${cellH}px}.fluid-image-container{width:714.688px;height:100%}</style><div class="c"><div class="fluid-image-component-root image-component-container-fit" style="height:100%;--image-component-native-aspect-ratio:1.7221;--image-component-container-height:100%;--image-component-container-width:714.688px"><div class="fluid-image-container"></div></div></div>`;
const b = await launch();
try {
  const size = (p) => p.evaluate(() => { const q = document.querySelector('.fluid-image-container').getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; });
  let p = await b.newPage({ viewport: { width: 2560, height: 900 } });
  await p.setContent(page(564) + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.deepEqual(await size(p), [971, 564], 'width follows the cell height at a wider window');
  await p.close();
  // A cell narrower than the picture at its height: the cell's width.
  p = await b.newPage({ viewport: { width: 2560, height: 900 } });
  await p.setContent(page(1200) + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.equal((await size(p))[0], 1596, 'no wider than the cell');
  await p.close();
  // At the capture width the written width stays.
  p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.setContent(page(564) + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.equal((await size(p))[0], 715, 'capture width kept');
  await p.close();
  // Three fitted pictures side by side in a row that is only as tall as its content, each still at its capture size:
  // every one is let go before any is measured, so none is held at the old size by the ones beside it (The
  // Cotswilds' partner logos at 1024 px came out 85 px for two of three, 77 on the live page; gap row 225).
  p = await b.newPage({ viewport: { width: 1024, height: 900 } });
  const cell = '<div><div class="fluid-image-component-root image-component-container-fit" style="height:100%;--image-component-native-aspect-ratio:1;--image-component-container-height:100%;--image-component-container-width:100px"><div class="fluid-image-container" style="width:100px;height:100px"></div></div></div>';
  await p.setContent(`<div id="row" style="display:grid;grid-template-columns:repeat(3,134px);grid-template-rows:minmax(77px,auto)">${cell}${cell}${cell}</div>` + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.fluid-image-container')].map((e) => Math.round(e.getBoundingClientRect().height))), [77, 77, 77], 'each comes out at the row\'s own height');
  await p.close();
  // A picture cut to a shape (cover, shape 1.5 times as tall as wide): width from the cell's height and the shape.
  p = await b.newPage({ viewport: { width: 1920, height: 900 } });
  await p.setContent(page(935).replace('image-component-container-fit"', '" data-pv-mask-r="1.5003"').replace('714.688px;height:100%', '510.667px;height:100%').replace('714.688px"', '510.667px"') + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.deepEqual(await size(p), [623, 935], 'a shaped picture keeps its shape at a wider window (Fred\'s burger)');
  await p.close();
  // A narrow cell: as wide as the cell, as tall as the shape makes it (Fred's at 1100: 424 x 636 in a 714 px cell).
  p = await b.newPage({ viewport: { width: 1100, height: 900 } });
  await p.setContent(page(714).replace('width:1596px', 'width:424px').replace('image-component-container-fit"', '" data-pv-mask-r="1.5003"') + FLUID_IMAGE_SCRIPT(1440)); await p.waitForTimeout(200);
  assert.deepEqual(await size(p), [424, 636], 'as wide as the cell, shape kept');
  console.log('fit-width-box: ok');
} finally { await b.close(); }
