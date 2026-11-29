// The first section's padding under a header that shrinks as the page scrolls follows the header, as on the live
// page, even when the page was saved with the full header and the header was measured shrunk (capture.mjs
// MARK_HEADER_H0 reads the padding with the header height; build.mjs HEADER_PAD_SCRIPT). Elaine Tunnat's phone copy kept
// the full header's padding as the page scrolled, so the scroll check called the first section's change lost (Nov 29
// showcase re-run).
// Usage: node test-build-header-pad-pair.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MARK_HEADER_H0 } from './capture.mjs';
import { HEADER_PAD_SCRIPT } from './build.mjs';

const shrink = `<script>function s(){document.querySelector('header').classList.toggle('shrink',scrollY>10)}addEventListener('scroll',s);s()</script>`;
const style = `<style>body{margin:0}header{position:fixed;top:0;left:0;right:0;height:82px;background:#222;z-index:2}header.shrink{height:69px}section{background:#c96;height:600px;box-sizing:content-box}</style>`;
// The live page: Squarespace keeps the padding at the header's height.
const live = `${style}<header></header><section class="page-section" style="padding-top: 82px;"></section><div style="height:2000px"></div>${shrink}
<script>new ResizeObserver(function(){document.querySelector('section').style.paddingTop=document.querySelector('header').getBoundingClientRect().height+'px'}).observe(document.querySelector('header'))</script>`;
const b = await chromium.launch({ executablePath: process.env.PRESERVE_CHROMIUM || undefined });
const page = await b.newPage({ viewport: { width: 390, height: 800 } });
await page.setContent(live);
// Saved at the top (full header), measured once the page had scrolled (shrunk header).
await page.evaluate(() => scrollTo(0, 300)); await page.waitForTimeout(300);
await page.evaluate(MARK_HEADER_H0);
const marks = await page.evaluate(() => ({ h0: document.querySelector('header').getAttribute('data-pv-h0'), p0h: document.querySelector('section').getAttribute('data-pv-p0h') }));
assert.deepEqual(marks, { h0: '69', p0h: '69' }, 'the padding is read with the header height');
const copy = `${style}<header data-pv-h0="${marks.h0}"></header><section class="page-section" data-pv-hpad="" data-pv-p0h="${marks.p0h}" style="padding-top: 82px;"></section><div style="height:2000px"></div>${shrink}${HEADER_PAD_SCRIPT(390)}`;
await page.goto('about:blank'); await page.setContent(copy); await page.waitForTimeout(300);
const pad = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('section')).paddingTop));
assert.equal(await pad(), 82, 'full padding at the top');
await page.evaluate(() => scrollTo(0, 300)); await page.waitForTimeout(300);
assert.equal(await pad(), 69, 'the shrunk header\'s padding once scrolled, as on the live page');
await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
assert.equal(await pad(), 82, 'and back');
await b.close();
console.log('build header pad pair: ok');
