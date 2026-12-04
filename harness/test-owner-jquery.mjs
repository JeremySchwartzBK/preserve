// Custom code stage two: owner code written for jQuery runs on our own copy of jQuery, and owner code that would build
// again what the copy already shows is frozen (steady.mjs). Usage: node test-owner-jquery.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { ownerScriptKind } from './build.mjs';
import { steady } from './steady.mjs';
import { PROFILES, launch } from './lib.mjs';

const kind = (code) => { const $ = cheerio.load(`<body><script>${code}</script></body>`); return ownerScriptKind($, $('script')[0]); };
assert.equal(kind(`document.querySelector('.a').classList.add('b')`), 'plain');
assert.equal(kind(`$(function(){ $('#b a').on('click', function(){ $('section').slideDown() }) })`), 'jquery');
assert.equal(kind(`jQuery(document).ready(function(){})`), 'jquery');
assert.equal(kind('const s = `${a}`; console.log(s)'), 'plain');
assert.equal(kind(`$.getJSON('/api', function(){})`), null, 'jQuery network calls stay out');
assert.equal(kind(`$('.x').load('/other-page .y')`), null);
assert.equal(kind(`$(function(){ Y.use('node') })`), null, 'Squarespace scripts are not in copies');
assert.equal(kind(`Squarespace.afterBodyLoad(Y);`), null);
assert.equal(kind(`(function(rollups, name) { if (!rollups[name]) { rollups[name] = {}; } rollups[name].js = ["https://assets.squarespace.com/universal/scripts-compressed/common-min.en-US.js"]; })(SQUARESPACE_ROLLUPS, 'squarespace-common');`), null, "Squarespace's start-up code in the body is not the owner's");
assert.equal(kind(`SQUARESPACE_ROLLUPS = {};`), null);
assert.equal(kind(`$('#b').click(function(){ window.location.href = '/shop'; })`), null, 'sending the visitor elsewhere stays out');
assert.equal(kind(`$('.r').click(function(){ window.location=$(this).attr('href'); return false; })`), null);
assert.equal(kind(`if (location.hash === '#x') { document.body.classList.add('x') }`), 'plain');
assert.equal(kind(`var _0x270b=['a','b']; (function(_0x1d2e){})(_0x270b)`), null, 'scrambled paid-plugin code is not shipped');
// Half of a pair: code that puts the page root into a state the live page had left by capture (Marine Federal's
// "wf-loading", taken off by Adobe's font loader, which a copy drops) stays out; a state the page still had stays in.
const rootKind = (htmlCls, code) => { const $ = cheerio.load(`<html class="${htmlCls}"><body class="b1"><script>${code}</script></body></html>`); return ownerScriptKind($, $('script')[0]); };
assert.equal(rootKind('js wf-active', `document.documentElement.classList.add('wf-loading')`), null, 'a loading state the page had left stays out');
assert.equal(rootKind('js wf-active', `document.documentElement.classList.add("wf-loading");\n`), null);
assert.equal(rootKind('js wf-loading', `document.documentElement.classList.add('wf-loading')`), 'plain', 'a state the captured page still had stays in');
assert.equal(rootKind('js', `document.body.classList.add('b1')`), 'plain');
assert.equal(rootKind('js', `document.documentElement.classList.add('x'); doMore()`), 'plain', 'code that does more than add a root class is judged as before');

