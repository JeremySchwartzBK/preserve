// Code that begins by importing a module under a short name leans on the page's own table of where such names live,
// which goes with the page's scripts: kept as "owner code", it does nothing but put an error on every load of the
// copy (a theme's start-up call for its header on Vino Disco: "Failed to resolve module specifier"; Shopify round 4,
// 2026-12-22). Code with no import, and a mention of the word in plain text, are still judged as before.
// Usage: node test-owner-code-bare-import.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { ownerScriptKind } from './build.mjs';

const s = {
  theme: `import { hydrate } from '@theme/section-hydration';\nconst url = new URL(window.location.href); url.searchParams.delete('page'); hydrate('header', url);`,
  side: `import 'some-library';document.body.classList.add('ready')`,
  star: `var a=1;\n  import * as tools from "tools/all"; tools.go(a)`,
  own: `var t=document.querySelector('h1');if(t)t.textContent=t.textContent.toUpperCase()`,
  words: `var note='We import "olive oil" from Italy';document.querySelector('h1').title=note`,
};
const $ = cheerio.load(`<body><h1>Hi</h1>${Object.entries(s).map(([id, t]) => `<script type="module" id="${id}">${t}</script>`).join('')}</body>`);
const kind = Object.fromEntries(Object.keys(s).map((id) => [id, ownerScriptKind($, $('#' + id)[0], new Set())]));
assert.deepEqual([kind.theme, kind.side, kind.star], [null, null, null], 'code that imports a module by a short name is dropped: ' + JSON.stringify(kind));
assert.ok(kind.own && kind.words, 'code with no import is kept: ' + JSON.stringify(kind));
// One driver for one slideshow: code that turns a recorded slideshow on its own timer is dropped, our player turns it
// (Rawls' hero went on and straight back, 2026-12-28). Code that only touches the slideshow, or turns another, stays.
const gal = (cls) => JSON.stringify({ id: 0, auto: 5000, steps: [0, 100, 200].map((x) => [[cls, `transform: translateX(-${x}%);`, '', 0]]) }).replace(/"/g, '&quot;');
const turns = `const s=document.querySelector('.hero__slides');let i=0;setInterval(()=>{i=(i+1)%3;s.style.transform='translateX(-'+i*100+'%)'},5000)`;
const judge = (cls, code) => { const $ = cheerio.load(`<body><section data-pv-gal="${gal(cls)}"><div class="${cls}"></div></section><script>${code}</script></body>`); return ownerScriptKind($, $('script')[0], new Set()); };
process.env.PRESERVE_PLATFORM = 'shopify';
assert.equal(judge('hero__slides', turns), null, 'the second driver goes');
assert.ok(judge('news__slides', turns), 'code for another slideshow stays');
assert.ok(judge('hero__slides', `document.querySelector('.hero__slides').style.outline='0'`), 'code with no timer stays');
delete process.env.PRESERVE_PLATFORM;
console.log('owner-code-bare-import: ok');
