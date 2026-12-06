// Entrance animations start as soon as any part of the element is on screen, as Squarespace's do (build.mjs
// MOTION_SCRIPT). The Garret Group's two lines along the bottom of the first screen, their top 23 pixels above its edge,
// faded in live and stayed hidden in the copy (Nov 28 showcase re-run). Usage: node test-build-entrance.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MOTION_SCRIPT } from './build.mjs';

const page = `<!doctype html><style>body{margin:0}.preFade{opacity:0;transition:opacity .1s}.preFade.fadeIn{opacity:1}p{margin:0;height:40px}</style>
<div style="height:877px"></div><p class="preFade" id="edge">Since 2014.</p><div style="height:2000px"></div><p class="preFade" id="below">Further down</p>
${MOTION_SCRIPT}`;
const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await p.setContent(page); await p.waitForTimeout(400);
const shown = (id) => p.evaluate((id) => document.getElementById(id).classList.contains('fadeIn'), id);
assert.equal(await shown('edge'), true, 'a line partly on the first screen fades in');
assert.equal(await shown('below'), false, 'one further down waits');
await p.evaluate(() => scrollTo(0, document.getElementById('below').offsetTop - innerHeight + 5)); await p.waitForTimeout(400);
assert.equal(await shown('below'), true, 'and fades in once any of it scrolls on screen');
await browser.close();
console.log('build-entrance: ok');
