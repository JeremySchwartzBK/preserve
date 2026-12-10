// Owner code that calls a library the page loaded from a public code host (Sander Martens' cards tilt toward the
// pointer with VanillaTilt from cdnjs, gap row 121) keeps the capture's copy of that library, so the call finds it.
// Libraries no kept owner code uses, plugin builds, jQuery and files the capture didn't save stay out.
// Usage: node test-owner-libs.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { ownerLibs, buildVariant } from './build.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-ol-'));
fs.mkdirSync(path.join(dir, 'raw'));
const files = {
  'https://cdnjs.cloudflare.com/ajax/libs/vanilla-tilt/1.8.1/vanilla-tilt.js': ['tilt', 'var VanillaTilt=(function(){class VanillaTilt{static init(els){for(const e of els)e.dataset.tilted="1"}}if(typeof document!=="undefined"){window.VanillaTilt=VanillaTilt}return VanillaTilt}());'],
  'https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js': ['swiper', 'var Swiper=function(){var t={};t.scale=function(){};t.blur=function(){};return function(){}}();'],
  'https://cdn.jsdelivr.net/gh/someone/plugin@1/plugin.min.js': ['plug', 'window.Tilter={go(){}};'],
  'https://unpkg.com/jquery@3.7.1/dist/jquery.min.js': ['jq', 'window.jQuery=window.$=function(){};'],
  // A library whose own promise fails on the stand-in page after the script has returned must not end the build.
  'https://cdn.jsdelivr.net/npm/late@1/late.min.js': ['late', 'var Late=function(){};(async function(){return new URL("x")})();'],
};
// Webflow serves GSAP and its add-ons from its own files host; a site's other files there are not libraries.
files['https://cdn.prod.website-files.com/gsap/3.15.0/ScrollTrigger.min.js'] = ['st', 'var ScrollTrigger=function(){};ScrollTrigger.create=function(){};'];
files['https://cdn.prod.website-files.com/64aa/js/webflow.abc.js'] = ['wf', 'var Webflow={push(){}};'];
const manifest = {};
for (const [u, [f, t]] of Object.entries(files)) { fs.writeFileSync(path.join(dir, 'raw', f), t); manifest[u] = { status: 200, ct: 'application/javascript', file: f, type: 'script' }; }
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
const OWNER = `window.SKTilt=(s,o)=>{document.addEventListener('DOMContentLoaded',()=>VanillaTilt.init(document.querySelectorAll(s),o))};SKTilt('#card',{max:10});Tilter.go();`;
const page = (owner) => `<html><head>
<script src="https://cdnjs.cloudflare.com/ajax/libs/vanilla-tilt/1.8.1/vanilla-tilt.js"></script>
<script src="https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js"></script>
<script src="https://cdn.jsdelivr.net/gh/someone/plugin@1/plugin.min.js"></script>
<script src="https://unpkg.com/jquery@3.7.1/dist/jquery.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.2/gsap.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/late@1/late.min.js"></script>
<link rel="stylesheet" href="https://cdn.site-files.com/site.css" integrity="sha384-abc" crossorigin="anonymous">
</head><body><div id="card">Card</div><script>${owner}</script></body></html>`;
const libs = (html) => { const $ = cheerio.load(html); return [...ownerLibs($, dir)].map((el) => $(el).attr('src')); };
assert.deepEqual(libs(page(OWNER)), ['https://cdnjs.cloudflare.com/ajax/libs/vanilla-tilt/1.8.1/vanilla-tilt.js'], 'only the library the owner code calls');
assert.deepEqual(libs(page(OWNER + 'new Swiper(".s",{});gsap.to("#card",{x:1});')).sort(), ['https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/vanilla-tilt/1.8.1/vanilla-tilt.js'], 'a library the capture didn\'t save (gsap here) stays out');
assert.deepEqual(libs(page(`var VanillaTilt={init(){}};VanillaTilt.init([]);`)), [], 'code that defines the name itself needs no library');
assert.deepEqual(libs(page(`document.querySelectorAll('#card').forEach((e)=>e.remove());`)), [], 'code that calls no library keeps none');
assert.deepEqual(libs(page(`document.getElementById('card').style.transform='scale(1.1) blur(2px)'; // VanillaTilt.init() later`)), [], 'names in strings and comments are not calls');