// A stage as the copy step leaves it: Samuel Sparrow-style code that adds links once (already in the copy), and
// Xanadu-style code that opens a section on a click. The copy shows a stand-in phone number; the code holds the real one.
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvjq-'));
fs.mkdirSync(path.join(stage, 'a'));
fs.copyFileSync('vendor/jquery-3.7.1.min.js', path.join(stage, 'a', 'jq.js'));
const wrap = (i, code) => `<script data-pv-owner="${i}" data-pv-lib="jquery">document.addEventListener('DOMContentLoaded',function(){{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{${code}\n}catch(e){}}});</script>`;
const page = `<!doctype html><html><head><script id="preserve-lib-jquery" defer src="a/jq.js"></script></head><body>
<div class="menu"><div class="mobile-custom-info"><p><a href="tel:+15555550100">(555) 555-0100</a></p></div><div class="actions"></div></div>
<a id="btn" href="#">Open</a><section id="s1" style="display:none"><p>Hidden part</p></section>
${wrap(0, `$('<div class="mobile-custom-info"><p><a href="tel:">+44(0)7707326000</a></p></div>').insertBefore('.actions');`)}
${wrap(1, `$('#btn').on('click', function(e){ e.preventDefault(); $('#s1').show(); });`)}
<style>.z9{position:absolute;pointer-events:none;opacity:.5}</style><div class="card"><div class="wrap"><div class="hint z9">swipe</div></div></div><div class="card"><div class="wrap"><div class="hint z9">swipe</div></div></div>
<a id="next" href="#">Next</a><div id="track" data-at="0"></div>
<script data-pv-owner="2">{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math;try{
document.querySelectorAll('.card .wrap').forEach(function(w){ var h=document.createElement('div'); h.className='hint'; h.textContent='swipe'; w.appendChild(h); });
document.getElementById('next').addEventListener('click', function(e){ e.preventDefault(); var t=document.getElementById('track'); t.setAttribute('data-at', String(+t.getAttribute('data-at')+1)); });
}catch(e){}}</script>
</body></html>`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
// The capture, with the owner's own style rules (our own stylesheet has already replaced them in the copy).
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'pvjqs-'));
const ownerCss = `.hint { position: absolute; pointer-events: none; opacity: .5; animation: nudge 2s infinite } .wrap .hint.on { opacity: 1 } @media (max-width: 600px) { .hint { left: 4px } } .sqs-block .hint { color: red } @keyframes nudge { to { transform: translateX(4px) } } @keyframes unused { to { opacity: 0 } } .card { border: 1px solid }`;
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(site, `rendered-${l}.html`), `<html><head><style>${ownerCss}</style></head><body></body></html>`);
// Without the owner's rules at hand, the rebuilt hints would not look like the copy's: that code is frozen instead.
const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'pvjqb-'));
fs.cpSync(stage, bare, { recursive: true });
const repBare = await steady(bare);
assert.ok(!repBare.restarted, 'not restarted when the rebuilt parts would look different');
assert.ok(!/data-pv-owner="2"/.test(fs.readFileSync(path.join(bare, 'desktop.html'), 'utf8')), 'frozen instead');
const rep = await steady(stage, site);
const out = fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8');
assert.ok(!/data-pv-owner="0"/.test(out), 'code that would write the real phone number back in is frozen');
assert.ok(/data-pv-owner="1"/.test(out), 'code that waits for a click keeps running');
assert.ok(/preserve-lib-jquery/.test(out), 'jQuery stays while code uses it');
assert.equal(rep.frozen.filter((f) => f.why).length, 2, 'frozen once per layout');
// Breathpod-style code that adds a hint to each card and also drives a carousel: started from the page as it first
// arrived (the hints it built at capture are taken out), so it builds them once and the carousel keeps working.
assert.ok(/data-pv-owner="2"/.test(out), 'code that builds and drives is kept');
assert.equal(rep.restarted?.length, 2, 'restarted once per layout');
const kept = /<style id="preserve-owner-css-2">([\s\S]*?)<\/style>/.exec(out)?.[1] || '';
assert.ok(/\.hint/.test(kept) && /\.wrap \.hint\.on/.test(kept) && /@media/.test(kept) && /@keyframes nudge/.test(kept), 'the owner\'s rules for the parts the code builds come along: ' + kept);
assert.ok(!/sqs|unused|\.card \{/.test(kept), 'and nothing else: ' + kept);
assert.ok(rep.restarted.every((f) => f.styled));

// The kept click code works in a sealed page, on our jQuery.
const browser = await launch();
const http = await import('node:http');
const { policyHeaders } = await import('./policy.mjs');
const srv = http.createServer((q, r) => { const p = path.join(stage, q.url.split('?')[0]); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); } const ext = p.split('.').pop(); r.writeHead(200, { 'content-type': ext === 'html' ? 'text/html' : 'application/javascript', ...policyHeaders(ext) }); fs.createReadStream(p).pipe(r); }).listen(0);
await new Promise((ok) => srv.once('listening', ok));
const pg = await (await browser.newContext({ ...PROFILES.desktop.context })).newPage();
await pg.goto(`http://127.0.0.1:${srv.address().port}/desktop.html`, { waitUntil: 'load' });
assert.equal(await pg.locator('.mobile-custom-info').count(), 1, 'links shown once');
assert.equal(await pg.isVisible('#s1'), false);
await pg.click('#btn');
assert.equal(await pg.isVisible('#s1'), true, 'click opens the section');
assert.equal(await pg.locator('.hint').count(), 2, 'one hint per card');
assert.equal(await pg.locator('.hint').first().evaluate((e) => getComputedStyle(e).position), 'absolute', 'the rebuilt hints carry the owner\'s styling');
await pg.click('#next');
assert.equal(await pg.getAttribute('#track', 'data-at'), '1', 'the carousel code still runs');
await browser.close(); srv.close();
console.log('owner-jquery: ok');
