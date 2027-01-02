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
const ok = (name, cond) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failed++; };
// "at" is the slide on show when the check arrives; "dead" dots do nothing.
// "moves": the row goes back to its first slide once its dots have been listed, the way a slideshow that turns by
// itself is somewhere else by the time its dot is pressed.
const row = ({ at = 0, dead = false, big = false, moves = false, arrow = '', round = false, dim = false, auto = null } = {}) => `<!doctype html><html><head><style>
body{margin:0} section{padding:40px 0} .wrap{position:relative;width:900px;height:300px;margin:0 auto;overflow:hidden}
.track{display:flex;transition:transform .3s} .slide{flex:0 0 900px;height:300px}
.dots{position:absolute;right:10px;top:100px} .dot{display:block;width:14px;height:14px;margin:8px;border-radius:50%;background:#999} .dot.is-active{background:#000;width:34px;border-radius:7px}${big ? ' .dot{width:26px;height:26px}' : ''}
</style></head><body><section data-section-id="s1"><div class="wrap" id="block-row"${auto == null ? '' : ` data-pv-swiper='{"id":0,"autoplay":${auto}}'`}><div class="track">
<div class="slide" style="background:#c33"></div><div class="slide" style="background:#3c3"></div><div class="slide" style="background:#33c"></div></div>
${arrow ? `<button class="arr" aria-label="Next slide" style="position:absolute;left:10px;top:130px;width:40px;height:40px;border:0;${dim ? 'opacity:.35;' : ''}background:${arrow}"${round ? ` data-pv-tp='{"v":["cur"],"s":[["cur"],[]]}'` : ''}></button>` : ''}
<div class="dots">${[1, 2, 3].map((n) => `<span class="dot" role="button" aria-label="Go to slide ${n}"></span>`).join('')}</div></div></section>
<script>var t=document.querySelector('.track'),d=[].slice.call(document.querySelectorAll('.dot'));function go(n){t.style.transform='translateX('+(-900*n)+'px)';d.forEach(function(b,i){b.classList.toggle('is-active',i===n)})}
go(${at});${dead ? '' : 'd.forEach(function(b,i){b.onclick=function(){go(i)}});'}${moves ? 'new MutationObserver(function(m,o){o.disconnect();setTimeout(function(){go(0)},100)}).observe(d[0],{attributes:true,attributeFilter:["data-pv-ctl"]});' : ''}</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dots-'));
const pages = { arrLive: row({ arrow: '#000' }), arrRound: row({ arrow: '#c80', round: true }), arrPlain: row({ arrow: '#c80' }), arrDimAuto: row({ arrow: '#000', dim: true, auto: 5000 }), arrDimStill: row({ arrow: '#000', dim: true, auto: 0 }), live: row({ at: 0 }), first: row({ at: 0 }), later: row({ at: 2 }), dead: row({ at: 0, dead: true }), big: row({ at: 0, big: true }), moved: row({ at: 2, moves: true }) };
// Coloured slides that leave a rim of the page's white, and a middle one with nothing on it: gone past, it reads as bare.
for (const [k, at] of [['plain0', 0], ['plain2', 2]]) pages[k] = row({ at }).replace(/background:(#c33|#33c)"/g, 'background:linear-gradient($1,$1) center/800px 240px no-repeat"').replace('background:#3c3', '').replace('transform .3s', 'transform .9s');
pages.own = row({ at: 0 }).replaceAll('is-active', 'is-primary');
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
  // (2026-12-27, Little Big Bikes) A theme's own word for lit ("is-primary"): the odd one out among the dots is the lit one.
  const own = await probeControls(b, `${base}/own/desktop`, 'desktop');
  ok('a dot lit in a theme\'s own word is told by its odd class, and another is pressed', Object.values(own.controls).filter((c) => c.kind === 'dot' && c.on).length === 1 && Object.values(own.controls).some((c) => c.reacted >= 0.04));
  process.env.PRESERVE_OFF = 'dotOddOne,dotSameStep';
  const ownOld = await probeControls(b, `${base}/own/desktop`, 'desktop');
  ok('with that switch off the lit dot is pressed and nothing moves', !Object.values(ownOld.controls).some((c) => c.reacted >= 0.04));
  process.env.PRESERVE_OFF = 'dotLitNow,dotSameStep';
  const movedOld = await probeControls(b, `${base}/moved/desktop`, 'desktop', { isCopy: true });
  ok('with that switch off the dot chosen at the listing is pressed, lit by then, and the working copy is held', compareControls(live, movedOld, 'desktop')['control-does-nothing'].length > 0);
  process.env.PRESERVE_OFF = 'dotNotLit,dotSameStep';
  const liveOld = await probeControls(b, `${base}/later/desktop`, 'desktop'), copyOld = await probeControls(b, `${base}/first/desktop`, 'desktop', { isCopy: true });
  ok('with the switch off the first dot is pressed whatever is lit, and the working copy is held as before', compareControls(liveOld, copyOld, 'desktop')['control-does-nothing'].length > 0);
  // (2026-12-29, christchurch) The two stand on different slides: the same step is judged on both.
  delete process.env.PRESERVE_OFF;
  const step = async () => { const l = await probeControls(b, `${base}/plain0/desktop`, 'desktop'), c = await probeControls(b, `${base}/plain2/desktop`, 'desktop', { isCopy: true }); return compareControls(l, c, 'desktop')['control-moves-differently'].length; };
  ok('a slideshow standing on another slide is not held for a plain slide going past', await step() === 0);
  process.env.PRESERVE_OFF = 'dotSameStep';
  ok('with the switch off it is', await step() > 0);
  delete process.env.PRESERVE_OFF;
  // (2026-12-25, Uptut) A control that is part of a round the copy takes on a timer is drawn for the stop each page
  // happens to be on: its colour is not compared. One that is no part of a round still is.
  const aLive = await probeControls(b, `${base}/arrLive/desktop`, 'desktop');
  // An arrow dimmed on one page only: no fault where the copy plays by itself, one where it stands still (Robags, 2027-01-01).
  process.env.PRESERVE_PLATFORM = 'shopify'; const dimmed = async (k) => compareControls(aLive, await probeControls(b, `${base}/${k}/desktop`, 'desktop', { isCopy: true }), 'desktop')['control-looks-different'].length;
  ok('a dimmed arrow of a slideshow that plays by itself is no fault', (await dimmed('arrDimAuto')) === 0); ok('one of a slideshow that stands still is', (await dimmed('arrDimStill')) > 0); delete process.env.PRESERVE_PLATFORM;
  const aRound = await probeControls(b, `${base}/arrRound/desktop`, 'desktop', { isCopy: true }), aPlain = await probeControls(b, `${base}/arrPlain/desktop`, 'desktop', { isCopy: true });
  ok('an arrow of another colour is caught', compareControls(aLive, aPlain, 'desktop')['control-looks-different'].length > 0);
  ok('an arrow that is part of a timed round is not held for its colour', !compareControls(aLive, aRound, 'desktop')['control-looks-different'].length);
  process.env.PRESERVE_OFF = 'roundLooks';
  ok('with the switch off it is', compareControls(aLive, aRound, 'desktop')['control-looks-different'].length > 0);
  delete process.env.PRESERVE_OFF;
} finally { await b.close(); srv.close(); }
if (failed) process.exit(1);
console.log('controls, lit dot: ok');
