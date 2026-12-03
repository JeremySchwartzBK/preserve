// The first section's top space follows the header even when the header holds page sections of its own (Field Theory's
// mega-menu panels): we used to pick the header's first panel, so the real first section kept its 1440-wide space at
// every width and came out 9 pixels taller at 1024 (Jeremy's review, 2026-11-30). Capture reads the padding of the first
// section outside the header; the build marks that same section for the header-space player (build.mjs, firstSec).
// Usage: node test-build-header-pad-menu.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MARK_HEADER_H0 } from './capture.mjs';

const html = `<style>body{margin:0}header{position:fixed;top:0;left:0;right:0;height:60px;background:#222}</style>
<header><div class="mega-menu"><section class="page-section" id="panel" style="padding-top: 0px;"></section></div></header>
<section class="page-section" id="first" style="padding-top: 60px;"></section><div style="height:1500px"></div>`;
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 1440, height: 800 } });
await page.setContent(html);
await page.evaluate(MARK_HEADER_H0);
const marks = await page.evaluate(() => ({ panel: document.getElementById('panel').getAttribute('data-pv-p0h'), first: document.getElementById('first').getAttribute('data-pv-p0h') }));
assert.deepEqual(marks, { panel: null, first: '60' }, 'the first section outside the header is read: ' + JSON.stringify(marks));
await b.close();
const src = fs.readFileSync(new URL('./build.mjs', import.meta.url), 'utf8');
assert.match(src, /section\.page-section'\)\.filter\(\(_, el\) => !\$\(el\)\.closest\('header'\)\.length\)\.first\(\)/, 'the build marks the same section');
console.log('build header pad menu: ok');
