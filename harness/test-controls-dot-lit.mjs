// The control check and a slideshow's dots (WePropel, a never-seen Webflow site, 2026-12-22). A slideshow that moves on
// by itself stands on a later slide on the live page by the time the check reaches it; the copy, held still for the
// check, stands on its first. Pressing the first dot then moved the live page and, rightly, nothing in the copy, and
// the copy was held for a dot that works. The check now presses a dot that is not lit, on each page, and compares the
// two under the part's first dot. Dead dots are still caught. Which dot is lit is asked at the press, not at the
// listing (2026-12-23). Usage: node test-controls-dot-lit.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls, compareControls } from './controls.mjs';

let failed = 0;
const ok = (name, cond, more = '') => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${cond ? '' : ' ' + more}`); if (!cond) failed++; };
// "at" is the slide on show when the check arrives; "dead" dots do nothing.
// "moves": the row goes back to its first slide once its dots have been listed, the way a slideshow that turns by
// itself is somewhere else by the time its dot is pressed.
const row = ({ at = 0, dead = false, big = false, moves = false, arrow = '', round = false, plays = false, dis = false, lit = false } = {}) => `<!doctype html><html><head><style>
body{margin:0} section{padding:40px 0} .wrap{position:relative;width:900px;height:300px;margin:0 auto;overflow:hidden}
.track{display:flex;transition:transform .3s} .slide{flex:0 0 900px;height:300px}
.dots{position:absolute;right:10px;top:100px} .dot{display:block;width:14px;height:14px;margin:8px;border-radius:50%;background:#999} .dot.is-active{background:#000;width:34px;border-radius:7px}${big ? ' .dot{width:26px;height:26px}' : ''}
</style></head><body><section data-section-id="s1"><div class="wrap" id="block-row"><div class="track">
<div class="slide" style="background:#c33"></div><div class="slide" style="background:#3c3"></div><div class="slide" style="background:#33c"></div></div>
${arrow ? `<button class="arr${dis ? ' swiper-button-disabled' : ''}" aria-label="Next slide" style="position:absolute;left:10px;top:130px;width:40px;height:40px;border:0;background:${arrow}"${round ? ` data-pv-tp='{"v":["cur"],"s":[["cur"],[]]}'` : ''}${plays ? ` data-pv-swiper-next="0"` : ''}></button>${plays ? `<i data-pv-swiper='{"id":0,"autoplay":8000}'></i>` : ''}` : ''}
<div class="dots">${[1, 2, 3].map((n) => `<span class="dot" role="button" aria-label="Go to slide ${n}"></span>`).join('')}</div></div></section>
<script>var t=document.querySelector('.track'),d=[].slice.call(document.querySelectorAll('.dot'));function go(n){t.style.transform='translateX('+(-900*n)+'px)';d.forEach(function(b,i){b.classList.toggle('is-active',i===n)})}
var cn=0,_go=go;go=function(n){cn=n;_go(n)};go(${at});${lit ? "var ar=document.querySelector('.arr'),on=1;ar.classList.add('cur');ar.onclick=function(){if(on){setTimeout(function(){on=0;ar.classList.remove('cur')},4000);return}on=1;ar.classList.add('cur');go((cn+1)%3)};" : ''}${dead ? '' : 'd.forEach(function(b,i){b.onclick=function(){go(i)}});'}${moves ? 'new MutationObserver(function(m,o){o.disconnect();setTimeout(function(){go(0)},100)}).observe(d[0],{attributes:true,attributeFilter:["data-pv-ctl"]});' : ''}</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dots-'));
const pages = { tabLit: row({ arrow: '#c80', round: true, lit: true }), arrPlaysEnd: row({ arrow: '#c80', plays: true, dis: true }), arrPlays: row({ arrow: '#c80', plays: true }), arrLive: row({ arrow: '#000' }), arrRound: row({ arrow: '#c80', round: true }), arrPlain: row({ arrow: '#c80' }), live: row({ at: 0 }), first: row({ at: 0 }), later: row({ at: 2 }), dead: row({ at: 0, dead: true }), big: row({ at: 0, big: true }), moved: row({ at: 2, moves: true }) };
for (const [k, html] of Object.entries(pages)) { fs.mkdirSync(path.join(root, k), { recursive: true }); fs.writeFileSync(path.join(root, k, 'desktop.html'), html); }
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  // The live page has moved on to its third slide; the copy stands on its first.
  const live = await probeControls(b, `${base}/later/desktop`, 'desktop');
  const dot = Object.values(live.controls).filter((c) => c.kind === 'dot' && c.reacted != null);
  ok('one dot is pressed on the live page, one that is not lit, and it moves the row', dot.length === 1 && dot[0].reacted >= 0.04);
  const copy = await probeControls(b, `${base}/first/desktop`, 'desktop', { isCopy: true });
  ok('the copy on its first slide is not held for its dots', !compareControls(live, copy, 'desktop')['control-does-nothing'].length);
  // The lit dot is drawn wider: a dot lit on one page only is not compared by its drawing (Tilezone, 2026-12-23);
  // dots drawn another size whatever is lit still are.
  ok('a dot lit on one page only is not "drawn differently"', !compareControls(live, copy, 'desktop')['control-looks-different'].length);
  const big = await probeControls(b, `${base}/big/desktop`, 'desktop', { isCopy: true });
  ok('dots of another size are still caught', compareControls(live, big, 'desktop')['control-looks-different'].length > 0);
  process.env.PRESERVE_OFF = 'dotLitLooks';
  ok('with the switch off the lit dot reads as drawn differently', compareControls(live, copy, 'desktop')['control-looks-different'].length > 0);
  delete process.env.PRESERVE_OFF;
  const dead = await probeControls(b, `${base}/dead/desktop`, 'desktop', { isCopy: true });
  ok('dots that do nothing are still caught', compareControls(live, dead, 'desktop')['control-does-nothing'].length > 0);
  // (2026-12-23) The copy's slideshow has moved on between the listing of its dots and the press.
  const moved = await probeControls(b, `${base}/moved/desktop`, 'desktop', { isCopy: true });
  ok('a copy whose slideshow moved on after its dots were listed is not held: the dot not lit at the press is pressed', !compareControls(live, moved, 'desktop')['control-does-nothing'].length);
  process.env.PRESERVE_OFF = 'dotLitNow';
  const movedOld = await probeControls(b, `${base}/moved/desktop`, 'desktop', { isCopy: true });
  ok('with that switch off the dot chosen at the listing is pressed, lit by then, and the working copy is held', compareControls(live, movedOld, 'desktop')['control-does-nothing'].length > 0);
  process.env.PRESERVE_OFF = 'dotNotLit';
  const liveOld = await probeControls(b, `${base}/later/desktop`, 'desktop'), copyOld = await probeControls(b, `${base}/first/desktop`, 'desktop', { isCopy: true });
  ok('with the switch off the first dot is pressed whatever is lit, and the working copy is held as before', compareControls(liveOld, copyOld, 'desktop')['control-does-nothing'].length > 0);
  // (2026-12-25, Uptut) A control that is part of a round the copy takes on a timer is drawn for the stop each page
  // happens to be on: its colour is not compared. One that is no part of a round still is.
  const aLive = await probeControls(b, `${base}/arrLive/desktop`, 'desktop');
  const aRound = await probeControls(b, `${base}/arrRound/desktop`, 'desktop', { isCopy: true }), aPlain = await probeControls(b, `${base}/arrPlain/desktop`, 'desktop', { isCopy: true });
  ok('an arrow of another colour is caught', compareControls(aLive, aPlain, 'desktop')['control-looks-different'].length > 0);
  ok('an arrow that is part of a timed round is not held for its colour', !compareControls(aLive, aRound, 'desktop')['control-looks-different'].length);
  process.env.PRESERVE_OFF = 'roundLooks';
  ok('with the switch off it is', compareControls(aLive, aRound, 'desktop')['control-looks-different'].length > 0);
  delete process.env.PRESERVE_OFF;
  // (2026-12-26, cybercrestcompliance.com) An arrow of a row that moves on by itself, greyed as "no further this way"
  // on one page only, is not held for its colour; greyed on neither, another colour is still caught.
  const aEnd = await probeControls(b, `${base}/arrPlaysEnd/desktop`, 'desktop', { isCopy: true }), aPlays = await probeControls(b, `${base}/arrPlays/desktop`, 'desktop', { isCopy: true });
  ok('an arrow of a self-playing row at its end on one page only is not held for its colour', !compareControls(aLive, aEnd, 'desktop')['control-looks-different'].length);
  ok('at an end on neither page, another colour is still caught', compareControls(aLive, aPlays, 'desktop')['control-looks-different'].length > 0);
  process.env.PRESERVE_OFF = 'autoplayLooks';
  ok('with the switch off it is held', compareControls(aLive, aEnd, 'desktop')['control-looks-different'].length > 0);
  delete process.env.PRESERVE_OFF;
  // (2026-12-26, mwcivil.com) A control of a row that steps by itself does nothing while its own stop is showing.
  // In the copy a press that did nothing is made once more after the row has stepped on.
  const arrowOf = (r) => Object.values(r.controls).find((c) => c.kind === 'next');
  const tl = arrowOf(await probeControls(b, `${base}/tabLit/desktop`, 'desktop', { isCopy: true }));
  ok('a tab pressed while it was the one showing is pressed again once the row has stepped, and answers', tl && tl.again === 1 && tl.reacted >= 0.04, JSON.stringify(tl));
  process.env.PRESERVE_OFF = 'roundPressAgain';
  const tlOff = arrowOf(await probeControls(b, `${base}/tabLit/desktop`, 'desktop', { isCopy: true }));
  ok('with the switch off the one press stands', tlOff && !tlOff.again && tlOff.reacted < 0.04, JSON.stringify(tlOff));
  delete process.env.PRESERVE_OFF;
} finally { await b.close(); srv.close(); }
if (failed) process.exit(1);
console.log('controls, lit dot: ok');
