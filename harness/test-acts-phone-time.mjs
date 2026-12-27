// The time a layout's controls are tried for: a phone layout gets the desktop's two minutes on platforms other than
// Squarespace, where a store's phone page has as many controls as its desktop page (Hikeep, Shopify round 5,
// 2026-12-26), and keeps its one minute on Squarespace and with the rule off. Usage: node test-acts-phone-time.mjs
import assert from 'node:assert/strict';
const { actsTime } = await import('./interact.mjs');
const was = { p: process.env.PRESERVE_PLATFORM, o: process.env.PRESERVE_OFF };
try {
  delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
  assert.equal(actsTime('desktop'), 120000); assert.equal(actsTime('mobile'), 60000, 'Squarespace phone layouts keep their minute');
  process.env.PRESERVE_PLATFORM = 'shopify';
  assert.equal(actsTime('mobile'), 240000, "a store's phone layout gets the desktop's time"); assert.equal(actsTime('desktop'), 240000, 'and both get four minutes');
  process.env.PRESERVE_OFF = 'phoneActsTime,actsLonger';
  assert.equal(actsTime('mobile'), 60000, 'with the rule off, a minute again');
  console.log('ok: phone layouts on other platforms get the desktop time');
} finally { for (const [k, n] of [['p', 'PRESERVE_PLATFORM'], ['o', 'PRESERVE_OFF']]) { if (was[k] == null) delete process.env[n]; else process.env[n] = was[k]; } }
