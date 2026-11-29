// The header's height for the copy's header padding is read once the header has settled (capture.mjs MARK_HEADER_H0).
// A header that shrinks on scroll was caught growing back after the page was scrolled to the top, so the copy treated
// the rest of the padding as the section's own and kept it when the header shrank (Ryan Matthew Cohn, Nov 29 showcase
// re-run). Usage: node test-capture-header-h0.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MARK_HEADER_H0 } from './capture.mjs';

const browser = await chromium.launch(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {});
const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
await p.setContent(`<!doctype html><style>body{margin:0}header{position:fixed;top:0;left:0;right:0;padding:35px 0;transition:padding .4s linear;background:#000}header.shrink{padding:10px 0}header div{height:20px}</style>
<header id="header" class="shrink"><div></div></header><div style="height:3000px"></div>`);
await p.waitForTimeout(500);
// Back at the top: the header starts growing back to its full 90 pixels.
await p.evaluate(() => document.getElementById('header').classList.remove('shrink'));
await p.waitForTimeout(50);
const early = await p.evaluate(() => document.getElementById('header').getBoundingClientRect().height);
assert.ok(early < 85, `the header is still growing when measured (${early})`);
await p.evaluate(MARK_HEADER_H0);
assert.equal(await p.evaluate(() => document.getElementById('header').getAttribute('data-pv-h0')), '90', 'its settled height is kept');
await browser.close();
console.log('capture-header-h0: ok');
