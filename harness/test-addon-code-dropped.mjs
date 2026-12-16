// SquareKicker's own code is not the site owner's and is not shipped: each of its parts is played by a script of ours
// or is already settled in the saved page (scroll effects, style presets, split padding, the pop-up window's start-up
// call). The owner's own code stays, and so does the add-on's mouse-cursor code, which has no player of ours yet, and
// code that only happens to use a similar name. Usage: node test-addon-code-dropped.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { ownerScriptKind } from './build.mjs';

const s = {
  presets: `var timer;(window.sk_applyPresets = () => {document.querySelectorAll('[class*=sk-preset]').forEach((e) => {e.classList.remove('x')})})();`,
  scroll: `window.SKScrollEffects=(e=>{if(!0!==window.SKScrollEffectsThrottled){window.SKScrollEffectsThrottled=!0;document.querySelectorAll('#skScripts .SKScrollEffect')}});window.addEventListener('scroll',()=>window.SKScrollEffects())`,
  pad: `window.SKSplitPadding=()=>{setTimeout((()=>{document.querySelectorAll("head #SKSplitPaddingCSS").forEach((e=>e.remove()))}),10)},window.addEventListener("load",(()=>window.SKSplitPadding()));`,
  box: `setTimeout(() => { if (typeof window.SKLightbox === 'function' && !window.SKLightbox.initialized) { window.SKLightbox = window.SKLightbox({"lightboxType":"Internal"}) } }, 100)`,
  cursors: `window.SKMouseCursorsRunning=false;document.addEventListener('mousemove',function(e){var c=document.querySelector('.sk-cursor');if(c)c.style.transform='translate('+e.clientX+'px,'+e.clientY+'px)'})`,
  own: `var t=document.querySelector('h1');if(t)t.textContent=t.textContent.toUpperCase()`,
  skus: `var SKUList=['a','b'];document.querySelectorAll('.price').forEach(function(p,i){p.setAttribute('title',SKUList[i]||'')})`,
};
const $ = cheerio.load(`<body><h1>Hi</h1>${Object.entries(s).map(([id, t]) => `<script id="${id}">${t}</script>`).join('')}</body>`);
const kind = Object.fromEntries(Object.keys(s).map((id) => [id, ownerScriptKind($, $('#' + id)[0], new Set())]));
assert.deepEqual([kind.presets, kind.scroll, kind.pad, kind.box], [null, null, null, null], 'the add-on\'s code is dropped: ' + JSON.stringify(kind));
assert.ok(kind.cursors, 'its mouse-cursor code is kept for now');
assert.ok(kind.own && kind.skus, 'the owner\'s own code is kept: ' + JSON.stringify(kind));
console.log('addon-code-dropped: ok');
