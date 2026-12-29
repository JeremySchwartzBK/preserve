// A widget frame whose stylesheet comes from yet another site (no CORS, so the frame's own cssRules can't be read) is
// saved with that stylesheet: Borrachito's OpenTable booking widget was saved unstyled (2026-11-30, gap row 105).
// Usage: node test-frame-ext-css.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { saveFrames } from './frames.mjs';

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'frext-'));
fs.mkdirSync(path.join(out, 'frames'), { recursive: true }); fs.mkdirSync(path.join(out, 'raw'), { recursive: true });
const CSS = '.book{background:rgb(255,181,171);color:rgb(0,75,152);padding:12px}.logo{background:url(img/logo.png)}';
fs.writeFileSync(path.join(out, 'raw', 'w.css'), CSS);
const manifest = { 'https://cdn.test/w/w.css': { status: 200, file: 'w.css', ct: 'text/css' } };

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 800, height: 600 } });
await ctx.route('**/*', (rt) => {
  const u = rt.request().url();
  if (u.startsWith('https://site.test/')) return rt.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><iframe src="https://widget.test/book" width="300" height="200"></iframe></body>' });
  if (u.startsWith('https://widget.test/')) return rt.fulfill({ contentType: 'text/html', body: '<html><head><link rel="stylesheet" href="https://cdn.test/w/w.css" media="screen"><style>body{margin:0}</style></head><body><button class="book">Find a table</button><i class="logo"></i></body></html>' });
  if (u === 'https://cdn.test/w/w.css') return rt.fulfill({ contentType: 'text/css', body: CSS });
  return rt.abort();
});
const p = await ctx.newPage();
await p.goto('https://site.test/'); await p.waitForTimeout(500);
const live = await p.frames()[1].evaluate(() => getComputedStyle(document.querySelector('.book')).backgroundColor);
assert.equal(live, 'rgb(255, 181, 171)', 'the widget draws with its stylesheet');
const info = {};
const n = await saveFrames(p, out, 'desktop', info, manifest, ctx.request);
assert.equal(n, 1, 'the frame is saved: ' + JSON.stringify(info.frames));
const saved = JSON.parse(fs.readFileSync(path.join(out, 'frames', 'desktop-0.json'), 'utf8'));
const css = saved.states[0].css;
assert.ok(!css.includes('pv-ext'), 'no marker left');
assert.ok(/@media screen\{[^]*\.book\{background:rgb\(255,181,171\)/.test(css), 'the other site\'s stylesheet is in the saved frame, under its media: ' + css.slice(0, 300));
assert.ok(!css.includes('img/logo.png'), 'its relative addresses were resolved (then saved or dropped), never left relative');
// A frame with no address that the page's own code wrote into (a shop add-on draws its products in one) is saved
// too; one it left empty is not. PRESERVE_OFF=framesWritten: neither is, as before.
{
  const PAGE2 = `<body style="margin:0"><iframe id="shop" width="300" height="200"></iframe><iframe id="empty" width="300" height="50"></iframe>
<script>var d=document.getElementById('shop').contentDocument;d.open();d.write('<style>.p{color:rgb(1,2,3)}</style><div class="p" role="button" tabindex="0" style="cursor:pointer"><img alt="" width="80" height="80" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">Unisex T-Shirt $25.00</div>');d.close();
d.querySelector('.p').onclick=function(){document.documentElement.classList.add('modal-is-active');var w=d.createElement('div');w.setAttribute('role','dialog');w.style.cssText='position:fixed;inset:0;background:#fff';w.textContent='Choose a size for the shirt';d.body.appendChild(w)}</script></body>`;
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const o2 = fs.mkdtempSync(path.join(os.tmpdir(), 'frwr-')); fs.mkdirSync(path.join(o2, 'frames'), { recursive: true }); fs.mkdirSync(path.join(o2, 'raw'), { recursive: true });
    const c2 = await b.newContext({ viewport: { width: 800, height: 600 } });
    await c2.route('**/*', (rt) => (rt.request().url().startsWith('https://shop.test/') ? rt.fulfill({ contentType: 'text/html', body: PAGE2 }) : rt.abort()));
    const p2 = await c2.newPage(); await p2.goto('https://shop.test/'); await p2.waitForTimeout(300);
    const i2 = {}; const k = await saveFrames(p2, o2, 'desktop', i2, {}, c2.request);
    const marked = await p2.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => f.getAttribute('data-preserve-frame')));
    const locked = await p2.evaluate(() => document.documentElement.classList.contains('modal-is-active'));
    const st = k ? JSON.parse(fs.readFileSync(path.join(o2, 'frames', 'desktop-0.json'), 'utf8')) : null;
    delete process.env.PRESERVE_OFF; await c2.close(); fs.rmSync(o2, { recursive: true, force: true });
    return { k, marked, st, locked };
  };
  const on = await run();
  assert.equal(on.k, 1, 'the written frame is saved, the empty one is not');
  assert.deepEqual(on.marked, ['desktop-0', null], 'and marked on the page');
  assert.ok(/Unisex T-Shirt/.test(on.st.states[0].body) && /rgb\(1, ?2, ?3\)/.test(on.st.states[0].css), 'with its words and its styles: ' + JSON.stringify(on.st.states[0]).slice(0, 300));
  // Its code runs in the page, so nothing in it is pressed: a press would leave the page itself under an open window.
  assert.equal(on.locked, false, 'the page is not left locked by a press in the frame');
  assert.equal((await run('framesWrittenStill')).locked, true, 'with that rule off it is (the test sees what it means to)');
  const off = await run('framesWritten');
  assert.equal(off.k, 0, 'with the rule off it is left, as before');
}
// A press that swaps the widget's whole view and has the page lay the frame over the screen does not leave it there: the
// frame is saved in the place it had (a ticket seller's trip card, 2026-12-29). PRESERVE_OFF=frameBoxBack: it stays.
{
  const SITE = `<body style="margin:0"><iframe src="https://tickets.test/w" style="border:0;width:300px;height:200px"></iframe><script>addEventListener('message',function(){document.querySelector('iframe').style.cssText='border:0;position:fixed;inset:0;width:100vw;height:100vh'})</script></body>`;
  const W = `<body style="margin:0"><div id="r"><h3>Moab trip</h3><button type="button" style="width:200px;height:40px">Get tickets</button></div><script>document.querySelector('button').onclick=function(){document.getElementById('r').innerHTML='<h3>How many people are coming?</h3>';parent.postMessage(1,'*')}</script></body>`;
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'frameBoxBack'; else delete process.env.PRESERVE_OFF;
    const o3 = fs.mkdtempSync(path.join(os.tmpdir(), 'frbx-')); fs.mkdirSync(path.join(o3, 'frames'), { recursive: true }); fs.mkdirSync(path.join(o3, 'raw'), { recursive: true });
    const c3 = await b.newContext({ viewport: { width: 800, height: 600 } });
    await c3.route('**/*', (rt) => rt.fulfill({ contentType: 'text/html', body: rt.request().url().startsWith('https://tickets.test/') ? W : SITE }));
    const p3 = await c3.newPage(); await p3.goto('https://site.test/'); await p3.waitForTimeout(300);
    const i3 = {}; await saveFrames(p3, o3, 'desktop', i3, {}, c3.request);
    const box = await p3.evaluate(() => { const f = document.querySelector('iframe'); return [f.offsetWidth, f.offsetHeight, getComputedStyle(f).position]; });
    const st = JSON.parse(fs.readFileSync(path.join(o3, 'frames', 'desktop-0.json'), 'utf8'));
    delete process.env.PRESERVE_OFF; await c3.close(); fs.rmSync(o3, { recursive: true, force: true });
    return { box, text: st.states[0].text, h: st.height };
  };
  const on = await run(false);
  assert.deepEqual(on.box, [300, 200, 'static'], 'the frame is back in its place: ' + JSON.stringify(on));
  assert.ok(/Moab trip/.test(on.text) && on.h === 200, 'and saved as it opened');
  const was = await run(true);
  assert.deepEqual(was.box, [800, 600, 'fixed'], 'with the rule off it stays over the screen: ' + JSON.stringify(was));
}
// A border set from a variable, its color alone set again after it: the browser reads that rule back with the width and
// style empty, so the stylesheet is saved as written, from a file and from a <style> alike. PRESERVE_OFF=frameCssAsWritten
{
  const rule = (c) => `:root{--b:2px solid red}.${c}{border:var(--b);border-color:var(--c,rgb(1,2,3))}`;
  const run = async (off) => {
    if (off) process.env.PRESERVE_OFF = 'frameCssAsWritten'; else delete process.env.PRESERVE_OFF;
    const o4 = fs.mkdtempSync(path.join(os.tmpdir(), 'frvr-')); fs.mkdirSync(path.join(o4, 'frames'), { recursive: true }); fs.mkdirSync(path.join(o4, 'raw'), { recursive: true });
    fs.writeFileSync(path.join(o4, 'raw', 'c.css'), rule('one'));
    const c4 = await b.newContext({ viewport: { width: 800, height: 600 } });
    await c4.route('**/*', (rt) => { const u = rt.request().url(); return u.endsWith('c.css') ? rt.fulfill({ contentType: 'text/css', body: rule('one') }) : rt.fulfill({ contentType: 'text/html', body: u.startsWith('https://w.test/') ? `<head><link rel="stylesheet" href="/c.css"><style>${rule('two')}</style></head><body><p class="one">Card one</p><p class="two">Card two</p></body>` : '<body><iframe src="https://w.test/" width="300" height="200"></iframe></body>' }); });
    const p4 = await c4.newPage(); await p4.goto('https://site.test/'); await p4.waitForTimeout(300);
    await saveFrames(p4, o4, 'desktop', {}, { 'https://w.test/c.css': { status: 200, file: 'c.css', ct: 'text/css' } }, c4.request);
    const st = JSON.parse(fs.readFileSync(path.join(o4, 'frames', 'desktop-0.json'), 'utf8')).states[0];
    await p4.setContent(`<style>${st.css}</style>${st.body}`);
    const w = await p4.evaluate(() => ['.one', '.two'].map((q) => getComputedStyle(document.querySelector(q)).borderTopWidth));
    delete process.env.PRESERVE_OFF; await c4.close(); fs.rmSync(o4, { recursive: true, force: true }); return w;
  };
  assert.deepEqual(await run(false), ['2px', '2px'], 'both cards keep their outline');
  assert.deepEqual(await run(true), ['0px', '0px'], 'with the rule off it is lost');
}
await b.close();
fs.rmSync(out, { recursive: true, force: true });
console.log('frame ext css: ok');
process.exit(0);
