// The control check also presses plain parts the page gives a hand cursor (controls.mjs, kind "press"): side tabs made
// of divs that open a panel on the live page and do nothing in the copy are caught; a faithful copy and a part that
// sends the visitor to another page raise nothing, and a copy with one part more is still compared (gap row 218). Made-up pages.
// Usage: node test-controls-press.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch, intoView } from './lib.mjs';
import { serve } from './gate.mjs';
import { probeControls, compareControls } from './controls.mjs';

let failed = 0;
const ok = (name, cond) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}`); if (!cond) failed++; };
const page = ({ dead = false, extra = false } = {}) => `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif;background:#eee} main{position:relative;height:900px}
.tab{position:absolute;top:0;bottom:0;width:50px;cursor:pointer;right:0} .tab:hover{filter:brightness(1.1)}
#t1{right:100px;background:#06c} #t2{right:50px;background:#cc8} #t3{right:0;background:#ccd}
.panel{position:absolute;top:0;bottom:0;left:300px;right:150px;display:none} .panel.on{display:block}
#p1{background:#036} #p2{background:#993} #p3{background:#99b}
.go{margin:20px;width:200px;height:60px;background:#444;color:#fff;cursor:pointer} p{margin:20px;width:240px}
</style></head><body><section data-section-id="s1"><main><p>Words of the page that stay where they are.</p>
<div class="go" id="go">More about us</div>${extra ? '<div class="go" id="go2">Another</div>' : ''}
<div class="panel" id="p1"></div><div class="panel" id="p2"></div><div class="panel" id="p3"></div>
<div class="tab" id="t1"><span>The practice</span></div><div class="tab" id="t2"><span>Our services</span></div><div class="tab" id="t3"><span>Contact</span></div>
</main></section><script>
document.getElementById('go').addEventListener('click', function(){ location.href = 'about:blank#away'; });
${dead ? '' : "[1,2,3].forEach(function(k){document.getElementById('t'+k).addEventListener('click',function(){document.querySelectorAll('.panel').forEach(function(p){p.classList.remove('on')});document.getElementById('p'+k).classList.add('on')})});"}
</script></body></html>`;

const menuPage = page().replace('<section data-section-id="s1">', `<section data-section-id="s0"><div id="bar" style="position:relative;z-index:9;height:60px;background:#fff"><div id="shop" style="width:120px;height:60px;cursor:pointer">Shop</div><div id="drop" style="display:none;position:absolute;top:60px;left:0;right:0;height:900px;background:#fc9">All we sell</div></div>
<script>shop.onmouseenter=function(){drop.style.display='block'};bar.onmouseleave=function(){drop.style.display='none'}</script></section><section data-section-id="s1">`);
// A footer heading over a shut list, holding a link, no hand cursor (Studio Swaai, 2026-12-27).
const foldPage = (dead) => page().replace('</main></section>', `</main></section><footer><h4 id="fh" style="margin:20px;width:300px;height:30px"><a href="/help" style="cursor:inherit">Help pages</a></h4><ul id="fl" style="display:none;height:120px"><li><a href="/a">Delivery</a></li></ul></footer>${dead ? '' : "<script>fh.onclick=function(e){e.preventDefault();fl.style.display='block'}</script>"}`);
// A thin strip of words between two arrows at the top of a page, nothing around it tall enough short of the page
// (Primitive Skate's message bar, 2026-12-28).
const stripPage = (dead) => `<!doctype html><body style="margin:0"><div id="all" style="height:4000px"><section data-section-id="st"><div style="position:relative;height:32px;overflow:hidden;background:#111;color:#fff;text-align:center;line-height:32px">
<button class="s__prev" aria-label="Previous" style="position:absolute;left:0;top:0;width:32px;height:32px;z-index:2">&lt;</button><button class="s__next" aria-label="Next" style="position:absolute;right:0;top:0;width:32px;height:32px;z-index:2">&gt;</button>
<div class="m">Free shipping over fifty</div><div class="m" style="display:none">Ten new boards this week</div><div class="m" style="display:none">Returns within a month</div></div></section></div>
${dead ? '' : "<script>let i=0;const M=[...document.querySelectorAll('.m')],go=(d)=>{M[i].style.display='none';i=(i+d+3)%3;M[i].style.display=''};document.querySelector('.s__prev').onclick=()=>go(-1);document.querySelector('.s__next').onclick=()=>go(1)</script>"}</body></html>`;
// A menu button the page keeps outside the window's left edge, where nobody can press it (LeTAO, 2026-12-30).
const awayPage = '<!doctype html><body style="margin:0;height:900px"><section data-section-id="s9"><div style="position:relative;height:60px"><button aria-label="See more" style="position:absolute;left:-45px;top:15px;width:30px;height:30px;padding:0;border:0;background:#c00"></button></div></section></body></html>';
// Labels under a slideshow, the site marking the current one; `off` brings the slide after each label's own (Sharge, 2026-12-30).
const labelPage = (off) => `<!doctype html><body style="margin:0;height:900px"><section data-section-id="s1"><div style="position:relative;height:500px"><div id="pic" style="height:400px;background:hsl(0,60%,50%)"></div>
<div>${['Winter offers', 'New battery', 'Disk series'].map((t, k) => `<button class="lab" aria-current="${k === 2}" style="width:200px;height:60px;cursor:pointer;background:${off === 'look' && k === 2 ? '#111' : '#eee'}">${t}</button>`).join('')}</div></div></section>
<script>var L=[].slice.call(document.querySelectorAll('.lab'));L.forEach(function(b,k){b.onclick=function(){var n=(k+${off === true ? 1 : 0})%3;pic.style.background='hsl('+(n*110)+',60%,50%)';L.forEach(function(x,j){${off === 'look' ? "x.style.background=j===n?'#111':'#eee'" : "x.setAttribute('aria-current',String(j===n))"}})}})</script></body></html>`;
// Spots on a photo: a see-through label over each holder's dot takes the press and shows that spot's own card (Robags, 2027-01-02).
const spotPage = (dead) => `<!doctype html><style>body{margin:0;height:1600px}.ph{position:relative;height:400px;background:#dcb}.sp{position:absolute;width:14px;height:14px;border-radius:9px;background:#fff}.sp span{position:absolute;inset:0;opacity:0;cursor:pointer}.cd{display:none;width:300px;height:220px}.cd.on{display:block}</style><body><section data-section-id="s5"><div class="ph">${[0, 1, 2].map((i) => `<div class="sp" style="left:${200 + i * 200}px;top:${80 + i * 90}px"><span>${i + 1}</span></div>`).join('')}</div>${['#25a', '#aaa', '#222'].map((c, i) => `<div class="cd${i ? '' : ' on'}" style="background:${c}">Bag</div>`).join('')}</section>
${dead ? '' : "<script>const C=[...document.querySelectorAll('.cd')];document.querySelectorAll('.sp span').forEach((s,i)=>s.onclick=()=>C.forEach((c,j)=>c.classList.toggle('on',i===j)))</script>"}</body>`;
// Four product tabs in one section, the last dead in the copy (B2B Lifelikes, 2027-01-02).
const tabPage = (dead) => `<!doctype html><body style="margin:0;height:900px"><section data-section-id="s6"><div role="tablist">${['Silver', 'Enamel', 'Royal', 'Zircon'].map((t, k) => `<button role="tab" aria-selected="${k === 0}" style="width:200px;height:50px">${t}</button>`).join('')}</div><div id="pn" style="height:400px;background:hsl(0,60%,50%)"></div></section>
<script>const T=[...document.querySelectorAll('[role=tab]')];T.forEach((b,k)=>b.onclick=()=>{if(${dead ? 'k===3' : 'false'})return;T.forEach((x,j)=>x.setAttribute('aria-selected',String(j===k)));pn.style.background='hsl('+k*90+',60%,50%)'})</script></body></html>`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'press-'));
for (const [k, html] of Object.entries({ live: page(), dead: page({ dead: true }), extra: page({ dead: true, extra: true }), menu: menuPage, away: awayPage, labels: labelPage(), labelsOff: labelPage(true), labelsLook: labelPage('look'), fold: foldPage(), foldDead: foldPage(true), strip: stripPage(), stripDead: stripPage(true), spot: spotPage(), spotDead: spotPage(true), tabs: tabPage(), tabsDead: tabPage(true) })) { fs.mkdirSync(path.join(root, k), { recursive: true }); fs.writeFileSync(path.join(root, k, 'desktop.html'), html); }
const srv = await serve(root), base = `http://127.0.0.1:${srv.address().port}`;
const b = await launch();
try {
  const live = await probeControls(b, `${base}/live/desktop`, 'desktop');
  const tabs = Object.values(live.controls).filter((c) => c.kind === 'press' && /practice|services|Contact/.test(c.label));
  ok('the side tabs are found as plain pressable parts', tabs.length === 3);
  ok('pressing one changes the live page', tabs.some((c) => c.reacted >= 0.05));
  ok('a part that sends the visitor away is noted as leaving', Object.values(live.controls).some((c) => c.kind === 'press' && /More about/.test(c.label) && (c.left || c.reacted == null)));
  const same = compareControls(live, await probeControls(b, `${base}/live/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('a faithful copy raises nothing', Object.values(same).every((l) => !l.length));
  const dead = compareControls(live, await probeControls(b, `${base}/dead/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('tabs that do nothing in the copy are caught', dead['control-does-nothing'].some((x) => /practice|services/.test(x.detail)));
  ok('the part that leaves the page is not held against the copy', !dead['control-does-nothing'].some((x) => /More about/.test(x.detail)));
  const extra = compareControls(live, await probeControls(b, `${base}/extra/desktop`, 'desktop', { isCopy: true }), 'desktop');
  ok('a copy with one plain part more is still compared, by the parts’ words', extra['control-does-nothing'].some((x) => /practice|services/.test(x.detail)));
  const away = async (o, isCopy) => { if (o) process.env.PRESERVE_OFF = o; const r = await probeControls(b, `${base}/away/desktop`, 'desktop', { isCopy }); delete process.env.PRESERVE_OFF; return Object.values(r.controls).find((c) => /See more/.test(c.label)); };
  const [aw, awOff, awCopy] = [await away(), await away('pressMade'), await away(null, true)];
  ok('a press that could not be made on the live page gives no verdict', aw && aw.reacted === null);
  ok('without the rule whatever moved meanwhile counted as its doing', awOff && typeof awOff.reacted === 'number');
  ok('one that cannot be made in the copy still counts', awCopy && typeof awCopy.reacted === 'number');
  process.env.PRESERVE_PLATFORM = 'shopify';
  const lab = (k, isCopy) => probeControls(b, `${base}/${k}/desktop`, 'desktop', { isCopy });
  const [tl, td, ts] = await Promise.all([lab('tabs'), lab('tabsDead', true), lab('tabs', true)]), deadTab = (l, c) => compareControls(l, c, 'desktop')['control-does-nothing'].filter((x) => /Zircon/.test(x.detail)).length;
  ok('the fourth tab of a row, dead in the copy, is caught', deadTab(tl, td) >= 1);
  ok('a copy whose tabs all work raises nothing', Object.values(compareControls(tl, ts, 'desktop')).every((l) => !l.length));
  process.env.PRESERVE_OFF = 'everyTab'; const [ol, od] = await Promise.all([lab('tabs'), lab('tabsDead', true)]); delete process.env.PRESERVE_OFF;
  ok('with two presses a section it was not pressed', deadTab(ol, od) === 0);
  const [ll, lc, lo, lk] = await Promise.all([lab('labels'), lab('labels', true), lab('labelsOff', true), lab('labelsLook', true)]);
  const wrong = (c) => compareControls(ll, c, 'desktop')['control-does-nothing'].filter((x) => /makes another one the current one/.test(x.detail)).length;
  ok('a label that brings another label’s slide in the copy is caught', wrong(lo) >= 1);
  ok('one that brings its own is not', wrong(lc) === 0 && Object.values(ll.controls).some((c) => c.took === 1));
  ok('nor one that lights up without taking the name with it (Fiesta Factory’s dots)', wrong(lk) === 0 && Object.values(lk.controls).some((c) => c.took === 1));
  process.env.PRESERVE_OFF = 'pressTakesMark';
  ok('the switch leaves it out', Object.values((await lab('labels')).controls).every((c) => c.took == null));
  delete process.env.PRESERVE_OFF; delete process.env.PRESERVE_PLATFORM;
  process.env.PRESERVE_OFF = 'pressCheck';
  const off = await probeControls(b, `${base}/live/desktop`, 'desktop');
  ok('the switch turns it off', !Object.values(off.controls).some((c) => c.kind === 'press'));
  delete process.env.PRESERVE_OFF;
  process.env.PRESERVE_PLATFORM = 'shopify';
  const [sl, sc, sd] = await Promise.all([['strip'], ['strip', true], ['stripDead', true]].map(([k, isCopy]) => probeControls(b, `${base}/${k}/desktop`, 'desktop', { isCopy })));
  ok('a thin strip whose arrows work raises nothing', !compareControls(sl, sc, 'desktop')['control-does-nothing'].length);
  ok('a thin strip whose arrows do nothing in the copy is caught', compareControls(sl, sd, 'desktop')['control-does-nothing'].some((x) => /another message/.test(x.detail)));
  process.env.PRESERVE_OFF = 'thinStrips';
  const so = await probeControls(b, `${base}/strip/desktop`, 'desktop'); delete process.env.PRESERVE_OFF;
  ok('without the strip rule the press reads as next to nothing', Object.values(so.controls).filter((c) => c.kind === 'next' || c.kind === 'prev').every((c) => c.words == null && !(c.reacted >= 0.04)));
  // A menu that stays open while the pointer is anywhere in its bar must not lie over the next part pressed: the
  // pointer rests off the page between presses, not in the corner, which is the bar (Yellowbox, 2026-12-26).
  process.env.PRESERVE_PLATFORM = 'shopify';
  const menu = async (o) => { if (o) process.env.PRESERVE_OFF = o; const r = await probeControls(b, `${base}/menu/desktop`, 'desktop'); delete process.env.PRESERVE_OFF; return Object.values(r.controls).find((c) => c.kind === 'press' && /practice/.test(c.label)); };
  const [kept, corner] = [await menu(), await menu('pointerOffPage')];
  ok('a part under a menu is reached once the menu has shut', kept?.reacted >= 0.05);
  ok('with the pointer left in the corner the menu is in the way', !(corner?.reacted >= 0.05));
  const fold = (n, copy) => probeControls(b, `${base}/${n}/desktop`, 'desktop', { isCopy: copy });
  const fl = await fold('fold'), fd = await fold('foldDead', true), fs2 = await fold('fold', true);
  const said = (r) => compareControls(fl, r, 'desktop')['control-does-nothing'].filter((x) => /Help pages/.test(x.detail)).length;
  ok('a folded footer heading that is dead in the copy is caught', said(fd) === 1);
  ok('one that opens there too is not', said(fs2) === 0);
  process.env.PRESERVE_OFF = 'foldedCheck';
  ok('the switch leaves it out', !Object.values((await fold('fold')).controls).some((c) => /Help pages/.test(c.label)));
  delete process.env.PRESERVE_OFF;
  const spl = await fold('spot'), spd = await fold('spotDead', true), spk = await fold('spot', true);
  const spots = (r) => compareControls(spl, r, 'desktop')['control-does-nothing'].length;
  ok('a dead spot on a photo is caught', spots(spd) >= 1);
  ok('spots that work in the copy are not', spots(spk) === 0);
  process.env.PRESERVE_OFF = 'pressGlassCheck';
  ok('the switch leaves spots out', !Object.values((await fold('spot')).controls).some((c) => c.spot));
  delete process.env.PRESERVE_OFF;
  // A part that never holds still (a ticket shop's cards, 2026-12-29) is brought into the window in seconds, not after
  // Playwright's own long wait. The long wait is set to 8 s here, so the switched-off side need not take thirty.
  const mv = await b.newPage(); mv.setDefaultTimeout(8000);
  await mv.setContent('<body style="margin:0;height:4000px"><style>@keyframes a{to{transform:translateX(200px)}}</style><button id="m" style="position:absolute;top:3000px;animation:a .7s linear infinite alternate">Tickets</button></body>');
  const bring = async () => { await mv.evaluate(() => scrollTo(0, 0)); const t = Date.now(); await intoView(await mv.$('#m')); return { ms: Date.now() - t, y: await mv.evaluate(() => { const r = document.getElementById('m').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }) }; };
  await mv.evaluate(() => { document.getElementById('m').style.visibility = 'hidden'; }); const gone = await bring(); await mv.evaluate(() => { document.getElementById('m').style.visibility = ''; });
  ok(`a part that is not drawn takes no wait to speak of (${gone.ms} ms)`, gone.ms < 2000);
  const quick = await bring(); process.env.PRESERVE_OFF = 'intoViewBrief'; const slow = await bring(); delete process.env.PRESERVE_OFF; await mv.close();
  ok(`a part that keeps moving is in the window within seconds (${quick.ms} ms)`, quick.y && quick.ms < 6000);
  ok(`the switch brings the long wait back (${slow.ms} ms)`, slow.ms >= 7500);
} finally { await b.close(); srv.close(); }
console.log(failed ? `${failed} FAILED` : 'ok');
process.exit(failed ? 1 : 0);
