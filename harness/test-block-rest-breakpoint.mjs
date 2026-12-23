// A Squarespace block's resting pose can differ by layout: what a narrower layout changes (here a shift of 20px on
// phones) is kept beside the main settings under the breakpoint's name. The copy read only the main ones, so on phones
// the block rested where the desktop one does: an arrow drawn over a circle sat 20px beside it (2026-12-23). Both
// readers (hover and appear blocks) now take the settings as they stand at the window's width.
// Usage: node test-block-rest-breakpoint.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { markBlockHovers, markBlockAppears } from './capture.mjs';

const q = (value, unit) => ({ value, unit });
const pose = (rot, scale, opacity, x = 0, y = 0) => ({ rotation: { z: q(rot, 'deg') }, scale: { x: q(scale, '%'), y: q(scale, '%') }, opacity: q(opacity, '%'), offset: { x: q(x, 'px'), y: q(y, 'px') } });
const bp = { breakpointOverrides: { system_mobile: { stretch: false, transforms: { offset: { x: q(20, 'px') } } } }, websitesBreakpoints: [{ id: 'system_desktop', name: 'Desktop' }, { id: 'system_mobile', name: 'Mobile', maxWidth: '767px' }] };
const block = (id, json) => `<div class="fe-block" id="${id}"><script type="application/json" data-block-animations>${JSON.stringify(json)}</script><div style="width:100px;height:100px;background:#36c"></div></div>`;
const html = `<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0">
${block('arrow', { transforms: pose(0, 50, 100), ...bp, animations: [{ trigger: 'hover', triggerElement: 'self', duration: 0.4, transforms: [pose(-40, 50, 100)] }] })}
${block('same', { transforms: pose(0, 50, 100, 5), animations: [{ trigger: 'hover', triggerElement: 'self', duration: 0.4, transforms: [pose(-40, 50, 100)] }] })}
${block('seen', { transforms: pose(0, 70, 100), ...bp, animations: [{ trigger: 'appear', triggerElement: 'self', duration: 0.4, transforms: [pose(0, 100, 0)] }] })}`;

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const read = async (width, off = false) => {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  await page.setContent(html);
  if (off) await page.evaluate(() => { window.__pvNoRestBreakpoints = 1; });
  await page.evaluate(markBlockHovers); await page.evaluate(markBlockAppears);
  const r = await page.evaluate(() => Object.fromEntries(['arrow', 'same', 'seen'].map((id) => { const e = document.getElementById(id); return [id, [e.style.getPropertyValue('--pv-rtx').trim(), e.style.getPropertyValue('--pv-rs').trim()]]; })));
  await page.close(); return r;
};
const phone = await read(390), desk = await read(1440), was = await read(390, true);
assert.deepEqual(phone.arrow, ['20px', '0.5 0.5'], `on a phone the block rests shifted, its other settings kept: ${JSON.stringify(phone.arrow)}`);
assert.deepEqual(desk.arrow, ['0px', '0.5 0.5'], `on desktop it rests as the main settings say: ${JSON.stringify(desk.arrow)}`);
assert.deepEqual(phone.same, ['5px', '0.5 0.5'], 'a block with no layout changes is read as before');
assert.equal(phone.seen[0], '20px', `a block that appears on scroll rests shifted on a phone too: ${JSON.stringify(phone.seen)}`);
assert.equal(desk.seen[0], '0px');
assert.equal(was.arrow[0], '0px', 'switched off, the main settings alone are read');
await browser.close();
console.log('block rest breakpoint: ok');