// An add-on the code only hands over by name (gsap.registerPlugin(ScrollTrigger)) is kept, from Webflow's host too.
{
  const wf = (owner) => `<html><head><script src="https://cdn.prod.website-files.com/gsap/3.15.0/ScrollTrigger.min.js"></script><script src="https://cdn.prod.website-files.com/64aa/js/webflow.abc.js"></script></head><body><div id="card">Card</div><script>${owner}</script></body></html>`;
  assert.deepEqual(libs(wf(`document.addEventListener('DOMContentLoaded',()=>{gsap.registerPlugin(ScrollTrigger);Webflow.push(()=>{})});`)), ['https://cdn.prod.website-files.com/gsap/3.15.0/ScrollTrigger.min.js'], 'the add-on is kept, the platform\'s own script is not');
  assert.deepEqual(libs(wf(`document.getElementById('card').addEventListener('click',(Event)=>{});`)), [], 'a name the code declares or never hands over keeps nothing');
}
// An add-on asked for by a setting alone (scrollTrigger: {...}), and a library that reads the page's own classes while
// it loads (SplitType's Element.prototype.append), are both kept (Innovators Uncensored, Webflow round 1).
{
  fs.writeFileSync(path.join(dir, 'raw', 'split'), '!function(t,e){(t=typeof globalThis!="undefined"?globalThis:t||self).SplitType=e()}(this,function(){var a=Element.prototype.append,n=Node.prototype.contains;return function SplitType(){}});');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); m['https://unpkg.com/split-type'] = { status: 200, ct: 'application/javascript', file: 'split', type: 'script' };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m));
  const pg = (owner) => `<html><head><script src="https://cdn.prod.website-files.com/gsap/3.15.0/ScrollTrigger.min.js"></script><script src="https://unpkg.com/split-type"></script></head><body><div id="card">Card</div><script>${owner}</script></body></html>`;
  assert.deepEqual(libs(pg(`const words=new SplitType(".t",{types:"words"});gsap.timeline().from(words.words,{opacity:0.2,scrollTrigger:{trigger:".s",scrub:2}});`)).sort(), ['https://cdn.prod.website-files.com/gsap/3.15.0/ScrollTrigger.min.js', 'https://unpkg.com/split-type'], 'both are kept');
  assert.deepEqual(libs(pg(`var o={x:1};o.scrollTrigger=2;document.title="scrollTrigger: on";`)), [], 'the setting\'s name elsewhere keeps nothing');
}
// Built: the library stays in place (the copy serves the capture's file), the owner code after it is kept.
for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(dir, `rendered-${l}.html`), page(OWNER));
fs.writeFileSync(path.join(dir, 'capture-info.json'), JSON.stringify({ url: 'https://www.site.com/', finalUrl: 'https://www.site.com/' }));
buildVariant(dir, 'frozen-opt', { hosts: [], siteHost: 'www.site.com' });
const out = fs.readFileSync(path.join(dir, 'variants', 'frozen-opt', 'desktop.html'), 'utf8');
assert.ok(/<script[^>]*src="https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/vanilla-tilt\/1\.8\.1\/vanilla-tilt\.js"[^>]*data-pv-ownlib/.test(out), 'the tilt library is kept');
assert.ok(!/swiper-bundle|plugin\.min|jquery\.min\.js|gsap\.min/.test(out), 'the others are dropped');
assert.ok(out.indexOf('vanilla-tilt.js') < out.indexOf('data-pv-owner'), 'the library comes before the code that calls it');
// A file's fingerprint would make the browser refuse the copy's own (rewritten) file.
assert.ok(/site\.css/.test(out) && !/integrity=/.test(out), 'no fingerprint check is left on the copy\'s files');
await new Promise((r) => setTimeout(r, 50)); // the late library's failed promise has surfaced by now
console.log('owner libraries: ok');
process.exit(0);
