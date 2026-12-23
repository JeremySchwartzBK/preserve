// Owner code that holds a section still while the page scrolls under it (GSAP's pin: it wraps the section in a box
// of its own) is started afresh in the copy, and the saved box is taken away so the code can build it again. The moves
// the capture recorded on parts inside the section, measured from that box, go with it: left in, they had nothing to
// be measured from, played thousands of px late and fought the code that moves the same parts (Acova's pinned
// features stood on the first of six with an empty progress bar; Webflow clean test, 2026-12-23). Moves measured from
// another box stay. PRESERVE_OFF=pinInnerMoves. Usage: node test-steady-pin-inner-moves.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { steady } from './steady.mjs';

const css = '.wrap{height:200px;background:#345}.bar{height:8px;background:#0cc}.pin-spacer{padding-bottom:900px}.else{height:300px}';
const owner = `<script data-pv-owner="0">{try{
var w=document.querySelector('.wrap'),s=document.createElement('div');s.className='pin-spacer';w.parentNode.insertBefore(s,w);s.appendChild(w);
}catch(e){}}</scr` + `ipt>`;
const page = `<!doctype html><html><head><style>${css}</style></head><body>
<div class="pin-spacer" data-pv-sa="0"><div class="wrap" data-pv-scroll='[[0,"none",1]]'><div class="bar" data-pv-scroll='[[0,"matrix(0, 0, 0, 1, 0, 0)",1],[900,"none",1]]' data-pv-scroll-a="0" data-pv-scroll-s="300" data-pv-scroll-vis=""></div></div></div>
<div class="else" data-pv-sa="1"><p class="far" data-pv-scroll='[[0,"none",1],[300,"matrix(1, 0, 0, 1, 0, 40)",1]]' data-pv-scroll-a="1">Words</p></div>${owner}</body></html>`;
const run = async (off) => {
  if (off) process.env.PRESERVE_OFF = 'pinInnerMoves'; else delete process.env.PRESERVE_OFF;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pvpin-'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(stage, `${l}.html`), page);
  const site = fs.mkdtempSync(path.join(os.tmpdir(), 'pvpins-'));
  for (const l of ['desktop', 'mobile']) fs.writeFileSync(path.join(site, `rendered-${l}.html`), `<html><head><style>${css}</style></head><body></body></html>`);
  const rep = await steady(stage, site);
  return { rep, html: fs.readFileSync(path.join(stage, 'desktop.html'), 'utf8') };
};
const off = await run(true);
assert.equal(off.rep.restarted?.length, 2, `the pinning code starts afresh in both layouts: ${JSON.stringify(off.rep)}`);
assert.ok(!/class="pin-spacer"/.test(off.html), 'the saved box is taken away');
assert.ok(/class="bar"[^>]*data-pv-scroll-a="0"/.test(off.html), 'with the rule off the inner move stays, measured from a box that is gone');
const on = await run(false);
assert.equal(on.rep.restarted?.length, 2, `the pinning code starts afresh in both layouts: ${JSON.stringify(on.rep)}`);
assert.ok(/<div class="bar"><\/div>/.test(on.html), `the inner move measured from the box goes with it: ${on.html.match(/<div class="bar"[^>]*>/)}`);
assert.ok(/class="far"[^>]*data-pv-scroll-a="1"/.test(on.html) && /class="far"[^>]*data-pv-scroll=/.test(on.html), 'a move measured from another box stays');
console.log('ok: moves measured from a pin box the code builds again go with the box');
process.exit(0);
