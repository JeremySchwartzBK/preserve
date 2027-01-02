// Builds the copy from a capture. One kind of copy is made, named frozen-opt in folders and addresses: the page as
// the browser drew it, the site's scripts removed (ours stand in), right-sized images, critical CSS, font
// preload/swap and image priority hints. (Three other experimental kinds were removed 2026-12-03; none was in use.)
import { HOVER_SCRUB_SCRIPT } from './hover-scrub.mjs';
import { COMPARE_DRAG_SCRIPT } from './compare-drag.mjs';
import { ROW_DOTS_SCRIPT } from './row-dots.mjs';
import { CARD_COLOURS_SCRIPT } from './card-colours.mjs';
import { ROW_PLACES_SCRIPT } from './row-places.mjs';
import { POINTER_FIELD_SCRIPT } from './pointer-fields.mjs';
import { SCROLLER_SCRIPT } from './scrollers.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { rewriteUrls } from './server.mjs';
import { OVERLAY_SELECTORS, PROFILES, otherPlatform, wbandCss, UNHOLD_CSS } from './lib.mjs';
export { wbandCss };
import { ruleOff } from './rules.mjs';
import { srcsetParts } from './shown-picture.mjs';
import { LOTTIE_SCRIPT } from './lottie.mjs';
import { TPARTS_SCRIPT } from './timed-parts.mjs';
import { MORE_SCRIPT } from './load-more.mjs';
import { TAB_SLIDE_SCRIPT } from './tab-slides.mjs';

export const VARIANTS = { 'frozen-opt': {} };

// Server options per variant (see server.mjs).
// Which pictures may wait, and which are decoded off the drawing path (the reasons stand where it is called).
export function imageHints($) {
  const auto = new Set();
  if (!ruleOff('eagerAutoSlides')) for (const a of ['data-pv-swiper', 'data-pv-scr', 'data-pv-gal']) $(`[${a}]`).each((_, e) => { try { const c = JSON.parse($(e).attr(a) || '{}'); if (+c.autoplay > 0 || +c.auto > 0 || c.flow) auto.add(e); } catch {} });
  const slideDecode = otherPlatform() && !ruleOff('slideDecode');
  const rowDecode = !ruleOff('rowDecode');
  const selfPlaying = (el) => { for (let a = el.parent; a; a = a.parent) if (auto.has(a)) return true; return false; };
  $('img').each((_, el) => { if ($(el).closest('[data-pv-tick]').length || (auto.size && selfPlaying(el))) $(el).removeAttr('loading'); else if (!$(el).attr('loading') && ($(el).attr('width') || $(el).attr('height'))) $(el).attr('loading', 'lazy');
    // A slide's picture is drawn together with the slide: decoded on the side, it left its place grey for a moment as
    // the slide came in, where the live row never does (Yellowbox's photo row, Shopify working set 2026-12-29).
    // Other platforms. PRESERVE_OFF=slideDecode
    // So is every picture of a row a visitor moves by hand. The script below fetches those early, and a picture whose
    // mark was changed from "async" to "sync" while it was on its way was fetched and never drawn: Little Amps' mug
    // stayed an empty card in 6 of 9 tries, in none of 9 without the mark (2027-01-01). PRESERVE_OFF=rowDecode
    if (slideDecode && ($(el).closest('[data-pv-gal]').length || selfPlaying(el) || (rowDecode && $(el).closest(ROWS).length))) $(el).removeAttr('decoding'); else $(el).attr('decoding', 'async'); });
}
// The photos of a row a visitor moves by hand, fetched once the page has loaded and the row is near the window. They came
// only as they came into view: "previous" on a row's first slide runs past all the others to the last, and Burnside's
// went by white where the live ones stand ready (held-back stores, 2026-12-30). The first screen waits for none of
// them. Other platforms. PRESERVE_OFF=rowsAhead
const ROWS = '[data-pv-scr],[data-pv-gal],[data-pv-swiper]';
export const ROWS_AHEAD_SCRIPT = `<script>(function(){function go(){var rows=[].slice.call(document.querySelectorAll('${ROWS}'));
function bring(r){[].slice.call(r.querySelectorAll('img[loading="lazy"]')).filter(function(i){return i.getClientRects().length}).slice(0,24).forEach(function(i){i.loading='eager'})}
if(!window.IntersectionObserver)return;var o=new IntersectionObserver(function(l){l.forEach(function(x){if(x.isIntersecting){o.unobserve(x.target);bring(x.target)}})},{rootMargin:'400px 0px'});rows.forEach(function(r){o.observe(r)})}
function soon(){setTimeout(go,300)}if(document.readyState==='complete')soon();else addEventListener('load',soon)})();</script>`;
// What a film's player says about itself (playing, paused, waiting) is the film's own doing: not where the page is
// scrolled to, nor how wide the window is, though it changed while we did both. Almada Label's film plays in the copy as on
// the live page, but its player was put back to "paused" at every scroll, and the site's still photo stayed over it
// (held-back stores, 2026-12-30). A film that plays by itself says so. Other platforms. PRESERVE_OFF=filmStates
const FILM_STATE = /(^|[-_])(playing|paused|waiting|seeking|buffering|has-started|ended|user-active|user-inactive)$/;
export function filmStates($) {
  let n = 0;
  $('[data-pv-spy],[data-pv-ws],[class*="-paused"]').each((_, e) => {
    const el = $(e), film = el.find('video'); if (film.length !== 1 || /\bplyr\b/.test(el.attr('class') || '')) return;
    const keep = (l) => l.filter((c) => !FILM_STATE.test(c)); let hit = 0;
    try {
      const d = JSON.parse(el.attr('data-pv-spy')), v = keep(d.v);
      if (v.length !== d.v.length) { hit = 1; if (!v.length) el.removeAttr('data-pv-spy'); else el.attr('data-pv-spy', JSON.stringify({ ...d, v, s0: keep(d.s0), b: d.b.map((x) => [x[0], x[1], keep(x[2]), ...x.slice(3)]) })); }
    } catch { /* no such mark */ }
    try {
      const d = JSON.parse(el.attr('data-pv-ws')), out = Object.keys(d).filter((k) => k[0] === '.' && FILM_STATE.test(k.slice(1)));
      if (out.length) { hit = 1; for (const k of out) delete d[k]; if (Object.keys(d).some((k) => k !== '~')) el.attr('data-pv-ws', JSON.stringify(d)); else el.removeAttr('data-pv-ws'); }
    } catch { /* no such mark */ }
    const p = (el.attr('class') || '').split(/\s+/).find((c) => /[a-z]-paused$/.test(c));
    if (p && film.is('[autoplay]')) { hit = 1; el.removeClass(p).addClass(p.replace(/paused$/, 'playing')); }
    n += hit;
  });
  return n;
}
// A slideshow of one slide: its library writes the slide's width and the row's height in pixels and keeps them up as the
// window changes; our player has nothing to play there and left the recorded ones. Almada Label's big photo ended short of
// a wider window's edge, and the one for narrow windows, recorded out of sight, had no height at all (held-back stores,
// 2026-12-30). One slide to a row at every width is as wide as the row, and a row as tall as its slide needs no
// number. Other platforms. PRESERVE_OFF=swiperOneSlide
export function loneSlides($) {
  let n = 0;
  $('[data-pv-swiper]').each((_, e) => {
    let c; try { c = JSON.parse($(e).attr('data-pv-swiper')); } catch { return; }
    if (c.vert || (c.effect && c.effect !== 'slide') || ![c.spv, ...(c.bp ? [c.bp.base?.[0], ...(c.bp.at || []).map((x) => x[1])] : [])].every((x) => x === 1)) return;
    const wr = $(e).find('.swiper-wrapper').first(), sl = wr.children().not('style,script,template'); if (sl.length !== 1 || !sl.is('.swiper-slide')) return;
    const put = (x, f) => { const was = x.attr('style') || '', now = was.split(';').map((d) => d.trim()).filter(Boolean).map(f).filter(Boolean).join('; '); if (now !== was) x.attr('style', now); };
    put(sl, (d) => (/^width\s*:\s*[\d.]+px$/i.test(d) ? 'width: 100%' : d));
    if (c.autoHeight) put(wr, (d) => (/^height\s*:\s*[\d.]+px$/i.test(d) ? '' : d));
    n++;
  });
  return n;
}
// Gallery arrows as they looked when the page opened (capture.mjs recordGalleriesInPage notes it in data-pv-arrow0
// when our presses left them switched off). Classes our pipeline added are kept. PRESERVE_OFF=arrowsRestLook
export function arrowsAtOpen($) {
  let n = 0;
  $('[data-pv-arrow0]').each((_, e) => { let was = null; try { was = JSON.parse($(e).attr('data-pv-arrow0')); } catch {} $(e).removeAttr('data-pv-arrow0'); if (!was || ruleOff('arrowsRestLook')) return;
    for (const [a, v] of Object.entries(was)) { if (a === 'class' && v != null) { const keep = String($(e).attr('class') || '').split(/\s+/).filter((c) => /^(preserve-|pv-)/.test(c)); $(e).attr('class', [...String(v).split(/\s+/).filter(Boolean), ...keep].join(' ')); } else if (v == null) $(e).removeAttr(a); else $(e).attr(a, v); }
    n++; });
  return n;
}

export function serverVariants() {
  const fontSwap = (t, ct) => (/css/.test(ct) ? t.replace(/font-display:\s*(auto|block)/g, 'font-display:swap').replace(/@font-face\s*{(?![^}]*font-display)/g, '@font-face{font-display:swap;') : t);
  return Object.fromEntries(Object.entries(VARIANTS).map(([k]) => [k, { resizeImages: true, transformText: fontSwap }]));
}

// Inline trackers and other non-visual code; owner code matching these is not kept.
const DROP_INLINE = [/gtag\(|dataLayer|fbq\(|_gaq|ga\(\s*['"]create|hotjar|_hjSettings|clarity|klaviyo|pintrk|ttq\.|snaptr|_linkedin|twq\(/, /SQUARESPACE_LAUNCH_TIME|Static\.COOKIE_BANNER|SQS_RUM|RecordHit|census/];

// A control that opens something (aria-controls) is left to do that, unless it is a link to another page: a menu
// heading that is also a link (most Shopify themes: "Shop" opens its list on hover and goes to /collections on a
// press) left the snapshot (Little Howdy, La Chenaie, Shopify round 1).
// A button that says it buys ("Add to cart", "Buy now") shows the note wherever it sits: themes' quick-add buttons
// are plain buttons outside any form, worked by the theme's script, and did nothing at all in the copy (Besame
// Cosmetics' sixteen, Detour Coffee, Shopify round 4, 2026-12-22). One with a recorded press of its own keeps it.
// So does one that names a drawer it opens (aria-controls) when no press of it was recorded: nothing in the copy
// opens that drawer (Mackage's "Choose options" on every product card but the first, 2026-12-22).
// And where the recorded press of a buying button opens a window that has nothing to show in the copy, the note is
// shown after all: Mackage's quick-buy window is drawn by its component's own inner structure, which the copy does
// not have, so the one recorded "Choose options" opened nothing and said nothing (buy-button-no-note, 2026-12-23).
// An arrow or dot one of our own players answers is left to it, wherever it sits: Horizon puts a product card's
// picture arrows inside the card's link, so every press of one showed the "links are disabled" note and moved
// nothing (mycedarandstone and two more Horizon stores, Shopify round 2).
// (A link to another page that carries data-action is left to whatever stand-in of ours answers it, but it never
// leaves the copy: if nothing on the page changes after the press, the note is shown. A theme's cart icon,
// a[href="/cart"][data-action="toggle-cart"], took the visitor out of the copy; Buzzclear, 2026-12-22.)
// A country or language picker (Shopify's localization form) whose list nothing recorded opens says so too: the button
// names its list, so it was left to a player that was never there, and a press did nothing at all on about fourteen
// stores (Shopify working set, 2026-12-27). The recorder keeps out of forms.
// So does a cart, search or sign-up button after which nothing comes up: the panel it opens on the live page is fetched
// or drawn by the store's script, so no press of it was recorded, and it did nothing and said nothing (Contour & Kin's
// cart, Vino Disco's and Cranks and Coffee's search, Mackage's sign-up, 2026-12-27). What stands on the screen is
// compared before and after; one that brings anything up, scrolls, or puts the pointer in a field is left alone.
// The note stands at the foot of what the visitor sees. A menu that slides the page aside can make a phone lay the page
// out wider than its screen while it is open; "24 px from the bottom" is then far below the glass, and a link tapped in
// that menu seemed to do nothing (Bezier Games, Shopify, 2026-12-29). The visible part is asked for in that case.
export const REPLICA_SCRIPT = `<script id="preserve-replica">(function(){
var SELF='[data-pv-gal],[data-pv-swiper],[data-pv-scr],[data-pv-tick],[data-pv-reveal],.slick-slider,.swiper,.flickity-enabled,.splide,.glide,.keen-slider';var t,LINK='You\\u2019re viewing a snapshot of how this page looks and feels. Links to other pages have been disabled.',FORM='You\\u2019re viewing a snapshot of how this page looks and feels. Forms and checkout have been disabled.';function toast(msg){if(!t){t=document.createElement('div');t.setAttribute('role','status');t.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;transition:all .25s;z-index:2147483647;background:#111;color:#fff;font:500 14px/1.4 system-ui,sans-serif;padding:12px 18px;border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.25);pointer-events:none;max-width:90vw;text-align:center';document.body.appendChild(t)}t.textContent=msg||FORM;try{if(t.showPopover&&document.querySelector('dialog:modal')){t.setAttribute('popover','manual');t.style.inset='auto auto 24px 50%';t.style.margin='0';t.style.border='0';if(t.matches(':popover-open'))t.hidePopover();t.showPopover()}}catch(x){}var bg=document.elementFromPoint(innerWidth/2,innerHeight-40),c='';for(;bg&&bg.nodeType===1;bg=bg.parentElement){c=getComputedStyle(bg).backgroundColor;if(c&&!/rgba\\(.*,\\s*0\\)|transparent/.test(c))break;c=''}var m=(c||'rgb(255,255,255)').match(/\\d+/g)||[255,255,255],dark=(+m[0]*299+ +m[1]*587+ +m[2]*114)/1000<128;t.style.background=dark?'#fff':'#111';t.style.color=dark?'#111':'#fff';var v=window.visualViewport,wide=v&&v.scale<1.02&&innerWidth>v.width+20;t.style.left=wide?v.offsetLeft+v.width/2+'px':'50%';t.style.bottom=wide?innerHeight-v.offsetTop-v.height+24+'px':'24px';t.style.maxWidth=wide?v.width*.9+'px':'90vw';requestAnimationFrame(function(){t.style.opacity=1;t.style.transform='translateX(-50%)'});clearTimeout(t._h);t._h=setTimeout(function(){t.style.opacity=0;t.style.transform='translateX(-50%) translateY(20px)'},2600)}
document.addEventListener('click',function(e){dead(e);if(e.target.closest&&e.target.closest('[data-pv-scr-by],[data-pv-gal-next],[data-pv-gal-prev],[data-pv-gal-pick],[data-pv-swiper-next],[data-pv-swiper-prev]'))return;var a=e.target.closest&&e.target.closest('a[href],button[type=submit],input[type=submit],form button,[class*="klaviyo-form"] button,button[class*="form-button"],.sqs-add-to-cart-button,.ps-add-to-cart-button,[data-add-to-cart],.sqs-block-button-element,.ps-block-button-element');
var b=a?(/^(BUTTON|INPUT)$/.test(a.tagName)?a:null):(e.target.closest&&e.target.closest('button,[role=button],input[type=button]'));if(b&&/\\b(add to (cart|bag|basket)|buy( it)? now|purchase|checkout|book now|reserve|(choose|select) options|quick ?(add|buy|shop|look|view))\\b/i.test(((b.textContent||'').trim().replace(/\\s+/g,' ').slice(0,60)||b.value||'')+' '+(b.getAttribute('title')||'')+' '+(b.getAttribute('aria-label')||''))){a=b;var buy=1}
if(!a)return;
if(!buy&&a.tagName==='A'&&a.matches('[data-action]')&&!a.matches('[data-folder-id],[data-folder],.header-nav-folder-title')&&!a.closest('[data-pv-actc]')){var h0=a.getAttribute('href')||'';if(h0&&h0[0]!=='#'&&!/^javascript:/i.test(h0)&&!a.hasAttribute('data-pv-internal')){e.preventDefault();var ch=0,mo=new MutationObserver(function(rs){for(var i=0;i<rs.length;i++){var t=rs[i].target;if(t.nodeType!==1)t=t.parentElement;if(!t||!t.closest(SELF))ch=1}});mo.observe(document.body,{subtree:true,childList:true,attributes:true});setTimeout(function(){mo.disconnect();if(!ch)toast(LINK)},350)}return}
if((!buy&&a.matches('[data-folder-id],[data-folder],.header-nav-folder-title,[data-action]'))||a.closest('[data-pv-actc]')){if(buy)shown(a);return}
if(a.tagName!=='A'&&a.hasAttribute('aria-controls')&&(!buy||a.hasAttribute('data-pv-at'))&&!(a.form&&/localization/.test(a.form.getAttribute('action')||'')&&!a.form.contains(a.closest('[data-pv-at]')))){if(buy)shown(a);return}
if(a.tagName==='A'){if(a.hasAttribute('data-pv-internal'))return;var h=a.getAttribute('href')||'';if(h===''||h[0]==='#'||/^javascript:/i.test(h))return;var u=new URL(h,location.href);if(u.origin===location.origin&&u.pathname===location.pathname&&u.hash)return}
e.preventDefault();e.stopImmediatePropagation();toast(a.tagName==='A'?LINK:FORM)},true);
function dead(e){var q=e.target.closest&&e.target.closest('button,summary,[role=button]');if(!q||q.hasAttribute('data-pv-at')||q.closest(SELF+',[data-pv-actc]'))return;var n=[q.getAttribute('aria-label'),q.title,(q.textContent||'').trim().slice(0,40),q.getAttribute('class'),q.id,q.getAttribute('aria-controls')].join(' ');if(!/(^|[^a-z])(cart|basket|bag|search|sign-?up|newsletter|subscribe)/i.test(n))return;
var at=function(){var o=[];for(var i=0;i<12;i++)for(var j=0;j<12;j++)o.push(document.elementFromPoint(innerWidth*(i+.5)/12,innerHeight*(j+.5)/12));return o},w=at(),y=scrollY,f=document.activeElement;setTimeout(function(){var g=document.activeElement;if(Math.abs(scrollY-y)>4||(g!==f&&g&&/^(INPUT|TEXTAREA)$/.test(g.tagName)))return;var z=at();for(var i=0;i<z.length;i++)if(z[i]!==w[i]&&z[i]!==t&&!(z[i]&&z[i].closest(SELF)))return;toast(FORM)},600)}
function shown(a){var id=a.getAttribute('aria-controls'),g=id&&document.getElementById(id),P=[[.5,.5],[.9,.5],[.1,.5],[.5,.9]],at=function(p){return document.elementFromPoint(innerWidth*p[0],innerHeight*p[1])},h=g?0:P.map(at);if(id&&!g)return;setTimeout(function(){if(g){var q=g.querySelectorAll('*');for(var i=0;i<q.length&&i<400;i++){var r=q[i].getBoundingClientRect();if(r.width>40&&r.height>40&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth)return}}else for(var k=0;k<P.length;k++)if(at(P[k])!==h[k])return;toast(FORM)},500)}
document.addEventListener('submit',function(e){e.preventDefault();e.stopImmediatePropagation();toast(FORM)},true);
})();</script>`;

// An image block whose caption card "slides up" (image block setting) shows its title and button once half the picture
// is on screen; the capture only saw it revealed (Field Theory's GEAR card, Jeremy's review 2026-11-30).
// The reveal player as a copy gets it. Off Squarespace, a scroll entrance whose part also carries an entrance of
// its own styles that plays as the page opens (a theme's ".aos-animate" animation, the class saved on the part) is
// ours to play: the copy opened with that animation at its first frame, the part read as "held unseen by its own
// styles", our record was left out, and the part's own animation then played at once, out of sight below the first
// screen, where the live page fades it in as it is reached (Spence's tab headings and a caption, Shopify working
// set, 2026-12-22). The part's own finite animations are taken to their end before "unseen" is judged: one that
// its styles really hold unseen still is, and is left alone as before. Opening records (f of -3) are untouched.
// PRESERVE_OFF=revealOwnEntrance
// And off Squarespace, a part whose entrance has played stays at the entrance's end, though it was saved at its start:
// Amby's cards and headings (a Framer site, whose appear effects had not run on them when the page was saved) rose
// into view as you scrolled and vanished again the moment their entrance ended, and most of the desktop copy stood
// empty (custom-built sites, every round, 2026-12-24). The end look is written on the part where the saved look
// differs; a move a scroll effect of ours drives is left to it. PRESERVE_OFF=revealEndKept
// On Squarespace too since 2026-12-27: a portrait block saved at its entrance's start faded in and snapped back to
// unseen (first copies of the 60-site test). Where the saved look is the entrance's end, as it nearly always is,
// nothing is written. An entrance that plays backwards ends at its first keyframe and is left as before.
// PRESERVE_OFF=revealEndKeptAll
function revealScript() {
  let s = REVEAL_SCRIPT;
  if ((otherPlatform() || !ruleOff('revealEndKeptAll')) && !ruleOff('revealEndKept')) s = s.replace("H.forEach(function(p){if(was[p][0])el.style.setProperty(kb(p),was[p][0],was[p][1]);else el.style.removeProperty(kb(p))});pr.remove();", "H.forEach(function(p){var v=cp[p];if(v!=null&&v!=='')el.style.setProperty(kb(p),v,'important');else if(was[p][0])el.style.setProperty(kb(p),was[p][0],was[p][1]);else el.style.removeProperty(kb(p))});pr.remove();").replace('a.onfinish=function(){if(--n<=0)o.as.forEach(function(b){b.cancel()})};',
    "a.onfinish=function(){if(--n>0)return;var el=o.el,E={},sc=el.hasAttribute('data-pv-scroll');o.as.forEach(function(b){try{if(/reverse/.test(b.effect.getTiming().direction))return;var k=b.effect.getKeyframes(),f=k[k.length-1];for(var p in f)if(!/^(offset|easing|composite|computedOffset)$/.test(p)&&!(sc&&/^(transform|translate|scale|rotate)$/.test(p))&&!b.effect.pseudoElement)E[p]=f[p]}catch(x){}});o.as.forEach(function(b){b.cancel()});var cs=getComputedStyle(el);for(var p in E)if(String(cs[p])!==String(E[p]))el.style.setProperty(kb(p),E[p])};");
  // A lazy picture that is, or is inside, a part held at its entrance's start waits wherever that start pose puts it,
  // and one held off to the side, outside the window, is never loaded by the browser: Branchspace's three pictures
  // slide in from the sides at the foot of its phone page, two popped in late and the third, held left of the window,
  // never loaded at all (Webflow, 2026-12-26; the live page sets the pose only shortly before, so they load first).
  // Such pictures are loaded once their part is within 1,500 px below the window. PRESERVE_OFF=revealLazyLoaded
  if (otherPlatform() && !ruleOff('revealLazyLoaded')) s = s.replace("function upd(){var vh=innerHeight;L.forEach(function(o){if(!o.done&&top(o.el)<vh*(1-o.f))go(o)})}",
    "function ld(o){o.ld=1;var e=o.el,l=[].slice.call(e.querySelectorAll('img[loading=lazy],iframe[loading=lazy]'));if(e.getAttribute('loading')==='lazy')l.push(e);l.forEach(function(x){x.setAttribute('loading','eager')})}"
    + "function upd(){var vh=innerHeight;L.forEach(function(o){if(o.done)return;var t=top(o.el);if(!o.ld&&t<vh+1500)ld(o);if(t<vh*(1-o.f))go(o)})}");
  if (!otherPlatform() || ruleOff('revealOwnEntrance')) return s;
  const a = 'if(c.f<0&&unseen(el))return;';
  const fin = "e.getAnimations().forEach(function(a){var t=a.effect&&a.effect.getComputedTiming();if(t&&isFinite(t.endTime))a.finish()})";
  // The same for a section round the part that has a scroll entrance of its own: Mini Mad Things' sections carry their
  // theme's fade as well, at 0 as the page opens, so the cards inside (set off 0.149 of a window before they come in)
  // read as held unseen, lost their records and were simply there (2026-12-27). One whose record is an opening of the
  // page keeps its own animation. PRESERVE_OFF=revealParentOwn
  const up = ruleOff('revealParentOwn') ? '' : "for(var e=el.parentElement,i=0;e&&i<8;e=e.parentElement,i++)if(e.hasAttribute('data-pv-reveal')){var pc=JSON.parse(e.getAttribute('data-pv-reveal'));if(pc&&pc.a&&pc.f>-3)" + fin + "}";
  return s.replace(a, "if(c.f<0){if(c.f>-3)try{" + fin.replace('e.', 'el.') + ";" + up + "}catch(e){}if(unseen(el))return}");
}
const CARD_REVEAL_SCRIPT = `<script id="preserve-card-reveal">(function(){
var figs=[].slice.call(document.querySelectorAll('figure.individual-text-animation-slide-up'));if(!figs.length)return;
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(reduce||!('IntersectionObserver' in window))return;
var E='.8s cubic-bezier(.4,0,.2,1)',st=document.createElement('style');
st.textContent='figure.pv-card .image-card{transition:opacity '+E+',transform '+E+'}figure.pv-card-wait .image-card{opacity:0!important;transform:translateY(20px)!important}';document.head.appendChild(st);
figs.forEach(function(f){f.classList.add('pv-card','pv-card-wait')});
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.remove('pv-card-wait');io.unobserve(e.target)}})},{threshold:0.5});
requestAnimationFrame(function(){requestAnimationFrame(function(){figs.forEach(function(f){io.observe(f)})})});
})();</script>`;

// Will Myers' mega menu (a Squarespace plugin): live, each panel is as wide as the page's client area and its section
// 100vw, so the panel shows the site's styled scrollbar along its bottom; the panel is as tall as the open section at the
// current width. The capture froze both at 1440 (Field Theory's Shop menu, Jeremy's review 2026-11-30).
// The plugin's "inset" layout is narrower than the page: the panel is its own maximum width, never more than the page
// less a margin each side (4% by default), and the box holding it sits that margin in. Ontario Lacrosse's panels are
// 1,325 of 1,440 wide; stretched to the page, the buttons in them were pushed right and widened past the white panel
// (Jeremy, 2026-12-10). Inset panels keep the width the capture saw at the capture width (CW, set by the build) and
// scale with the page at others. The small arrow under the open menu's name is shown under that name, as live.
const MEGAMENU_SCRIPT = `<script id="preserve-megamenu">(function(){
var CW=1440;
// Mega menu panels: like the live site, each panel is as wide as the page's client area (viewport minus the
// page scrollbar) while its section is 100vw, so the panel scrolls sideways and shows the site's styled
// (red) scrollbar along its bottom edge. Panel height follows the open panel's section at the current width.
var m=document.querySelector('.wm-mega-menu');if(!m)return;var w=m.querySelector('.mega-menu-wrapper');if(!w)return;
function items(){return [].slice.call(m.querySelectorAll('.mega-menu-item'))}
var inset=m.getAttribute('data-layout')==='inset',w0=0,x0=0,mx=parseFloat(w.style.transform.replace(/^.*translateX\\(([-0-9.]+)px\\).*$/,'$1'));
items().forEach(function(i){var v=parseFloat(i.style.width);if(v>w0)w0=v});if(!(w0>0))inset=false;if(!isNaN(mx))x0=mx;
var r0=inset?Math.max(0,(1-w0/CW)/2):0;
function fitW(){var cw=document.documentElement.clientWidth;
if(!inset){items().forEach(function(i){i.style.width=cw+'px'});return}
var mid=Math.abs(x0-(CW-w0)/2)<2,n=cw===CW?w0:mid?cw*(1-2*r0):w0*cw/CW,x=mid?(cw-n)/2:x0*cw/CW;
items().forEach(function(i){i.style.width=n+'px'});w.style.width=n+'px';w.style.transform='translateX('+x+'px)'}
var ar=m.querySelector('.mega-menu-arrow');
function fitA(){if(!ar)return;var a=m.classList.contains('open')&&m.querySelector('.mega-menu-item.active');var l=a&&a.id&&document.querySelector('[aria-controls="'+a.id+'"]');
if(!l||!l.getBoundingClientRect().width){ar.style.opacity='0';return}var q=l.getBoundingClientRect(),p=ar.offsetParent,pl=p?p.getBoundingClientRect().left:0;
ar.style.transition='opacity .2s';ar.style.left=(q.left+q.width/2-pl-ar.offsetWidth/2)+'px';ar.style.opacity='1'}
function fitH(){var a=m.classList.contains('open')&&m.querySelector('.mega-menu-item.active');var s=a&&a.querySelector('section');
if(!s){w.style.removeProperty('height');items().forEach(function(i){i.style.removeProperty('height')});return}
var h=Math.round(s.getBoundingClientRect().height)+'px';w.style.height=h;items().forEach(function(i){i.style.height=h});m.style.setProperty('--active-menu-height',h)}
function fit(){fitW();fitH()}
new MutationObserver(function(){fitH();fitA()}).observe(m,{attributes:true,attributeFilter:['class','data-active-menu'],subtree:true});
var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(fit,60)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);addEventListener('load',fit);fit();
})();</script>`;

// A summary block in carousel design that the capture never saw working (hidden at the capture width; One Mag's "ONE
// Online" shows only below 1024 wide): Next/Previous move the row a page of cards at a time and the arrow at the end
// greys out, as live (Jeremy's review 2026-11-30). Carousels the capture recorded (data-pv-gal) keep their player.
// Shape blocks (a circle, a blob, a burger outline) keep their own proportions at every width: Squarespace's script fits
// the shape inside its grid cell on every resize, one side filling the cell and the other set in pixels. The capture
// froze those pixels, so at other widths circles turned into ovals (Developt, Fred's Eatery, Orestis Georgiou; gap row
// 135, Jeremy: a picture's shape must never change with the width). Only shapes the capture saw fitted (one side in
// pixels) and that have a drawing box; rectangles meant to fill the cell (both sides 100%) are left alone.
// A rounded rectangle is drawn afresh for its box on every resize, as Squarespace does, so its corners keep their size
// in pixels: stretched, its corners narrowed below the capture width and showed past a picture rounded the same way
// sitting on it (Bowen Island Kayaking's tour cards, a white edge on the curved corner; gap row 142).
export const SHAPE_FIT_SCRIPT = `<script id="preserve-shape-fit">(function(){
var S=[].slice.call(document.querySelectorAll('svg.sqs-shape[viewBox]')).filter(function(s){var t=s.getAttribute('style')||'';return /(^|;)\\s*(width|height)\\s*:\\s*100%/.test(t)&&/(^|;)\\s*(width|height)\\s*:\\s*[\\d.]+px/.test(t)});
if(!S.length)return;
function fit(){S.forEach(function(s){var v=(s.getAttribute('viewBox')||'').trim().split(/[\\s,]+/).map(parseFloat),ar=v[2]/v[3],c=s.parentElement;if(!(ar>0)||!c)return;
var w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
if(w/h>ar){s.style.height='100%';s.style.width=(h*ar)+'px'}else{s.style.width='100%';s.style.height=(w/ar)+'px'}})}
fit();addEventListener('resize',fit);addEventListener('load',fit);
if(window.ResizeObserver){var ro=new ResizeObserver(fit);S.forEach(function(s){if(s.parentElement)ro.observe(s.parentElement)})}
})();
(function(){
function rr(w,h,r){return [w/2,0,w-r[0],r[0],r[0],0,0,1,w,r[0],h-r[1],r[1],r[1],0,0,1,w-r[1],h,r[2],r[2],r[2],0,0,1,0,h-r[2],r[3],r[3],r[3],0,0,1,r[3],0]}
var R=[].slice.call(document.querySelectorAll('svg.sqs-shape[viewBox]')).map(function(s){var ps=s.querySelectorAll('path');if(ps.length!==1)return null;
var v=(s.getAttribute('viewBox')||'').trim().split(/[\\s,]+/).map(parseFloat),n=(ps[0].getAttribute('d')||'').match(/-?[\\d.]+/g);if(!n||n.length!==34||!(v[2]>0&&v[3]>0))return null;n=n.map(parseFloat);
var r=[n[3],n[11],n[19],n[27]],e=rr(v[2],v[3],r);for(var i=0;i<34;i++)if(Math.abs(e[i]-n[i])>0.6)return null;return {s:s,p:ps[0],r:r}}).filter(Boolean);
if(!R.length)return;
function draw(){R.forEach(function(x){var b=x.s.getBoundingClientRect(),w=x.s.clientWidth||b.width,h=x.s.clientHeight||b.height;if(!(w>0&&h>0))return;
var r=x.r.map(function(q){return Math.min(q,w/2,h/2)}),f=function(q){return Math.round(q*100)/100};
x.s.setAttribute('viewBox','0 0 '+f(w)+' '+f(h));
x.p.setAttribute('d','M'+f(w/2)+',0 H'+f(w-r[0])+' A'+f(r[0])+','+f(r[0])+' 0 0 1 '+f(w)+','+f(r[0])+' V'+f(h-r[1])+' A'+f(r[1])+','+f(r[1])+' 0 0 1 '+f(w-r[1])+','+f(h)+' H'+f(r[2])+' A'+f(r[2])+','+f(r[2])+' 0 0 1 0,'+f(h-r[2])+' V'+f(r[3])+' A'+f(r[3])+','+f(r[3])+' 0 0 1 '+f(r[3])+',0 Z')})}
draw();addEventListener('resize',draw);addEventListener('load',draw);
if(window.ResizeObserver){var ro=new ResizeObserver(draw);R.forEach(function(x){ro.observe(x.s)})}
})();</script>`;

const SUMMARY_PAGER_SCRIPT = `<script id="preserve-summary-pager">(function(){
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
[].forEach.call(document.querySelectorAll('.summary-block-setting-design-carousel .summary-item-list-container'),function(c){
var list=c.querySelector('.summary-item-list'),prev=c.querySelector('.summary-carousel-pager-prev'),next=c.querySelector('.summary-carousel-pager-next');
if(!list||!prev||!next||c.closest('[data-pv-gal]')||c.querySelector('[data-pv-gal]')||/(^|\\s)(ps|sqs)-hidden(\\s|$)/.test(next.className))return;
var items=[].filter.call(list.children,function(e){return e.classList.contains('summary-item')});if(items.length<2)return;
var step=100+Math.abs(parseFloat(list.style.marginLeft)||0),page=0;
// Saved part way along (the live one had moved on by itself): the arrows carry on from there, not from the first page.
var m0=/translateX\\((-?[\\d.]+)%\\)/.exec(list.style.transform||'');if(m0)page=Math.max(0,Math.round(-parseFloat(m0[1])/step));
// Unless the owner's own code presses the arrow on a timer (marked at build): a visitor to the live page sees the first
// page first, and that code, which runs in the copy too, takes it on from there.
var f1=list.hasAttribute('data-pv-first');if(f1)page=0;
function inView(){var w=items[0].getBoundingClientRect().width,W=c.getBoundingClientRect().width;return w&&W?Math.max(1,Math.round(W/w)):items.length}
function pages(){return Math.max(1,Math.ceil(items.length/inView()))}
function mark(b,off){b.classList.toggle(document.getElementById('pv-css')?'ps-disabled':'sqs-disabled',off);b.setAttribute('aria-disabled',off?'true':'false');b.style.opacity=off?'0.4':'1';b.style.cursor=off?'default':'pointer'}
function draw(anim){var n=pages();if(page>n-1)page=n-1;list.style.transition=anim&&!reduce?'transform 0.4s':'none';
list.style.transform='translateX('+(-page*step)+'%)';mark(prev,page<=0);mark(next,page>=n-1)}
function go(d){return function(e){e.preventDefault();var p=Math.max(0,Math.min(pages()-1,page+d));if(p!==page){page=p;draw(true)}}}
prev.addEventListener('click',go(-1));next.addEventListener('click',go(1));
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){if(page)draw(false)},60)});
if(f1)draw(false);
});
})();</script>`;

// Squarespace 7.1 fixed headers turn solid ("shrink") once the page scrolls; its script did that on the live site.
// Measured live (Dec 4, backbipoc, Mei Wen See, Myrtle Green, Hotel Weekend): the scrolled look starts once the page
// is more than 10 px down and goes again at 10 px or less. Set to "scroll back", the header also slides away on any
// downward scroll past that point, and comes back only after more than 200 px of unbroken upward scroll: a downward
// nudge, or a pause of about 0.4 s between scroll steps, starts the count again. At the top it always shows, and
// never hides while the menu is open. The slide is the site's own rule (0.14 s); ours is only a stand-in for a page
// without one.
const HEADER_SCRIPT = `<script id="preserve-header">(function(){var b=document.body;if(!b.classList.contains('tweak-fixed-header'))return;var h=document.querySelector('header.header,#header');if(!h)return;
var back=b.classList.contains('tweak-fixed-header-style-scroll-back'),y0=scrollY,run=0,t0=0;if(back&&!h.style.transition&&!/transform|all/.test(getComputedStyle(h).transitionProperty))h.style.transition='transform .14s ease-in-out';
function f(){var y=scrollY,top=y<=10,now=Date.now();h.classList.toggle('shrink',!top);if(back){var hide=h.style.transform!=='';if(now-t0>400)run=0;t0=now;
if(y>y0){run=0;hide=true}else if(y<y0){run+=y0-y;if(run>200)hide=false}if(top||/menu-open/.test(b.className))hide=false;h.style.transform=hide?'translateY(-100%)':''}y0=y}
addEventListener('scroll',f,{passive:true});f()})();</script>`;

// "Open in lightbox" on an image block (Myrtle Green's 18 garden pictures, Dec 4): a click shows the picture large over a
// dark screen. Measured live: a black backdrop at 95%, the picture fitted inside 18 px top and bottom and 29 px each side,
// a 24 px pale X 18 px from the top and 29 px from the right; it fades in and out over 0.2 s, evenly. A click on the
// picture leaves it open; the X, Escape or a click beside the picture closes it; the page doesn't scroll behind it.
// One picture at a time, as live (the arrow keys do nothing). Our own small viewer, not the site's.
const LIGHTBOX_SCRIPT = `<script id="preserve-lightbox">(function(){
var box=null,ov0='';function close(){if(!box)return;var b=box;box=null;b.style.opacity='0';document.body.style.overflow=ov0;setTimeout(function(){b.remove()},200)}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('[data-pv-lightbox-btn]');if(!t||box)return;var im=t.querySelector('img');if(!im)return;e.preventDefault();e.stopPropagation();
var light=t.getAttribute('data-pv-lightbox-btn')==='light';box=document.createElement('div');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Image');box.setAttribute('data-pv-lightbox','');
box.style.cssText='position:fixed;inset:0;z-index:2147483646;opacity:0;transition:opacity .2s linear';
var bg=document.createElement('div');bg.style.cssText='position:absolute;inset:0;background:'+(light?'#fff':'#000')+';opacity:.95';
var pic=document.createElement('img');pic.alt=im.alt||'';pic.src=im.currentSrc||im.src;pic.style.cssText='position:absolute;left:29px;top:18px;width:calc(100% - 58px);height:calc(100% - 36px);object-fit:contain;max-width:none;max-height:none;margin:0';
var x=document.createElement('button');x.setAttribute('aria-label','Close');x.style.cssText='position:absolute;right:29px;top:18px;width:24px;height:24px;padding:0;border:0;background:none;cursor:pointer;color:'+(light?'#333':'#ccc');
x.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l14 14M19 5L5 19"/></svg>';
box.appendChild(bg);box.appendChild(pic);box.appendChild(x);document.body.appendChild(box);ov0=document.body.style.overflow;document.body.style.overflow='hidden';
box.addEventListener('click',function(ev){ev.stopPropagation();if(ev.target===x||x.contains(ev.target))return close();
var r=pic.getBoundingClientRect(),w=pic.naturalWidth||r.width,h=pic.naturalHeight||r.height,k=Math.min(r.width/w,r.height/h),dw=w*k,dh=h*k,l=r.left+(r.width-dw)/2,tp=r.top+(r.height-dh)/2;
if(ev.clientX<l||ev.clientX>l+dw||ev.clientY<tp||ev.clientY>tp+dh)close()});
box.offsetHeight;box.style.opacity='1';x.focus({preventScroll:true})},true);
document.addEventListener('keydown',function(e){if(box&&e.key==='Escape')close()});
})();</script>`;

// Squarespace look-and-feel motion, replayed without Squarespace's scripts (~2 KB instead of ~1.5 MB):
//  - entrance animations: elements carry preFade/preSlide/preScale/preClip/preFlex (hidden start state); Squarespace adds
//    fadeIn/slideIn/... when they enter the screen. The capture saw them all revealed, so the build strips the "In"
//    class and this script adds it back as each element scrolls into view (first-screen ones animate on load).
//  - scrolling text (Marquee block): the text slides along its SVG path; the loop shifts textPath startOffset.
// Squarespace starts an entrance as soon as any of it is on screen: The Garret Group's two lines along the bottom edge of
// the first screen (their top 23 pixels above it) faded in live and stayed hidden in the copy, which waited until they were
// 5% of the window in (Nov 28 showcase re-run).
const MOTION_SCRIPT = `<script id="preserve-motion">(function(){
var M={preFade:'fadeIn',preSlide:'slideIn',preScale:'scaleIn',preClip:'clipIn',preFlex:'flexIn'};
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var els=document.querySelectorAll('.preFade,.preSlide,.preScale,.preClip,.preFlex');
function show(el){for(var k in M)if(el.classList.contains(k))el.classList.add(M[k])}
if(reduce||!('IntersectionObserver' in window)){els.forEach(show)}else{
// Watched by its box as laid out, not as its start pose moves it: Gucha Gucha's arch picture starts 30% of its height
// lower, which put it below the first screen at 1440 wide, so it never came in; live, it fades up at load (58-site run,
// Dec 4). The wrapper it sits in is that box when it is the same size; otherwise the element itself.
var by=new Map();function box(el){var p=el.parentElement;if(p&&p!==document.body&&Math.abs(p.offsetHeight-el.offsetHeight)<=2&&Math.abs(p.offsetWidth-el.offsetWidth)<=2)return p;return el}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;(by.get(e.target)||[]).forEach(show);io.unobserve(e.target)})},{rootMargin:'0px'});
els.forEach(function(el){var b=box(el);if(!by.has(b))by.set(b,[]);by.get(b).push(el);io.observe(b)})}
if(reduce)return;
document.querySelectorAll('.Marquee').forEach(function(m){
var tp=m.querySelector('textPath.Marquee-svg-text'),path=m.querySelector('path.Marquee-path'),svg=m.querySelector('svg.Marquee-svg');if(!tp)return;
var ts=[].slice.call(tp.querySelectorAll('tspan')),G=[].slice.call(m.querySelectorAll('textPath.Marquee-svg-group tspan')),n=G.length||1;
// Squarespace hides the copies of the text that are off screen and shows them as they slide in; the capture saw some
// hidden, so they would pass by as gaps (Frankly Good Coffee's "seen at..." strip, Nov 29 showcase re-run). All are shown.
ts.forEach(function(t){if(t.style.display==='none')t.style.removeProperty('display')});
var X0=ts.map(function(t){return parseFloat(t.getAttribute('x'))||0});if(ts.length<=n)return;
var w0=X0[n]-X0[0];if(!(w0>0))return;
// The spacing, the path and the bar's height were written for the text size at capture. The text size follows the
// width, so all of it is scaled by how much the text itself grew or shrank (item lengths are in the path's dashes).
var D0=path&&path.getAttribute('d'),A0=path&&(path.getAttribute('stroke-dasharray')||'').trim().split(/[\\s,]+/).map(parseFloat);
var L0=0;if(A0)for(var k=0;k<2*n&&k<A0.length;k+=2)L0+=A0[k]||0;
var H0=svg&&parseFloat(svg.style.height),T0=svg&&/translateY\\(([-\\d.]+)px\\)/.exec(svg.style.transform||'');
var sc=1,w=w0;
// Measured on Squarespace's own hidden measuring copy of the items when there is one, which is always laid out.
function fit(){var L=0,Q=G.length?G:ts;for(var k=0;k<n;k++)try{L+=Q[k].getComputedTextLength()}catch(e){}
var s=L0>0&&L>0?L/L0:1;if(!(s>0.2&&s<5)||Math.abs(s-sc)<0.01&&sc!==1)return;
p=p*s/sc;sc=s;w=w0*s;ts.forEach(function(t,i){t.setAttribute('x',String(X0[i]*s))});
if(path&&D0){path.setAttribute('d',D0.replace(/(-?[\\d.]+),(-?[\\d.]+)/g,function(_,x,y){return x+','+(parseFloat(y)*s)}));if(A0)path.setAttribute('stroke-dasharray',A0.map(function(a){return a*s}).join(' '))}
if(H0>0)svg.style.height=(H0*s)+'px';if(T0)svg.style.transform='translateY('+(parseFloat(T0[1])*s)+'px)'}
var sp=parseFloat(m.getAttribute('data-animation-speed')||'1')||1;var dir=m.getAttribute('data-animation-direction')==='right'?-1:1;
var p=-parseFloat(tp.getAttribute('startOffset')||'0')||0;var last=0;
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(fit,80)});if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);fit();
// "Pause on hover": the live block stops dead while the pointer is over it and carries on from there when it leaves
// (measured on Sunnie, Dec 3). The setting rides on the block as data-paused-on-hover.
var hold=false;if(m.getAttribute('data-paused-on-hover')==='true'){m.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')hold=true});m.addEventListener('pointerleave',function(){hold=false})}
function tick(t){var dt=last?Math.min(50,t-last):16.7;last=t;if(!hold)p+=dir*sp*dt/16.7;var i=((p%w)+w)%w;tp.setAttribute('startOffset',String(-i));if(path)path.setAttribute('stroke-dashoffset',String(i));requestAnimationFrame(tick)}
requestAnimationFrame(tick)});
})();
// Accordion blocks (FAQ dropdowns): same attributes and classes Squarespace's own script sets, with its height slide.
// The slide is slow at both ends over 0.25 s, opening and closing alike (measured on Breathpod and Gucha Gucha, Dec 4:
// counted from the click, 8% open at 0.09 s, 25% at 0.13 s, 60% at 0.16 s, 96% at 0.23 s); ours took 0.3 s and was
// fastest at the start.
(function(){
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.accordion-item__click-target');if(!b)return;
var li=b.closest('.accordion-item'),dd=li&&li.querySelector('.accordion-item__dropdown');if(!dd||li.hasAttribute('data-is-item-animating'))return;e.preventDefault();
var list=li.closest('.accordion-items-container'),multi=list&&list.getAttribute('data-should-allow-multiple-open-items')==='true';
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function set(item,open){var d=item.querySelector('.accordion-item__dropdown'),t=item.querySelector('.accordion-item__click-target');if(!d)return;
if(open)item.setAttribute('data-is-open','true');else item.removeAttribute('data-is-open');if(t)t.setAttribute('aria-expanded',open?'true':'false');
if(reduce){d.classList.toggle('accordion-item__dropdown--open',open);return}
item.setAttribute('data-is-item-animating','true');d.classList.add('accordion-item__dropdown--open');var h=d.scrollHeight;
d.style.height=(open?0:h)+'px';d.style.transition='height 250ms cubic-bezier(.65,0,.35,1)';d.offsetHeight;d.style.height=(open?h:0)+'px';
setTimeout(function(){d.style.removeProperty('height');d.style.removeProperty('transition');if(!open)d.classList.remove('accordion-item__dropdown--open');item.removeAttribute('data-is-item-animating')},260)}
var open=li.getAttribute('data-is-open')!=='true';
if(open&&!multi&&list)list.querySelectorAll('.accordion-item[data-is-open="true"]').forEach(function(o){if(o!==li)set(o,false)});
set(li,open)},true);
})();</script>`;

// Header menus, replayed without Squarespace's scripts: the phone menu (burger button opens the full-screen menu,
// folders slide in with a Back link; 7.0 templates' overlay menu too) and folder dropdowns in the desktop bar on touch screens. Same classes and
// attributes Squarespace's header script sets, so the site's own CSS draws and animates everything. Page links inside
// the menu still get the "snapshot" notice; while open, the header takes the menu's colour theme as Squarespace does; links to a spot on this page close the menu first.
const MENU_SCRIPT = `<script id="preserve-menu">(function(){
var b=document.body,mq=window.matchMedia;
function btns(){return document.querySelectorAll('.header-burger-btn')}
function isOpen(){return b.classList.contains('header--menu-open')}
function folders(){return document.querySelectorAll('.header-menu-nav-folder')}
function show(f,on){f.querySelectorAll('a,button').forEach(function(a){a.setAttribute('tabindex',on?'0':'-1')})}
function reset(){folders().forEach(function(f){var r=f.getAttribute('data-folder')==='root';f.classList.toggle('header-menu-nav-folder--active',r);f.classList.remove('header-menu-nav-folder--open');show(f,r)})}
// 7.0 templates (Brine family): a body class shows the full-screen overlay, a class on a folder slides it in.
function set70(open){b.classList.toggle('is-mobile-overlay-active',open);if(!open){document.querySelectorAll('.Mobile-overlay-folder.is-active-folder').forEach(function(f){f.classList.remove('is-active-folder')});var mm=document.querySelector('.Mobile-overlay-menu');if(mm)mm.classList.remove('has-active-folder')}}
function set(open){if(open===isOpen())return;b.classList.toggle('header--menu-open',open);
btns().forEach(function(x){x.classList.toggle('burger--active',open);x.setAttribute('aria-expanded',open?'true':'false');
var o=x.querySelector('.js-header-burger-open-title'),c=x.querySelector('.js-header-burger-close-title');if(o)o.hidden=open;if(c)c.hidden=!open});
var m=document.querySelector('.header-menu');if(m)m.setAttribute('aria-hidden',open?'false':'true');
var hd=m&&m.closest('header');if(hd&&m.hasAttribute('data-section-theme')){if(open){hd._pt=hd.getAttribute('data-section-theme');hd._pc=hd.className;var th=m.getAttribute('data-section-theme');if(hd._pt)hd.classList.remove(hd._pt);if(th)hd.classList.add(th);hd.setAttribute('data-section-theme',th)}else if(hd._pc!=null){hd.className=hd._pc;if(hd._pt!=null)hd.setAttribute('data-section-theme',hd._pt)}}
if(open)reset();else setTimeout(function(){if(!isOpen())reset()},600)}
btns().forEach(function(x){x.setAttribute('aria-expanded','false');x.removeAttribute('tabindex')});
document.addEventListener('click',function(e){var t=e.target.closest&&e.target;if(!t)return;
if(t.closest('.header-burger-btn')){e.preventDefault();set(!isOpen());return}
var mo=t.closest('[data-controller-overlay="menu"],.Mobile-overlay-close,.Mobile-overlay-back');if(mo){e.preventDefault();set70(mo.matches('[data-controller-overlay="menu"]')&&!b.classList.contains('is-mobile-overlay-active'));return}
var ft=t.closest('.Mobile-overlay [data-controller-folder-toggle]');if(ft){e.preventDefault();var fo=document.querySelector('.Mobile-overlay-folder[data-controller-folder="'+ft.getAttribute('data-controller-folder-toggle').replace(/"/g,'')+'"]');if(fo){var on=!fo.classList.contains('is-active-folder');fo.classList.toggle('is-active-folder',on);var mm=document.querySelector('.Mobile-overlay-menu');if(mm)mm.classList.toggle('has-active-folder',on)}return}
var a7=t.closest('.Mobile-overlay a');if(a7&&(a7.getAttribute('href')||'')[0]==='#'){set70(false)}
var a=t.closest('.header-menu a');if(a){
var id=a.getAttribute('data-folder-id');if(id!=null){var to=document.querySelector('.header-menu-nav-folder[data-folder="'+id.replace(/"/g,'\\\\"')+'"]');if(to){e.preventDefault();e.stopImmediatePropagation();var from=a.closest('.header-menu-nav-folder');
if(from){from.classList.add('header-menu-nav-folder--open');show(from,false)}to.classList.add('header-menu-nav-folder--active');show(to,true)}return}
if(a.getAttribute('data-action')==='back'){e.preventDefault();e.stopImmediatePropagation();var cur=a.closest('.header-menu-nav-folder');if(cur){cur.classList.remove('header-menu-nav-folder--active');show(cur,false)}
var prev=document.querySelectorAll('.header-menu-nav-folder--open');prev=prev[prev.length-1];if(prev){prev.classList.remove('header-menu-nav-folder--open');show(prev,true)}return}
var h=a.getAttribute('href')||'';if(h[0]==='#'&&h.length>1){set(false)}return}
var f=t.closest('.header-nav button.header-nav-folder-title[aria-controls]');if(f){e.preventDefault();var ex=f.getAttribute('aria-expanded')!=='true';
document.querySelectorAll('.header-nav button.header-nav-folder-title[aria-expanded="true"]').forEach(function(o){o.setAttribute('aria-expanded','false')});f.setAttribute('aria-expanded',ex?'true':'false');return}
if(!t.closest('.header-nav-item--folder'))document.querySelectorAll('.header-nav button.header-nav-folder-title[aria-expanded="true"]').forEach(function(o){o.setAttribute('aria-expanded','false')})},true);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&b.classList.contains('is-mobile-overlay-active'))set70(false);if(e.key==='Escape'&&isOpen()){set(false);var x=btns();for(var i=0;i<x.length;i++)if(x[i].offsetParent){x[i].focus();break}}});
})();</script>`;

// Slideshows built with Swiper (section sliders from plugins such as Will Myers', carousels in code blocks): the
// capture froze them at the capture width (each slide "1440px" wide, moved by pixel offsets), so a narrower or wider
// window showed them shifted, and nothing advanced. This script lays them out again for the window's own width on
// load and on every resize, and plays them the way the site did: fade or slide, its speed, autoplay delay and loop
// (read at capture into data-pv-swiper; without it, fade from the class name and no autoplay), arrows and dots.
// The row and its slides are known by Swiper's names or, where the site gave Swiper names of its own, by the capture's
// marks (data-pv-sw-w, data-pv-sw-s).
// One that moves up and down a slide at a time ("vert") is laid out and moved along the other axis, with no dragging
// (a drag up or down is the page's scroll); any other vertical one is left as saved. Arrows found near the row and
// not handed to it by the site must be this row's (mineToo, as in the capture).
// Slides the site sizes itself (Swiper's "auto" slides per view, written as spv null) keep the width the site's rules
// give them, and the row moves by where each slide sits, stopping when the last slide's far edge reaches the row's (Katapult's portfolio row, Webflow round 1, 2026-12-10: sized
// before its pictures were in, every slide came out 62 px wide).
// The look of the active slide and dot comes from the classes the capture saw on them, swapped as the active one moves.
// Where the owner's own code is kept and starts the real Swiper on a carousel (Volatus, Webflow, 2026-12-10: the element
// carries .swiper), this stand-in steps aside for that carousel and puts back the look names it had swapped, so the two
// never both move it or disagree about which slide is the one in view. For such a carousel our stylesheet writes the
// looks of Swiper's marks as rules (own-css.mjs, data-pv-states), so no look names are swapped at all.
// A drag swallows the click that ends it (so a dragged card's link is not followed), and only that one: when no click
// came (the pointer let go over another card), the next press of an arrow inside the carousel was swallowed instead
// and did nothing (Lachenaie's product row, Shopify round 2). An arrow's aria-disabled follows the row's ends too.
// Arrows the site never handed to Swiper (an add-on's own buttons that call Swiper from its code, dropped in the copy):
// a control labelled next or previous beside the carousel, within a box that holds no other carousel, is taken as its
// arrow (Dé Gé Courtage's Elfsight reviews row: its arrows did nothing; Webflow round 2, 2026-12-11).
// Slides that hold nothing to show (an add-on that fills in only the few slides around the one in view, the rest left
// as empty placeholders: the same reviews row had 9 of its 100 slides filled when saved) are no stops: the row is the
// filled slides, so it never moves on to a blank stretch.
// A carousel that plays by itself opens on its first slide, as it does for a visitor arriving, not on the slide that
// happened to be showing when the page was saved (De Bildung Academie's fading hero opened on its third picture).
// How many slides show, and the space between them, follow the window widths the site set the carousel up for
// (data-pv-swiper "bp", from Swiper's breakpoints: capture.mjs), worked out afresh each time the row is laid out.
// A self-playing carousel rests on each slide for the site's delay after the slide has arrived, so one round is the
// delay plus the time the move takes (Eddie Rocket's hero: 3 s rest, 1 s move; the copy changed every 3 s, live every 4).
// The row is laid out again whenever its own box changes width, not only when the window does: a window made narrower
// can report the new size before the page has settled (Woonhero's slides came out 1017 wide in a 1024 box after
// 1440 to 1024, "breaks on resize"; Shopify round 3), and a box can change width with no window resize at all.
// The room a row gives its slides is its box without the space the site keeps clear at its two sides (padding), as
// Swiper counts it: a row inset 72 on each side laid its cards out over the whole box, each 47 wider than live, and
// stopped at the wrong place (Capital Group's news and timeline rows, 2026-12-23). Whole numbers of the padding only,
// as Swiper reads them (24.96 counts as 24). window.__pvSwPadOut before the script gives the old count.
// On a row that shows a part of a card more (3.05 across), the last stop lies between two cards: the card after it
// is the one named as showing, as Swiper names it, so the dots and the counter have one to follow.
// Our stylesheet's shared names (z0, z1b…) are part of the look of a slideshow's dot as saved. Beside rules for the site's
// own mark they can be needed (Augustink) or undo it: Sharge's current dot is long and the others short, and in the copy
// the first stayed short and the others long (Shopify working set, 2026-12-30). So both ways are tried as the page
// opens, before anything is drawn: each dot is made the current one in turn, and the way that leaves more dots looking
// as the saved current one and the saved others do is kept. Used by the two slideshow players; other platforms.
// Where both do equally well but one shifts the row, the one that leaves every dot in its place is kept: the first dot's own
// missing margin went round with the mark on Aruwant's hero (still, the gallery player only; 2027-01-02).
// PRESERVE_OFF=sharedNamesStay (the gallery player), window.__pvNoDotWay (both)
const DOT_WAY = `function dotWay(T,pa,pb,w,set,still){var zn=function(c){return !/^z([0-9a-z]{1,2}|\\d[0-9a-z]{2})$/.test(c)},v={on:w.on.filter(zn),off:w.off.filter(zn)};if(window.__pvNoDotWay||!pa||!pb||v.on.length===w.on.length&&v.off.length===w.off.length)return w;
var A=[];T.forEach(function(e){A.push(e);A.push.apply(A,[].slice.call(e.querySelectorAll('*'),0,3))});
var look=function(e){return [e].concat([].slice.call(e.querySelectorAll('*'),0,3)).map(function(x,i){return [null,'::before','::after'].map(function(q){var c=getComputedStyle(x,q);return (i?[]:[parseInt(c.width)]).concat([parseInt(c.height),c.backgroundColor,c.opacity,c.color,c.borderTopColor]).join()}).join('/')}).join('|')};
var N=['class','aria-current','aria-selected','aria-pressed','style'],was=A.map(function(e){return N.map(function(a){return e.getAttribute(a)})}),back=function(m){A.forEach(function(e,i){for(var k=0;k<m;k++)if(was[i][k]===null)e.removeAttribute(N[k]);else if(e.getAttribute(N[k])!==was[i][k])e.setAttribute(N[k],was[i][k])})};
A.forEach(function(e){e.style.setProperty('transition','none','important')});
var X=function(){return T.map(function(e){return e.offsetLeft+','+e.offsetTop+','+e.offsetWidth}).join()},X0=X();
var La=look(pa),Lb=look(pb),bad=function(w){var n=0;w.mv=0;T.slice(0,4).forEach(function(h){T.forEach(function(e){set(e,e===h,w)});if(X()!==X0)w.mv++;T.slice(0,5).forEach(function(e){if(look(e)!==(e===h?La:Lb))n++})});back(4);return n};
var bv=La!==Lb?bad(v):0,bw=La!==Lb?bad(w):0,r=bv<bw||still&&La!==Lb&&bv===bw&&!v.mv&&w.mv?v:w;look(pa);back(5);return r}`;
const SLIDER_SCRIPT = `<script id="preserve-slider">(function(){
${DOT_WAY}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function own(c){return /^[zu][0-9a-z]+$/.test(c)&&c[0]==='z'}
// The look of the slide on show against the others, as our stylesheet's own class names on each: only between
// slides of one kind. Lachenaie's row opens on a card of another kind (the collection's picture, then product
// cards): its own class went to whichever product card came on show, whose picture box fell to nothing.
function kind(e){return e.tagName+' '+[].filter.call(e.classList,function(c){return !own(c)&&!/^u[0-9a-z]+$/.test(c)&&!/^swiper-(slide|pagination-bullet)-/.test(c)}).sort().join(' ')}
function tpl(list,isA){var a=null,b=null;list.forEach(function(e){if(isA(e)&&!a)a=e});list.forEach(function(e){if(a&&!isA(e)&&!b&&kind(e)===kind(a))b=e});
var z=function(e){return e?[].filter.call(e.classList,own):[]};return{on:z(a),off:z(b)}}
function setOn(e,on,t,cls){if(t.on.length&&t.off.length){t.on.concat(t.off).forEach(function(c){e.classList.remove(c)});(on?t.on:t.off).forEach(function(c){e.classList.add(c)})}e.classList.toggle(cls,on)}
document.querySelectorAll('.swiper-initialized,.swiper-container-initialized').forEach(function(sw){
var wr=sw.querySelector('.swiper-wrapper,[data-pv-sw-w]');if(!wr)return;
// A row that scrolls by the browser itself (Swiper's cssMode) and was recorded as one, arrows and all, belongs to the
// row player: this one took its arrows' presses first and moved nothing, so the arrows of Primitive Skate's reviews
// row did nothing in the copy (arrows-lost, Shopify working set, 2026-12-24). window.__pvNoRowsOwn switches it off.
if(!window.__pvNoRowsOwn&&wr.hasAttribute('data-pv-scr')){var rid;try{rid=JSON.parse(wr.getAttribute('data-pv-scr')).id}catch(e){}if(rid!=null&&document.querySelector('[data-pv-scr-by^="'+rid+':"]'))return}var V=sw.classList.contains('swiper-vertical');if(V&&!/"vert":1/.test(sw.getAttribute('data-pv-swiper')||''))return;
var sl=[].filter.call(wr.children,function(e){return e.classList.contains('swiper-slide')||e.hasAttribute('data-pv-sw-s')});
var full=sl.filter(function(e){if(e.textContent.trim()||e.querySelector('img,picture,video,svg,canvas,iframe,object,embed'))return true;return[e].concat([].slice.call(e.querySelectorAll('*'))).some(function(x){return getComputedStyle(x).backgroundImage.indexOf('url(')>=0})});
if(full.length>=2&&full.length<sl.length){sl.forEach(function(e){if(full.indexOf(e)<0)e.style.setProperty('display','none','important')});sl=full}
var n=sl.length;if(n<2)return;
var cfg={};try{cfg=JSON.parse(sw.getAttribute('data-pv-swiper')||'{}')}catch(e){}
var fade=cfg.effect?cfg.effect==='fade':sw.classList.contains('swiper-fade');
// A stack of cards (Swiper's "cards" effect): the row does not move, each card carries its own place in the stack,
// its tilt and how far back it sits, by how many cards it is from the one in front. The row was moved as for a plain
// slideshow, so the stack stood shifted aside, and a swipe emptied it (The Creator Accountant's reviews on a phone,
// 2026-12-22). The look of each place in the stack is read off the saved cards and handed on as the stack turns.
// A stack whose saved cards cannot be read is left as saved.
// A fan of cards (Swiper's "creative" effect) is the same kind of thing: the row stays where the site put it, and each
// card carries its own place, depth and size by how far it is from the one in front. Moved as a plain row, the whole
// fan slid out of its box and the section stood empty, its arrows moving nothing into view (a studio's row of nine
// cards with one in front and one behind on each side, spot check 4 rerun, 2026-12-23). Unlike a stack, a fan's cards
// keep the width the site's rules give them (three to a row there, sized from the window), so each card's distance
// along the row is read off the page as it stands, and the row's own position is left alone. data-pv-nofan (the
// build's switch swiperFan) leaves such a row to the plain path.
// Which card lies over which is taken as the page shows it when saved (the site's own rules can put the cards beside
// the front one under the rest, so the card seen behind is the one two along), and set so that no rule of our
// stylesheet for a card's saved state can put a card that has moved on back in its old layer.
var fan=!sw.hasAttribute('data-pv-nofan')&&(cfg.effect==='creative'||(!cfg.effect&&sw.classList.contains('swiper-creative')));
var stack=fan||cfg.effect==='cards'||(!cfg.effect&&sw.classList.contains('swiper-cards')),SL=null;
if(stack){var a0=-1;sl.forEach(function(e,i){if(a0<0&&e.classList.contains('swiper-slide-active'))a0=i});SL={};var okS=a0>=0;
sl.forEach(function(e,i){var m=/^translate3d\\((?:calc\\((-?[\\d.]+)%\\s*[-+]\\s*[\\d.]+px\\)|(-?[\\d.]+)%|-?[\\d.]+px)(,.*)$/.exec(e.style.transform||'');if(!m){okS=false;return}
var sh=e.querySelector('.swiper-slide-shadow'),cz=fan?getComputedStyle(e).zIndex:'';SL[i-a0]={p:+(m[1]||m[2]||0),t:m[3],z:/^-?\\d+$/.test(cz)?cz:e.style.zIndex,s:sh?sh.style.opacity:''}});
if(!okS)return}
// A card further from the front than any saved one takes the look of the furthest saved on its side, and sits as many
// layers further back as it is further away, the way Swiper counts the layers down card by card: given the same layer
// as its neighbour, another card than on the live page showed behind the front one.
function look(k){if(SL[k])return SL[k];var ks=Object.keys(SL).map(Number),b=ks[0];ks.forEach(function(x){if(Math.abs(x-k)<Math.abs(b-k))b=x});var L=SL[b],z=parseInt(L.z,10);
return isNaN(z)?L:{p:L.p,t:L.t,s:L.s,z:String(z-Math.abs(k-b))}}
var seen=stack&&sl.some(function(e){return e.classList.contains('swiper-slide-visible')});
var still=fade||stack;
function cw(){var w=sw.clientWidth;if(window.__pvSwPadOut)return w;var cs=getComputedStyle(sw);return Math.max(0,w-(parseInt(cs.paddingLeft,10)||0)-(parseInt(cs.paddingRight,10)||0))}
var W0=cw(),w0=sl[0].getBoundingClientRect().width;
var gap=cfg.gap!=null?cfg.gap:(parseFloat(sl[0].style.marginRight)||0);
var spv=still?1:typeof cfg.spv==='number'?cfg.spv:Math.max(1,Math.round((W0+gap)/(w0+gap)));var spg=!still&&!window.__pvNoSwGroup&&cfg.spg>1?cfg.spg:1;
var auto=!still&&cfg.spv===null;
var speed=cfg.speed!=null&&!isNaN(+cfg.speed)?+cfg.speed:400,loop=!!cfg.loop,autoH=cfg.autoHeight||sw.classList.contains('swiper-autoheight');
var cur=0;sl.forEach(function(e,i){if(!dup(i)&&e.classList.contains('swiper-slide-active'))cur=i});
function ri(i){var v=sl[i]&&sl[i].getAttribute('data-swiper-slide-index');return v!=null&&v!==''?+v:i}
function dup(i){return sl[i]&&/swiper-slide-duplicate(\\s|$)/.test(sl[i].className)}
function home(k){for(var i=0;i<n;i++)if(!dup(i)&&ri(i)===k)return i;return k}
    // The jump from a looped row's twin card back to the card itself must not show: while it happens the cards and what
    // they hold take their new look at once (a photo that fades in on the card in front would fade in a second time;
    // bxc-security.com, 2026-12-26). window.__pvNoSnapQuiet = the jump as before.
    function quiet(){if(window.__pvNoSnapQuiet)return;if(!document.getElementById('pv-sw-snap')){var st=document.createElement('style');st.id='pv-sw-snap';st.textContent='[data-pv-sw-snap] *{transition:none!important}';(document.head||document.documentElement).appendChild(st)}
      sw.setAttribute('data-pv-sw-snap','');var f=window.requestAnimationFrame||function(c){setTimeout(c,16)};f(function(){f(function(){sw.removeAttribute('data-pv-sw-snap')})})}
if(cfg.autoplay)cur=home(0);
var root=sw.parentElement||sw;
var dots=[].slice.call(sw.querySelectorAll('.swiper-pagination-bullet'));if(!dots.length&&cfg.id!=null)dots=[].slice.call(document.querySelectorAll('[data-pv-swiper-dot="'+cfg.id+'"]'));
// Dots of the site's own making beside the row (swiper-count.mjs, data-pv-swd): their own marks, not Swiper's.
var od=null;if(!dots.length){dots=beside('[data-pv-swd]');if(dots.length>1)try{od=JSON.parse(dots[0].getAttribute('data-pv-swd'))}catch(x){}if(!od)dots=[]}
function odOn(b){for(var a in od)if(a!=='c')return b.getAttribute(a)===od[a][0];return od.c[0].length?od.c[0].every(function(c){return b.classList.contains(c)}):!od.c[1].some(function(c){return b.classList.contains(c)})}
function odSet(b,on){for(var a in od){if(a==='c')continue;var v=od[a][on?0:1];if(v===null)b.removeAttribute(a);else b.setAttribute(a,v)}
od.c[0].concat(tD.on).forEach(function(c){b.classList.toggle(c,on)});od.c[1].concat(tD.off).forEach(function(c){b.classList.toggle(c,!on)})}
// A counter ("3 / 7") beside or inside the row follows the slide on show.
var frac=sw.querySelector('.swiper-pagination-current')||(root.querySelectorAll('[data-pv-swiper]').length<2?root.querySelector('.swiper-pagination-current'):null);
// So does a number the site's own code kept in step, and a line that fills while a slide stands (swiper-count.mjs).
function beside(q){return [].slice.call((root.querySelectorAll('[data-pv-swiper]').length<2?root:sw).querySelectorAll(q))}
var nums=beside('[data-pv-swn]'),lines=beside('[data-pv-swf]').map(function(e){try{return[e,JSON.parse(e.getAttribute('data-pv-swf')),null]}catch(x){return null}}).filter(Boolean),lt=0;
// (A dot saved part way through filling carries the site's own animation in its style, which would leave it full for
// good once it had run: Sharge's first dot under "Top Picks", 2026-12-29. window.__pvNoSwgClear)
function fill(){if(reduce||window.__pvStill||!cfg.autoplay||gone())return;lines.forEach(function(l){if(l[2])l[2].cancel();try{l[2]=l[0].animate(l[1].k,{duration:l[1].d,fill:'forwards'})}catch(x){}});
if(od)dots.forEach(function(b,i){var e=b.querySelector('[data-pv-swg]');if(!e)return;if(!window.__pvNoSwgClear&&e.style.animationName&&e.style.animationName!=='none')e.style.animation='none';if(e.__pvF)e.__pvF.cancel();e.__pvF=null;if(i===ri(Math.min(n-1,Math.ceil(cur-1e-6))))try{var g=JSON.parse(e.getAttribute('data-pv-swg'));e.__pvF=e.animate(g.k,{duration:g.d,fill:'forwards'})}catch(x){}})}
var tS=tpl(sl,function(e){return e.classList.contains('swiper-slide-active')}),tD=tpl(dots,function(e){return e.classList.contains('swiper-pagination-bullet-active')});
if(od){var z=function(e){return e?[].filter.call(e.classList,own):[]},lit=dots.filter(odOn)[0],dim=dots.filter(function(b){return b!==lit})[0],zl=z(lit),zd=z(dim);tD={on:zl.filter(function(c){return zd.indexOf(c)<0}),off:zd.filter(function(c){return zl.indexOf(c)<0})};tD=dotWay(dots,lit,dim,tD,function(e,y,w){var k=tD;tD=w;odSet(e,y);tD=k})}
if(sw.hasAttribute('data-pv-states'))tS=tD={on:[],off:[]};
var orig=sl.concat(dots).map(function(e){return[e,[].filter.call(e.classList,own)]}),left=false,FA=[];
function gone(){if(!sw.swiper)return false;if(!left){left=true;clearInterval(timer);clearTimeout(snap);FA.forEach(function(a){a.cancel()});FA=[];orig.forEach(function(p){[].filter.call(p[0].classList,own).forEach(function(c){p[0].classList.remove(c)});p[1].forEach(function(c){p[0].classList.add(c)})})}return true}
// While our own tools read the copy (__pvStill) the site's own carousel, where it has taken over, is held too: its
// self-play stopped and the row back on its first card. Our players stay at rest then and the site's did not, so a
// row that glides on by itself stood somewhere else at each look, and a copy opened wide never matched the same copy
// resized wide (Linker, Webflow: breaks-on-resize 2.6% and 3.5% from one Swiper row; redo round, 2026-12-25).
// (Held three times, a quarter second apart, then left alone: a press by a tool is not undone.)
// window.__pvNoOwnHold leaves it running.
if(window.__pvStill&&!window.__pvNoOwnHold){var hn=0,hk=0,hv=setInterval(function(){if(++hn>48||hk>2)clearInterval(hv);var s=sw.swiper;if(!s)return;hk++;try{if(s.autoplay&&s.autoplay.stop)s.autoplay.stop();if(s.slideToLoop)s.slideToLoop(0,0,false);else if(s.slideTo)s.slideTo(0,0,false)}catch(x){}},250)}
function capA(){var l=sl[n-1];return Math.max(0,l.offsetLeft+l.offsetWidth-sl[0].offsetLeft-cw())}
function lastA(){var c=capA();for(var i=0;i<n;i++)if(sl[i].offsetLeft-sl[0].offsetLeft>=c-0.5)return i;return n-1}
// A row whose card on show stands in the middle of its box (Swiper's centeredSlides, cfg.cen), and which goes on until
// the last card stands there: drawn from the box's left edge, Rosie Ray's four cards sat 48 px to the left on a phone
// (Shopify held-back stores, 2026-12-30). window.__pvNoSwCen: from the left edge, as before.
var cen=!!cfg.cen&&!still&&!V&&!window.__pvNoSwCen;
function lastI(){return cen?n-1:auto?lastA():Math.max(0,n-spv)}
// (A row with fewer cards than fit stays at its start: Little Amps' two products, in a row for four, stood against its
// right end; Shopify held-back stores, 2026-12-30. window.__pvNoSwFew: as before.)
function off(sw1){if(cen){var c0=sl[Math.max(0,Math.min(Math.round(cur),n-1))];return auto?c0.offsetLeft-sl[0].offsetLeft-(cw()-c0.offsetWidth)/2:Math.min(cur,n-1)*(sw1+gap)-(cw()-sw1)/2}return auto?Math.min(sl[Math.max(0,Math.min(cur,n-1))].offsetLeft-sl[0].offsetLeft,capA()):Math.min(cur,window.__pvNoSwFew?n-spv:Math.max(0,n-spv))*(sw1+gap)}
function bpNow(){var b=cfg.bp;if(!b||still)return;var w=b.box?sw.clientWidth:window.innerWidth,v=b.base[0],g=b.base[1];
var gr=b.base[2];b.at.forEach(function(x){if(w>=x[0]){if(x[1]!=='-')v=x[1];if(x[2]!=='-')g=x[2];if(x[3]!=null&&x[3]!=='-')gr=x[3]}});if(gr!=null&&!window.__pvNoSwGroup)spg=Math.max(1,+gr||1);
if(typeof v==='number'){spv=v;auto=false}else auto=true;
if(typeof g==='number'&&g!==gap){gap=g;sl.forEach(function(e){if(e.style.marginRight)e.style.marginRight=g+'px'})}}
// A row whose height follows its slides takes the tallest of the slides it shows (several at once in a row of
// columns), and takes it again when one of them changes size: a picture that had not loaded when the row was first
// laid out left the whole row as short as its text (Mini Mad Things' four columns, 89 px for 404, 2026-12-23).
function fitH(){if(!autoH||gone())return;var h=0,k=fade||stack||V?1:Math.max(1,Math.round(spv)||1);
for(var i=0;i<k;i++){var c0=Math.floor(cur),e=sl[loop?(c0+i)%n:c0+i];if(!e)break;if(!V)e.style.height='';h=Math.max(h,e.offsetHeight)}
if(h&&wr.style.height!==h+'px')wr.style.height=h+'px'}
if(autoH){sw.addEventListener('load',function(){fitH()},true);if(window.ResizeObserver){var hro=new ResizeObserver(function(){fitH()});sl.forEach(function(e){hro.observe(e)})}}
// What stands inside a slide and comes in as the slide comes up (capture.mjs, data-pv-swin): held out while another slide
// is up, let in at the turn in the site's own time. A slide and its doubles go together. window.__pvNoSwIn: as saved.
var IN=[];if(!window.__pvNoSwIn)sl.forEach(function(x,i){[].forEach.call(x.querySelectorAll('[data-pv-swin]'),function(e){if(e.closest('[data-pv-swiper]')!==sw)return;try{var c=JSON.parse(e.getAttribute('data-pv-swin'));IN.push({e:e,i:i,c:c,on:null,t:0})}catch(x){}})});
function insides(ac,anim){var up=ri(ac),mv=anim&&!reduce&&!window.__pvStill;IN.forEach(function(p){var on=ri(p.i)===up,s=p.e.style,c=p.c;if(on===p.on)return;var first=p.on===null;p.on=on;clearTimeout(p.t);
var put=function(v){s.opacity=v[0];s.transform=v[1]};if(!on){if(!mv||first){s.transition='none';put(c[3])}else p.t=setTimeout(function(){s.transition='none';put(c[3])},speed);return}
if(!mv||first){s.transition='none';put(c[4]);return}
s.transition='none';put(c[3]);p.e.getBoundingClientRect();var T=' '+c[1]+'ms '+c[2]+' '+c[0]+'ms';s.transition='opacity'+T+',transform'+T;put([c[4][0]===''?'1':c[4][0],c[4][1]||'none'])})}
function draw(anim){if(gone())return;bpNow();var ac=Math.min(n-1,Math.ceil(cur-1e-6));var W=V?sw.clientHeight:cw();if(auto){var w1=sl[0].getBoundingClientRect().width;if(w1)spv=Math.max(1,Math.min(n,Math.round((W+gap)/(w1+gap))))}
var sw1=(W-gap*(spv-1))/spv,d=anim&&!reduce?speed:0;
sl.forEach(function(e,i){if(!auto&&!fan)e.style[V?'height':'width']=sw1+'px';e.classList.remove('swiper-slide-next','swiper-slide-prev');
if(fade){e.style.transform='translate3d('+(-i*sw1)+'px,0px,0px)';e.style.opacity=i===cur?'1':'0';e.style.transitionDuration=d+'ms';e.style.pointerEvents=i===cur?'auto':'none'}
if(stack){var L=look(i-cur),sh=e.querySelector('.swiper-slide-shadow');e.style.transitionDuration=d+'ms';e.style.transform='translate3d(calc('+L.p+'% + '+(fan?sl[0].offsetLeft-e.offsetLeft:-i*sw1)+'px)'+L.t;if(fan)e.style.setProperty('z-index',L.z,'important');else e.style.zIndex=L.z;if(seen&&fan)e.classList.toggle('swiper-slide-visible',Math.abs(i-cur)<=1);if(sh){sh.style.transitionDuration=d+'ms';sh.style.opacity=L.s}}
setOn(e,i===ac,tS,'swiper-slide-active')});if(IN.length)insides(ac,anim);
var nx=sl[(ac+1)%n],pv=sl[(ac+n-1)%n];if(nx)nx.classList.add('swiper-slide-next');if(pv)pv.classList.add('swiper-slide-prev');
if(!still){wr.style.transitionDuration=d+'ms';wr.style.transform=V?'translate3d(0px,'+(-off(sw1))+'px,0px)':'translate3d('+(-off(sw1))+'px,0px,0px)'}
else if(!fan){wr.style.transform='translate3d(0px,0px,0px)'}
if(autoH){fitH();wr.style.transitionDuration=d+'ms'}
if(frac){var fn=String(ri(ac)+1);if(frac.textContent.trim()!==fn)frac.textContent=fn}
nums.forEach(function(e){var v=String(ri(ac)+1);while(v.length<+e.getAttribute('data-pv-swn'))v='0'+v;if(e.textContent.trim()!==v)e.textContent=v});
var on=ri(ac)%Math.max(1,dots.length);if(od)dots.forEach(function(b,i){odSet(b,i===on)});else dots.forEach(function(b,i){setOn(b,i===on,tD,'swiper-pagination-bullet-active');if(i===on)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});flowLay()}
// A carousel the site set to glide without pause (data-pv-swiper "flow"): the row moves at an even pace, one slide's
// width in the time the site gave a slide, and each slide that has left on one side comes round again on the other,
// so the row never ends. Laid out afresh with the row (a new window width keeps the place it had reached). Left as
// a still row where the slides cannot fill the row while one of them comes round.
function flowLay(){var k=FA[0]&&FA[0].effect?FA[0].effect.getComputedTiming().progress||0:0;FA.forEach(function(a){a.cancel()});FA=[];
if(!cfg.flow||still||V||reduce||window.__pvStill||!wr.animate)return;
var x0=sl[0].offsetLeft,l=sl[n-1],P=l.offsetLeft+l.offsetWidth-x0+gap,W=cw(),ok=P>0;
sl.forEach(function(e){if(P-e.offsetWidth-gap<W-1)ok=false});if(!ok)return;
var T={duration:Math.max(1,speed)*n,iterations:Infinity,easing:'linear',direction:cfg.flow.rev?'reverse':'normal'};
FA.push(wr.animate([{transform:'translate3d(0px,0px,0px)'},{transform:'translate3d('+(-P)+'px,0px,0px)'}],T));
sl.forEach(function(e){var f=(e.offsetLeft+e.offsetWidth-x0)/P;if(f>=1)return;var to='translate3d('+P+'px,0px,0px)';
FA.push(e.animate([{transform:'translate3d(0px,0px,0px)',easing:'step-end',offset:0},{transform:to,offset:f},{transform:to,offset:1}],T))});
FA.forEach(function(a){a.currentTime=k*T.duration})}
// Slideshows the site tied together (capture.mjs, cfg.ctl) go along with this one, at its pace: at a press, a drag, its
// timer, and as a drag goes on. window.__pvNoSwPairs leaves them be.
var PR=window.__pvSwPr||(window.__pvSwPr={});
function pairs(how,at){if(!cfg.ctl||window.__pvNoSwPairs)return;var l=lastI(),f=l?(at==null?cur:at)/l:0;f=Math.max(0,Math.min(1,cfg.inv?1-f:f));cfg.ctl.forEach(function(id){if(PR[id])PR[id](f,how,speed)})}
if(cfg.id!=null)PR[cfg.id]=function(f,how,ms){if(gone())return;var c=f*lastI();if(how==='drag'){if(still||V||auto)return;var k=cur,W=cw();cur=c;wr.style.transitionDuration='0ms';wr.style.transform='translate3d('+(-off((W-gap*(spv-1))/spv))+'px,0px,0px)';cur=k;return}
var s=speed;speed=ms;cur=Math.round(c);draw(how==='go');speed=s;ends();if(how==='go')restart()};
var snap=0;function go(i){if(gone())return;var last=lastI();cur=loop||cfg.autoplay?((i%(last+1))+(last+1))%(last+1):Math.max(0,Math.min(last,i));draw(true);pairs('go');ends();
if(lines.length||od){clearTimeout(lt);lt=setTimeout(fill,reduce?0:speed)}
clearTimeout(snap);if(dup(cur))snap=setTimeout(function(){cur=home(ri(cur));quiet();draw(false);pairs('snap')},(reduce?0:speed)+30)}
function find(sel){var e=sw.querySelector(sel);if(e)return e;return root.querySelector(sel)}
function mine(a){return cfg.id!=null?document.querySelector('['+a+'="'+cfg.id+'"]'):null}
function mineToo(e){var c=e.getAttribute('aria-controls'),t=c&&document.getElementById(c);if(t&&!t.contains(sw)&&!sw.contains(t))return false;var r=e.getBoundingClientRect(),s=sw.getBoundingClientRect();if(!(r.width*r.height)||!(s.width*s.height))return true;return Math.max(0,r.top-s.bottom,s.top-r.bottom)<=Math.max(300,s.height)}
function near(sel){for(var a=sw.parentElement,k=0;a&&k<4&&a!==document.body;a=a.parentElement,k++){if(a.querySelectorAll('.swiper-initialized,.swiper-container-initialized').length>1)return null;var e=[].filter.call(a.querySelectorAll(sel),mineToo)[0];if(e)return e}return null}
var nb=mine('data-pv-swiper-next')||find('.swiper-button-next')||near('[role="button"][aria-label*="next" i],button[aria-label*="next" i]'),pb=mine('data-pv-swiper-prev')||find('.swiper-button-prev')||near('[role="button"][aria-label*="prev" i],button[aria-label*="prev" i]');
// (A row that plays by itself and stops at its ends greys its arrows there as well: known by an arrow saved greyed.
// Robags' hero kept a dead, faint "back" arrow on every slide; held-back stores, 2026-12-30.)
var endsToo=!!cfg.off||[pb,nb].some(function(b){return b&&b.classList.contains('swiper-button-disabled')});
function ends(){if(loop||(cfg.autoplay&&!endsToo))return;[[pb,cur<=0],[nb,cur>=(cen||auto?lastI():n-spv)]].forEach(function(x){var b=x[0];if(!b)return;b.classList.toggle('swiper-button-disabled',x[1]);if(b.tagName==='BUTTON')b.disabled=x[1];if(b.hasAttribute('aria-disabled'))b.setAttribute('aria-disabled',String(x[1]));if(cfg.off)for(var k in cfg.off)b.style.setProperty(k,cfg.off[k][x[1]?0:1])})}
// Every arrow the site handed this row moves it, and an arrow shared with another row (data-pv-swiper-next-too, see
// capture.mjs snapshotDom) moves each of them: such an arrow's press goes on to whatever else listens on it. (It was
// kept from the page beyond the arrow at first, and with it from the site's own Swiper where the copy keeps the
// site's code running one of the rows: a press on the picture inside the arrow never reached that row, and Uptut's
// first carousel stood still, 2026-12-25. window.__pvSharedStop puts that back.)
// One press moves a row once, however many of its arrows it passes through (an arrow and the picture inside it,
// both named).
// So does one on an arrow of two rows tied together (cfg.ctl): the first takes the second along, which then does not
// step again by itself. Koiyu's hero, photos and words, went two on at each press and in its round of three stuck on
// one slide (Shopify held-back stores, 2027-01-02). window.__pvNoPairOnce switches it off.
// A row the site moves several slides at a press (Swiper's slidesPerGroup, per window width: cfg.spg and a third or
// fourth number in cfg.bp) moves by that many at an arrow, a swipe and its own timer; window.__pvNoSwGroup: one. window.__pvNoSharedArrows: the first arrow named for the row alone, as before.
function arrows(a,first){var l=first?[first]:[];if(window.__pvNoSharedArrows||cfg.id==null)return l;[].forEach.call(document.querySelectorAll('['+a+'="'+cfg.id+'"],['+a+'-too~="'+cfg.id+'"]'),function(b){if(l.indexOf(b)<0)l.push(b)});return l}
function bind(a,first,d){arrows(a,first).forEach(function(b){b.addEventListener('click',function(e){if(gone())return;e.preventDefault();var k='__pvSw'+cfg.id;if(e[k])return;e[k]=1;if(!window.__pvNoSwPairs&&!window.__pvNoPairOnce)(cfg.ctl||[]).forEach(function(x){e['__pvSw'+x]=1});if(b.hasAttribute(a+'-too')&&!window.__pvNoSharedArrows){if(window.__pvSharedStop)e.stopPropagation()}else e.stopImmediatePropagation();go(cur+d*spg);restart()},true)})}
bind('data-pv-swiper-next',nb,1);bind('data-pv-swiper-prev',pb,-1);
dots.forEach(function(b,i){b.addEventListener('click',function(e){if(gone())return;e.preventDefault();e.stopImmediatePropagation();go(home(i));restart()},true)});
// A row whose slides all fit its box, on a site that has Swiper hold such a row still (watchOverflow, cfg.wo), takes no
// drag at this width: LeTAO's row of two followed the mouse and sprang back (Shopify working set, 2026-12-28).
function fits(){return !!cfg.wo&&!loop&&!cen&&!window.__pvNoSwFits&&(auto?capA()<=1:n<=spv)}
var dn=null,moved=false;if(!cfg.noTouch&&!V)sw.style.touchAction='pan-y';
sw.addEventListener('pointerdown',function(e){if(cfg.noTouch||V||gone()||fits()||e.button!==0||e.target.closest('.swiper-pagination,.swiper-button-next,.swiper-button-prev'))return;var bt=e.target.closest('button');if(bt&&(window.__pvNoButtonDrag||bt===wr||!wr.contains(bt)||bt.closest('[data-pv-swiper-next],[data-pv-swiper-prev]')))return;dn={x:e.clientX,y:e.clientY,id:e.pointerId,t:Date.now()};moved=false},true);
addEventListener('pointermove',function(e){if(!dn||e.pointerId!==dn.id)return;var dx=e.clientX-dn.x;if(!moved&&Math.abs(dx)<6)return;if(!moved&&Math.abs(e.clientY-dn.y)>Math.abs(dx)){dn=null;return}moved=true;e.preventDefault();
if(!still){var W=cw(),sw1=(W-gap*(spv-1))/spv;wr.style.transitionDuration='0ms';wr.style.transform='translate3d('+(-off(sw1)+dx)+'px,0px,0px)';pairs('drag',cur-dx/(sw1+gap))}},{passive:false});
// A drag may begin on a button inside a slide (Koiyu's "Add to cart": live the row goes along from there too), and one
// longer than a slide passes as many as it was long, as Swiper counts them: past the middle of a slide it goes on to the
// next, and a flick of under 300 ms always does. Rows of several slides stopped one along (Koiyu, Shopify held-back
// stores, 2026-12-30). window.__pvNoButtonDrag and window.__pvNoFarDrag switch them off.
function far(d,ms,neg){if(window.__pvNoFarDrag||auto||!(spv>1))return 1;var st=(cw()-gap*(spv-1))/spv+gap;if(!(st>0))return 1;d/=st*spg;var k=Math.floor(d);k=Math.max(1,k+(ms<300||d-k>=0.5?1:0));return loop?k:Math.max(1,Math.min(k,Math.ceil((neg?cur:(cen?n-1:n-spv)-cur)/spg)))}
function up(e){if(!dn||e.pointerId!==dn.id)return;var dx=e.clientX-dn.x,dn0=dn.t;dn=null;if(!moved)return;setTimeout(function(){moved=false},80);if(Math.abs(dx)>40){go(cur+(dx<0?1:-1)*spg*far(Math.abs(dx),Date.now()-dn0,dx>0));restart()}else{draw(true);pairs('go')}}
addEventListener('pointerup',up);addEventListener('pointercancel',up);
sw.addEventListener('click',function(e){if(moved&&!e.target.closest('.swiper-button-next,.swiper-button-prev,.swiper-pagination,[data-pv-swiper-next],[data-pv-swiper-prev]')){e.preventDefault();e.stopImmediatePropagation();moved=false}},true);
sw.addEventListener('dragstart',function(e){e.preventDefault()});
var timer=null;function restart(){if(!cfg.autoplay||reduce||window.__pvStill)return;clearInterval(timer);timer=setInterval(function(){if(!document.hidden)go(cur+spg)},+cfg.autoplay+(reduce?0:speed))}
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){draw(false)},60)});
if(window.ResizeObserver){var lw=sw.clientWidth;new ResizeObserver(function(){var w=sw.clientWidth;if(w!==lw){lw=w;clearTimeout(rt);rt=setTimeout(function(){draw(false)},60)}}).observe(sw)}
draw(false);restart();fill();
// Tied slideshows are saved each on the slide it had at that moment: they start on one, that of the one with a timer, or
// of the first. Koiyu's photos of one offer stood beside the words of another until the first turn (2027-01-02).
// window.__pvNoPairStart switches it off.
if(cfg.id!=null&&!window.__pvNoSwPairs&&!window.__pvNoPairStart){var PA=window.__pvSwAl||(window.__pvSwAl={});PA[cfg.id]={a:!!cfg.autoplay,c:!!cfg.ctl};
if(cfg.ctl)Promise.resolve().then(function(){if(cfg.autoplay||!cfg.ctl.some(function(x){var o=PA[x];return o&&(o.a||(o.c&&x<cfg.id))}))pairs('snap')})}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){draw(false)});
addEventListener('load',function(){draw(false)});document.addEventListener('DOMContentLoaded',gone);
});
})();</script>`;

// Galleries, carousels and slideshows (Squarespace gallery and summary blocks, gallery and list sections): the capture
// stepped each one through its slides and wrote down what every step changes (capture.mjs recordGalleries, in
// data-pv-gal). This plays those steps back: on its "next" / "previous" arrows, and on the site's own timer when the
// site played it by itself (paused while our checks compare pictures, and for visitors who ask for less motion).
// Each step adds and removes the classes the capture saw change (under the names our stylesheet gives them); how a
// slide and what is inside it look in each step is written into our stylesheet (own-css.mjs, gallery states), which
// plays every step once through g.__pvShow while it records.
// The page as saved is not always the first recorded step (a slideshow that plays by itself moved on in between): the
// player starts from the step whose marks match the page, so the first press of an arrow always changes the picture. Positions were measured at the
// capture width; at any other width they are scaled by how much wider or narrower the gallery is. Squarespace moved
// some galleries with its own animation code rather than CSS, so moving parts get a short slide of their own, played
// as the visitor sees it (2026-11-11, backbipoc and sunnie): a slide waiting far off to the side comes in from the edge
// the others move away from, one leaving goes the same way before it is parked, and one that wraps round from the
// front of the line to the back comes in from the edge too, never sweeping back across the gallery.
// A box the carousel code sized in pixels to its tallest slide (data-pv-fith, with the slides' parent data-pv-fitp; Ela
// House's quotes, 2026-11-30) is sized to its tallest slide again at this width, after each step and on resize. Slides
// that take their height from the box (Shop Memor's phone pictures, 2026-12-04) measure nothing once it is squeezed to
// measure them, so then the box keeps the height it had instead of staying squeezed shut.
// A box the carousel code had sized in pixels to its slides' height at the capture width (cfg.strip.vh, Flickity's
// viewport) is sized again to the slides' height at this width, so what follows sits where it does live.
// A ticker (cfg.strip.drift, pixels a second: a strip the live page kept drifting sideways without rest) drifts the same
// way, while it is on screen, and holds still for visitors who ask for less motion.
// A strip that held each picture twice and started over from the first copy (cfg.strip.loop, in slides) does so here too,
// once it has come to rest: the second copies were never shown during the capture, so their pictures were never loaded.
// A row that had an end on the live page (cfg.fin: the last press of its arrow changed nothing) stops at its ends.
// A moving part whose own styles already slide it (a summary carousel's row: transition: transform 0.4s) is left to them.
// A strip of slides (cfg.strip from the capture: list carousels, banner slideshows, reels; 2026-11-13, sunnie, not crispy
// enough, borrachito) is not replayed from the capture's pixel offsets, which overlapped the slides or opened gaps at
// any width but the capture's. strip() lays it out from each slide's own size at this width: slide after slide with the
// recorded gap, the current one resting at the strip's start or middle as it did live, going round for ever if it did
// live. Arrows move it along the path the live one took over time; where the live one could be dragged, a drag moves it
// with the pointer (by a slide and its gap for each slide's width, as Squarespace's does) and lets go to the next slide
// in the drag's direction once past 20 pixels. Slides out of view are parked, and what marks a slide as current, in view or out of view (aria-hidden, data-active) follows.
// A slideshow saved resting on a later step than its first, opened in a window of another width than the one it was
// saved in, is drawn for that width at once, not only at its first move or the first resize (which already redraws
// such a one): the saved place of its row is in px of the saved width, and Hubcycle's
// three self-playing phone carousels stood 120 px to the left on a 360 px phone until they first moved, cards cut off
// (and the copy opened at 360 differed from the copy resized to 360; Webflow, 2026-12-25). window.__pvNoFitOpen
// switches it off.
// The player bar a film gets once the visitor's pointer reaches it (capture.mjs filmBarsRest; only marked elsewhere than on Squarespace).
export const FILM_BAR_SCRIPT = `<script id="preserve-film-bar">[].forEach.call(document.querySelectorAll('video[data-pv-bar]'),function(v){['mouseenter','click'].forEach(function(t){v.addEventListener(t,function(){v.setAttribute('controls','')})})})</script>`;
export const galleryScript = () => (otherPlatform() && !ruleOff('sharedNamesStay') ? GALLERY_SCRIPT.replace('var zs=0;', 'var zs=1;') : GALLERY_SCRIPT);
const GALLERY_SCRIPT = `<script id="preserve-gallery">(function(){
${DOT_WAY}
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
[].forEach.call(document.querySelectorAll('[data-pv-gal]'),function(g){
var cfg;try{cfg=JSON.parse(g.getAttribute('data-pv-gal'))}catch(e){return}
[].forEach.call(g.querySelectorAll('[data-pv-cur-x]'),function(e){e.remove()});
// A part the site draws differently at another window width is saved once per width (capture.mjs "data-pv-wband"),
// and each of the twins is this gallery, with its number and its own arrows. Every twin bound every arrow, the first
// one, hidden at this width, took the press and stopped it, and the arrows of the one that shows did nothing (an
// Instagram feed add-on's row, Webflow working set, 2026-12-23). Each twin takes the controls inside its own twin
// only, and a press on a shared control is left to the twin that shows. Off: window.__pvNoBandCtl
var wb=!window.__pvNoBandCtl&&g.closest?g.closest('[data-pv-wband]'):null;
function ctl(q){var l=[].slice.call(document.querySelectorAll(q));return wb?l.filter(function(b){var v=b.closest('[data-pv-wband]');return !v||v===wb}):l}
function away(){return !!wb&&!g.getClientRects().length}
var steps=cfg.steps||[],n=steps.length;if(n<2&&!(n&&cfg.strip&&cfg.strip.drift))return;
// (Not a copy of a part that the site made at another window width and that is saved hidden, capture.mjs "born":
// it carries its original's number, took its place here, and the carousel moved the hidden copies while the
// real cards stood still; shown again by the first step, they lay over them. Spot check 4, 2026-12-19.)
// (Nor a part of another gallery saved inside one of this one's slides: its numbers start at 0 too and took the places
    // of this gallery's first parts, so the strip stood still with its cards out of sight. homeup.nl's row of house
    // cards, each card saved as a small gallery of its own; second Webflow clean test, 2026-12-26. window.__pvNoOwnGi = as before.)
    var els=[];[].forEach.call(g.querySelectorAll('[data-pv-gi]:not([data-pv-ws-born])'),function(e){if(!window.__pvNoOwnGi&&e.parentElement&&e.parentElement.closest('[data-pv-gal]')!==g)return;els[+e.getAttribute('data-pv-gi')]=e});
if(g.hasAttribute('data-pv-gi'))els[+g.getAttribute('data-pv-gi')]=g;
var base=[];els.forEach(function(e,j){if(e)base[j]=e.getAttribute('style')||''});
// What a part passes through between two steps (cfg.tr, capture.mjs: by the pair of states it leads from and to).
var T=cfg.tr&&cfg.tr.f&&cfg.tr.f.length?cfg.tr:null,TP=[],TS=[];if(T)['f','b'].forEach(function(d){(T[d]||[]).forEach(function(en){TP.push(en.f,en.t);var tk=JSON.stringify(en.t);en.s.forEach(function(x){TP.push(x[1]);var k=JSON.stringify(x[1]),k2=JSON.stringify(en.f)+k;if(k!==tk&&!TS.some(function(y){return y[2]===k2}))TS.push([en,x[1],k2])})})});
function stk(s){return s[0]+'|'+s[2]}
function fits(p,s){var c=(s[0]||'').split(/\\s+/),a=kv(s[2]),k;for(k=0;k<p.c.length;k++)if(c.indexOf(p.c[k])<0)return false;for(k=0;k<p.x.length;k++)if(c.indexOf(p.x[k])>=0)return false;for(k in p.a)if((k in a?a[k]:null)!==p.a[k])return false;return true}
var home=els.map(function(e,j){if(!e)return null;var a={};steps.forEach(function(st){var o=kv(st[j][2]);for(var k in o)a[k]=e.getAttribute(k)});TP.forEach(function(p){for(var k in p.a)a[k]=e.getAttribute(k)});return{c:e.getAttribute('class'),a:a}});
var kids=[];els.forEach(function(e){var p=e&&e.parentElement;if(p&&!kids.some(function(x){return x[0]===p}))kids.push([p,[].slice.call(p.childNodes)])});
function back(skip){els.forEach(function(e,j){if(!e||(skip&&skip[j]))return;var h=home[j];if(h.c==null)e.removeAttribute('class');else e.setAttribute('class',h.c);
if(base[j])e.setAttribute('style',base[j]);else e.removeAttribute('style');for(var k in h.a){if(h.a[k]==null)e.removeAttribute(k);else e.setAttribute(k,h.a[k])}});
kids.forEach(function(x){x[1].forEach(function(n){x[0].appendChild(n)})})}
var tm={},raw=!document.getElementById('pv-css');function rn(x){return x.replace(/^sqsrte-/,'rte-').replace(/^sqsp-/,'ps-').replace(/^sqs-/,'ps-').replace(/^tweak-/,'tw-')}
els.forEach(function(e){if(e)(e.getAttribute('class')||'').split(/\\s+/).forEach(function(y){var r=rn(y);if(r!==y)tm[r]=y})});
function ren(x){return tm[x]||(raw&&/^ps-/.test(x)?'sqs-'+x.slice(3):raw&&/^tw-/.test(x)?'tweak-'+x.slice(3):x)}
var allC=els.map(function(e,j){var o={};steps.forEach(function(st){(st[j][0]||'').split(/\\s+/).forEach(function(x){if(x)o[x]=1})});TP.forEach(function(p){p.c.concat(p.x).forEach(function(y){o[y]=1})});return Object.keys(o)}),
allA=els.map(function(e,j){var o={};steps.forEach(function(st){for(var k in kv(st[j][2]))o[k]=1});TP.forEach(function(p){for(var k in p.a)o[k]=1});return o});
function cls(e,j,c){var now=c.split(/\\s+/);
allC[j].forEach(function(x){if(now.indexOf(x)<0)e.classList.remove(ren(x))});now.forEach(function(x){if(x)e.classList.add(ren(x))})}
// A track of slides the slider's own code laid out in pixels (Slick: each slide's width and the track's shift written
// for the window of the capture; cfg.sw is the width of the box the track slides in, noted by the capture on its
// parent): widths and shifts follow that box, the slider's own copies of the end slides included. Detour Coffee's
// hero kept 1,400 px slides in a 1,024 px window (Shopify round 3).
var trk=cfg.sw?g.querySelector('[data-pv-gal-track="'+cfg.id+'"]'):null,clone=[];if(trk&&!trk.parentElement)trk=null;
if(trk)[].forEach.call(trk.children,function(c){var s=c.getAttribute('style')||'';if(els.indexOf(c)<0&&/width\\s*:\\s*[\\d.]+px/.test(s))clone.push([c,s])});
// The size is measured once for a whole change (sk) and each part gets its fade as its new look is written (tr):
// measuring between parts made the browser settle the look half way, so the photo coming in showed at once with no
// fade and one from earlier flashed back before fading again (four sites in spot check 3, 2026-12-17).
var sk=null,tr=null,WS=window.__pvWs;function wfit(e){if(WS&&e.hasAttribute('data-pv-ws'))WS.fit(e)}function scale(css,e){var k=sk!==null?sk:trk?trk.parentElement.getBoundingClientRect().width/cfg.sw:g.getBoundingClientRect().width/(cfg.w||1);if(!k||Math.abs(k-1)<0.01)return css;
return css.replace(trk?/(^|;)\\s*(left|right|transform|translate|margin-left|margin-right|width)\\s*:[^;]*/g:/(^|;)\\s*(left|right|transform|translate|margin-left|margin-right)\\s*:[^;]*/g,function(d){if(e&&WS){var m=/^;?\\s*([\\w-]+)\\s*:\\s*([^;]*?)(\\s*!important)?\\s*$/.exec(d);if(m&&WS.has(e,m[1],m[2]))return d}return d.replace(/(-?\\d*\\.?\\d+)px/g,function(_,v){return(+v*k).toFixed(2)+'px'})})}
var cur=0;(function(){for(var i=0;i<n;i++){var ok=true,any=false;for(var j=0;j<els.length&&ok;j++){if(!els[j])continue;var o=kv(steps[i][j][2]);for(var k in o){any=true;if(els[j].getAttribute(k)!==o[k]){ok=false;break}}}if(ok&&any){cur=i;return}}})();var cur0=cur;
function decl(css){var o={};(css||'').split(';').forEach(function(d){var k=d.indexOf(':');if(k>0)o[d.slice(0,k).trim().toLowerCase()]=d.slice(k+1).trim()});return o}
var first=steps[0].map(function(s){return decl(s[1])});
function put(i,skip){sk=null;sk=trk?trk.parentElement.getBoundingClientRect().width/cfg.sw:g.getBoundingClientRect().width/(cfg.w||1);steps[i].forEach(function(s,j){var e=els[j];if(!e||(skip&&skip[j]))return;cls(e,j,s[0]);
e.setAttribute('style',trk?scale(base[j],e):base[j]);if(!base[j])e.removeAttribute('style');
if(i){var to=decl(scale(s[1]||'',e));for(var k in first[j])if(!(k in to))e.style.removeProperty(k);
for(k in to){var v=to[k],imp=/!important$/.test(v);e.style.setProperty(k,v.replace(/\\s*!important$/,''),imp?'important':'')}}
var a1=kv(s[2]);for(var a in allA[j])if(!(a in a1))e.removeAttribute(a);for(a in a1)e.setAttribute(a,a1[a]);wfit(e);if(tr)tr(e,j);
});clone.forEach(function(x){x[0].setAttribute('style',scale(x[1],x[0]));wfit(x[0])});sk=null;order(i);fitH();lab(i)}
var labEl=[];[].forEach.call(ctl('[data-pv-gal-lab^="'+cfg.id+':"]'),function(e){labEl[+e.getAttribute('data-pv-gal-lab').split(':')[1]]=e});
var markEl=[];[].forEach.call(ctl('[data-pv-gal-mark^="'+cfg.id+':"]'),function(e){markEl[+e.getAttribute('data-pv-gal-mark').split(':')[1]]=e});
var turnEl=[];if(cfg.turn)[].forEach.call(ctl('[data-pv-gal-turn^="'+cfg.id+':"]'),function(e){turnEl[+e.getAttribute('data-pv-gal-turn').split(':')[1]]=e});
function lab(i){(cfg.turn||[]).forEach(function(t,k){var e=turnEl[k],on=t[1][i];if(e&&on)t[0].forEach(function(x){var w=on.indexOf(x)>=0,c=ren(x);if(e.classList.contains(c)!==w)e.classList.toggle(c,w)})});
(cfg.lab||[]).forEach(function(t,k){var e=labEl[k];if(e&&t[i]!=null&&e.textContent!==t[i])e.textContent=t[i]});
(cfg.mark||[]).forEach(function(t,k){var e=markEl[k];if(!e||t[i]==null)return;var kp=e.getAttribute('data-pv-gal-keep')||'',v=t[i]?t[i]+(kp?(/;\\s*$/.test(t[i])?'':';')+kp:''):kp;if(v)e.setAttribute('style',v);else e.removeAttribute('style')})}
var fp=g.getAttribute('data-pv-fitp')===String(cfg.id)?g:g.querySelector('[data-pv-fitp="'+cfg.id+'"]'),fh=[].slice.call(g.querySelectorAll('[data-pv-fith="'+cfg.id+'"]'));if(g.getAttribute('data-pv-fith')===String(cfg.id))fh.push(g);
function fitH(){if(!fp||!fh.length)return;var m=0,was=fh.map(function(a){return a.style.height});fh.forEach(function(a){a.style.height='0px'});[].forEach.call(fp.children,function(c){m=Math.max(m,c.getBoundingClientRect().height)});fh.forEach(function(a,i){a.style.height=m>20?m+'px':was[i]})}
if(fh.length){fitH();var frt;addEventListener('resize',function(){clearTimeout(frt);frt=setTimeout(fitH,60)});addEventListener('load',fitH);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitH)}
// The fade the slider's own code wrote on its photos, when it wrote one: a photo at rest has had it taken off again, so
// the one coming in is given the fade its neighbours carry.
var E='.65s cubic-bezier(.215,.61,.355,1)',ends=[],OF='opacity '+E;steps.some(function(st){return st.some(function(s){var m=/(?:^|;)\\s*transition\\s*:\\s*(opacity\\s+[\\d.]+m?s[^;,]*)\\s*(?:;|$)/.exec(s[1]||'');if(m)OF=m[1];return !!m})});
// (Under cfg.sf: a part that holds other parts of the slideshow is not moved itself; where each of them stood before
// and stands after already tells the whole move. Flickity's row and its slides are both parts: going back from the
// first slide the row was slid one slide the wrong side of nothing and Primitive Skate's hero stood blank for most of
// a second, then jumped. window.__pvNoKidsCarry switches it off.)
// (Going round from the last slide to the first, the slide that was showing has its new place on the far side, near
// enough to be slid in there: it was taken away at once and Grundig's hero ran its first slide in beside a blank, on
// both layouts, 2026-12-28. A slide in view before and not after goes out the way the others go, then takes its place.
// window.__pvNoWrapOut switches it off.)
// (A slide whose look at the step it goes to carries the site's own glide, though its look now does not, is the
// site's to move too. Webflow's slider leaves its slides without a glide until the first move and writes "transform
// 500ms" on them from then on: the first press from the page as saved was played our way, and "previous" on the
// first slide brought the last one in the short way round where the live slider runs back through every slide.
// Volatus was held for it one day and ready the next, as the check's pictures fell. What stands inside such a slide
// is carried by it and gets no slide of its own. window.__pvNoOwnTo switches it off.)
function ownTo(i,j){if(window.__pvNoOwnTo)return false;var t=decl((steps[i][j]||[])[1]).transition;if(!t)return false;return t.split(',').some(function(x){var m=/^\\s*(transform|translate|left|all)\\s+([\\d.]+)(m?s)/.exec(x);return !!m&&+m[2]>0})}
function draw(i,anim,dir){ends.forEach(clearTimeout);ends=[];
if(!anim||reduce){els.forEach(function(e){if(e){e.style.transition='none';e.style.translate=''}});put(i);return}
var gl=g.getBoundingClientRect(),W=gl.width||1,x=function(e){return e?e.getBoundingClientRect().left-gl.left:0};
var own=els.map(function(e,j){if(!e)return false;e.style.transition='';var s=getComputedStyle(e);return (/transform|translate|left|all/.test(s.transitionProperty)&&parseFloat(s.transitionDuration)>0)||ownTo(i,j)});
// (A part the step hides goes on being drawn until the fade is over: our fade is written over the site's own, and a
// slide whose step class sets "visibility: hidden" vanished at once, its fade unseen, while the next one was still
// coming in. Betterment's hero showed bare background for most of each move, every round (the site's own rule holds
// visibility back by the fade's length). Visibility given the same glide stays visible to the end of it, and comes
// on at once for a part shown. window.__pvNoFadeVis switches it off.)
var OV=window.__pvNoFadeVis?OF:OF+','+OF.replace(/^\s*opacity/,'visibility');
var b4=els.map(function(e,j){if(e&&!own[j]){e.style.transition=OV;e.style.translate=''}return x(e)});
tr=function(e,j){if(!own[j])e.style.transition=OV};put(i);tr=null;var af=els.map(x),wd=els.map(function(e){return e?e.getBoundingClientRect().width:0}),near=function(v,j){return v<3*W&&v+(j==null?0:wd[j])>-2*W};
var ds=[];els.forEach(function(e,j){var d=af[j]-b4[j];if(e&&near(b4[j],j)&&near(af[j],j)&&Math.abs(d)>1&&Math.abs(d)<1.5*W)ds.push(d)});
var sg=dir||(ds.length?(ds.filter(function(d){return d<0}).length>=ds.length/2?1:-1):1);ds=ds.filter(function(d){return (d<0)===(sg>0)});
ds.sort(function(a,b){return Math.abs(a)-Math.abs(b)});var D=ds.length?ds[ds.length>>1]:-sg*W;var kc=(cfg.sf||cfg.kc)&&!window.__pvNoKidsCarry;
els.forEach(function(e,j){if(!e||own[j])return;if(kc&&els.some(function(o,k){return o&&k!==j&&e.contains(o)}))return;if(!window.__pvNoOwnTo&&els.some(function(o,k){return o&&k!==j&&own[k]&&ownTo(i,k)&&o.contains(e)}))return;var a=af[j],b=b4[j],d=a-b,from=0,to=0,park=false;if(Math.abs(d)<1)return;
if(near(a,j)&&near(b,j)&&(d<0)===(D<0)&&Math.abs(d)<1.5*W){from=-d}
else if(kc&&!window.__pvNoWrapOut&&near(b,j)&&b<W-1&&b+wd[j]>1&&(a>W-1||a+wd[j]<1)){from=-d;to=-d+D;park=true}
else if(near(a,j)){from=-D}
else if(near(b,j)){from=-d;to=-d+D;park=true}
else return;
e.style.transition='opacity '+E;e.style.translate=from+'px 0';e.getBoundingClientRect();
e.style.transition='translate '+E+',opacity '+E;e.style.translate=to?to+'px 0':'0px 0';
if(park)ends.push(setTimeout(function(){e.style.transition='none';e.style.translate=''},700))})}
function kv(t){var o={};(t||'').split('\u001f').forEach(function(x){var k=x.indexOf('=');if(k>0)o[x.slice(0,k)]=x.slice(k+1)});return o}
function order(i){var ps=[];els.forEach(function(e){if(e&&e.parentElement&&ps.indexOf(e.parentElement)<0)ps.push(e.parentElement)});
ps.forEach(function(p){var kids=[];els.forEach(function(e,j){if(e&&e.parentElement===p)kids.push(j)});if(kids.length<2)return;
var moved=kids.some(function(j){return steps[i][j][3]!==steps[0][j][3]})||i===0;if(!moved)return;
var anchor=null;kids.forEach(function(j){var nx=els[j].nextSibling;while(nx&&kids.some(function(k){return els[k]===nx}))nx=nx.nextSibling;if(!anchor||(nx&&anchor.compareDocumentPosition(nx)&4))anchor=nx});
// Only a part that is out of place is moved: putting a part back where it already stands starts its own fade over, so
// a slideshow that brings each photo in with one played that fade twice (a barn's banner, spot check 3, 2026-12-17).
kids.sort(function(a,b){return steps[i][a][3]-steps[i][b][3]});var isK=function(n){return kids.some(function(k){return els[k]===n})};
for(var q=kids.length-1;q>=0;q--){var e=els[kids[q]],want=q<kids.length-1?els[kids[q+1]]:null,nx=e.nextSibling;while(nx&&!isK(nx))nx=nx.nextSibling;
if(nx!==want)p.insertBefore(e,want||anchor)}})}
function strip(){var S=cfg.strip,sl=S.sl.map(function(j){return els[j]});if(sl.some(function(e){return !e}))return false;
var N=sl.length,par=sl[0].parentElement,skip={};S.sl.forEach(function(j){skip[j]=1});
var W=[],nat=[],st=[],L=0,pw=0,vl=0,vr=0,pos=S.cur[0],raf=0,shown=0,tgt=null,rn={};
['c','v','o'].forEach(function(r){for(var k in (S.roles||{})[r]||{})rn[k]=1});
// A site that writes "hidden" on every slide but the one shown (Webflow's slider) had its next slide brought in still
// hidden: the arrow emptied the slideshow (wepropel.org, 2026-12-22). A slide in view is shown, one out of view hidden again.
var c0=((Math.round(pos)%N)+N)%N,vh=sl[c0].style.visibility!=='hidden'&&sl.some(function(e){return e.style.visibility==='hidden'});
function tf(e,v){if(v)e.style.setProperty('transform',v,'important');else e.style.removeProperty('transform')}
var fit=null;function fitH(){if(!S.vh)return;if(!fit){fit=[];for(var a=par;a;a=a.parentElement){if(/px$/.test(a.style.height)&&Math.abs(parseFloat(a.style.height)-S.vh)<2)fit.push(a);if(a===g)break}}
var mh=0;sl.forEach(function(e){mh=Math.max(mh,e.getBoundingClientRect().height)});if(mh)fit.forEach(function(a){a.style.height=mh+'px'})}
function measure(){var ph=par.getBoundingClientRect().height;fitH();
if(S.ar&&ph)sl.forEach(function(e,j){var h=ph*S.hk;e.style.height=h+'px';e.style.width=h*S.ar[j]+'px'});
var keep=sl.map(function(e){var t=e.style.transform;e.style.transition='none';tf(e,'none');return t});
var pr=par.getBoundingClientRect();pw=pr.width;
sl.forEach(function(e,j){var r=e.getBoundingClientRect();nat[j]=r.left-pr.left;W[j]=r.width});
sl.forEach(function(e,j){tf(e,keep[j])});
L=0;for(var j=0;j<N;j++){st[j]=L;L+=W[j]+S.gap}
var l=0,r=document.documentElement.clientWidth;for(var a=par;a&&a!==document.body;a=a.parentElement){if(getComputedStyle(a).overflowX!=='visible'){var q=a.getBoundingClientRect();l=Math.max(l,q.left);r=Math.min(r,q.right)}}
vl=l-pr.left;vr=r-pr.left}
function anchor(c){return S.al==='c'?(pw-W[c])/2:S.x0*(S.pw?pw/S.pw:1)}
function at(c){var k=((c%N)+N)%N;return st[k]-anchor(k)+L*Math.floor(c/N)}
function off(p){var c=Math.floor(p),f=p-c;return at(c)+(f?(at(c+1)-at(c))*f:0)}
function inv(o,p){for(var i=0;i<5;i++){var c=Math.floor(p),m=at(c+1)-at(c);if(!m)break;p+=(o-off(p))/m}return p}
function lim(p){return S.inf?p:Math.max(S.cur[0],Math.min(S.max,p))}
function role(e,r){var a=(S.roles||{})[r]||{};for(var k in rn){if(a[k]==null)e.removeAttribute(k);else if(e.getAttribute(k)!==a[k])e.setAttribute(k,a[k])}}
// A slide that is out of view is parked far to the left of the strip, counted from the strip's own edge: counted from
// the slide's place in a long row, the slides past 9999 px landed back in view and lay still over the moving ones
// (a 29-photo strip that glides by itself looked frozen, 2026-12-22).
// In an endless row a slide wider than the room the row leaves beside the window (two 2,700 px halves of a logo
// ticker in a 1,440 px window) was sent round to the far end while its tail was still on screen, and the row showed
// a blank stretch for seconds of every turn. A slide that would wait out of view past the right edge while a turn
// earlier it still shows at the left stays at the left; every other slide sits where it did (2026-12-22).
function paint(){if(!L)return;var o=off(pos),lo=vl-(L-(vr-vl))/2,c=((Math.round(pos)%N)+N)%N;
sl.forEach(function(e,j){var x=st[j]-o;if(S.inf){x=((x-lo)%L+L)%L+lo;if(x>=vr&&x-L+W[j]>vl)x-=L}var on=x<vr&&x+W[j]>vl;
tf(e,'translate3d('+(on?(x-nat[j]).toFixed(2):-9999-Math.max(0,Math.round(nat[j])))+'px, 0px, 0px)');role(e,j===c?'c':on?'v':'o');if(vh&&(e.style.visibility==='hidden')===on)e.style.visibility=on?'':'hidden';seen(j,on)})}
// Squarespace's reel marks a picture data-visible while any of it is on screen, so the site's own fade from the section
// colour plays as it slides in; the capture only saw pictures at rest (Borrachito, Jeremy's review 2026-11-30).
var dv;function seen(j,on){dv=dv||sl.map(function(e){var a=[].slice.call(e.querySelectorAll('[data-visible]'));if(e.hasAttribute('data-visible'))a.push(e);return a});
var v=on?'true':'false';dv[j].forEach(function(q){if(q.getAttribute('data-visible')!==v)q.setAttribute('data-visible',v)})}
function rest(){if(S.inf){var M=S.loop||N,c0=S.loop?S.cur[0]:0;pos=((pos-c0)%M+M)%M+c0}tgt=null;paint();var c=Math.round(pos),k=S.cur.indexOf(c);if(k<0)k=c%S.cur.length;if(k!==shown&&steps[k]){shown=k;put(k,skip);paint()}}
function run(to,ms,curve){cancelAnimationFrame(raf);if(reduce||!ms){pos=to;rest();return}var from=pos,t0=performance.now();
(function f(now){var t=Math.min(1,Math.max(0,(now-t0)/ms));if(t<1){pos=from+(to-from)*curve(t);paint();raf=requestAnimationFrame(f)}else{pos=to;rest()}})(t0)}
var pts=S.ease&&S.ease.pts;function rec(t){if(!pts||pts.length<3)return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
for(var i=1;i<pts.length;i++)if(t<=pts[i][0]){var a=pts[i-1],b=pts[i];return a[1]+(b[1]-a[1])*((t-a[0])/((b[0]-a[0])||1))}return 1}
function out3(t){return 1-Math.pow(1-t,3)}
// A strip that starts over (S.loop) does so before it moves, as the live page does: a press that would run past the
// first copies begins from the matching place among them, so the pictures gliding in are the ones that stay, and their
// own fade plays while they glide instead of as a blink after the strip has come to rest (Spartan's reel, 2026-12-16).
function move(dd){var to=lim((tgt!==null?tgt:Math.round(pos))+dd);
if(S.inf&&S.loop){var c0=S.cur[0],sh=to<c0?S.loop:to>=c0+S.loop?-S.loop:0;if(sh){pos+=sh;to+=sh}}
tgt=to;run(to,S.ease?S.ease.ms:600,rec)}
function step(d){move(d*S.by)}
function bindS(sel,d){[].forEach.call(ctl('['+sel+'="'+cfg.id+'"]'),function(b){b.addEventListener('click',function(e){if(away())return;e.preventDefault();e.stopImmediatePropagation();step(d);auto()},true)})}
bindS('data-pv-gal-next',1);bindS('data-pv-gal-prev',-1);
// A strip's slide pickers (its dots): each goes to the place its slide was saved at, the short way round where the
// strip goes round. They were marked and never wired here, so the dots of all three of Salesboat's slideshows did
// nothing in the copy (Webflow working set, 2026-12-23). Off with window.__pvNoStripPick set before this script.
if(cfg.pick&&!window.__pvNoStripPick)[].forEach.call(ctl('[data-pv-gal-pick^="'+cfg.id+':"]'),function(b){var k=cfg.pick[+b.getAttribute('data-pv-gal-pick').split(':')[1]];if(!(k>=0)||S.cur[k]==null)return;
b.addEventListener('click',function(e){if(away())return;e.preventDefault();e.stopImmediatePropagation();var dd=S.cur[k]-(tgt!==null?tgt:Math.round(pos));if(S.inf){var M=S.loop||N;dd=((dd%M)+M)%M;if(dd>M/2)dd-=M}if(dd)move(dd);auto()},true)});
var timer=null;function auto(){clearTimeout(timer);if(!cfg.auto||reduce||window.__pvStill)return;timer=setTimeout(function tick(){if(!document.hidden&&!d0)step(1);timer=setTimeout(tick,cfg.auto)},cfg.auto)}
var d0=null,drag=false;
// (A finger may start a swipe on one of the gallery's own arrows: Webflow's slider lays its arrows over the left and
// right fifths of the slide, seen or not, and a swipe from there moves the live slider. AI Fringe's quotes hide
// their arrows, so the right part of each quote took no swipe in the phone copy (gallery-drag-broken, Webflow
// working set, 2026-12-25). A mouse press on an arrow is still the arrow's alone: its click would follow the drag.
// window.__pvNoArrowSwipe switches it off.)
function onArrow(e){return !!(e.target.closest&&e.target.closest('[data-pv-gal-next],[data-pv-gal-prev]'))}
if(S.drag){g.addEventListener('pointerdown',function(e){if(e.button||(onArrow(e)&&(e.pointerType!=='touch'||window.__pvNoArrowSwipe)))return;d0={x:e.clientX,y:e.clientY,on:false,p:pos};drag=false},true);
g.addEventListener('pointermove',function(e){if(!d0)return;var dx=e.clientX-d0.x,dy=e.clientY-d0.y;
if(!d0.on){if(Math.abs(dx)<6)return;if(Math.abs(dy)>Math.abs(dx)){d0=null;return}d0.on=true;drag=true;cancelAnimationFrame(raf);tgt=null;d0.p=pos;clearTimeout(timer);try{g.setPointerCapture(e.pointerId)}catch(x){}}
pos=lim(inv(off(d0.p)-dx*(S.gap>0&&L>N*S.gap?L/(L-N*S.gap):1),d0.p));paint()},true);
var up=function(e){if(!d0)return;var d=d0;d0=null;if(!d.on)return;var dx=e.type==='pointercancel'?0:e.clientX-d.x,n=Math.ceil(Math.abs(pos-d.p)-0.002);
if(Math.abs(dx)<=20)n=0;var to=lim(Math.round(d.p)+(dx<0?n:-n));
run(to,Math.max(250,Math.min(600,250+0.4*Math.abs(off(to)-off(pos)))),out3);auto()};
g.addEventListener('pointerup',up,true);g.addEventListener('pointercancel',up,true);
// The click that ends a mouse drag is swallowed. A finger swipe ends with no click, so the flag was still up when the
// visitor next tapped an arrow and that tap did nothing (Kintsugi Health's quotes on a phone, 2026-12-10): a click on
// the gallery's own arrows is never the end of a drag (a drag can't start on them), so it always goes through.
g.addEventListener('click',function(e){if(drag){drag=false;if(e.target.closest&&e.target.closest('[data-pv-gal-next],[data-pv-gal-prev]'))return;e.preventDefault();e.stopImmediatePropagation()}},true);
g.addEventListener('dragstart',function(e){e.preventDefault()},true);
if(!g.style.touchAction)g.style.touchAction='pan-y'}
// A strip that doesn't follow the finger but moves on a slide once a swipe is let go (capture.mjs strip.swipe):
// Squarespace's full-screen reel on a phone.
else if(S.swipe){var w0=null;g.addEventListener('pointerdown',function(e){if(e.button||(onArrow(e)&&(e.pointerType!=='touch'||window.__pvNoArrowSwipe)))return;w0={x:e.clientX,y:e.clientY};drag=false},true);
g.addEventListener('pointermove',function(e){if(w0&&Math.abs(e.clientX-w0.x)>8)drag=true},true);
g.addEventListener('pointerup',function(e){if(!w0)return;var dx=e.clientX-w0.x,dy=e.clientY-w0.y;w0=null;if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){step(dx<0?1:-1);auto()}},true);
g.addEventListener('pointercancel',function(){w0=null},true);
g.addEventListener('click',function(e){if(drag){drag=false;if(e.target.closest&&e.target.closest('[data-pv-gal-next],[data-pv-gal-prev]'))return;e.preventDefault();e.stopImmediatePropagation()}},true);
g.addEventListener('dragstart',function(e){e.preventDefault()},true);
if(!g.style.touchAction)g.style.touchAction='pan-y'}
g.__pvShow=function(i){cancelAnimationFrame(raf);tgt=null;if(i<0){back(skip);pos=S.cur[0];shown=0;paint();return}if(S.cur[i]!=null)pos=S.cur[i];shown=i;put(i,skip);paint()};
function lay(){measure();paint()}
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(lay,60)});
// A strip the player drifts is not also carried by the site's own stylesheet animation: one that never ends and moves
// the strip, its slides or a box between them stayed in the copy and ran under the player, so the strip went by at
// twice the speed with holes in it (saasholic.com's logo strip on a phone, 2026-12-22).
if(S.drift&&!reduce){var own=sl.slice();for(var bx=par;bx;bx=bx.parentElement){own.push(bx);if(bx===g)break}
own.forEach(function(e){(e.getAnimations?e.getAnimations():[]).forEach(function(a){try{var t=a.effect&&a.effect.getComputedTiming();
if(!a.animationName||a.effect.target!==e||!t||t.iterations!==Infinity)return;
if(a.effect.getKeyframes().some(function(k){return'transform'in k||'translate'in k||'left'in k||'marginLeft'in k}))e.style.setProperty('animation','none','important')}catch(x){}})})}
addEventListener('load',lay);lay();auto();
if(S.drift&&!reduce){var inView=true,lt=0;if(window.IntersectionObserver)new IntersectionObserver(function(en){inView=en[en.length-1].isIntersecting}).observe(g);
(function tick(now){if(lt&&inView&&L&&!window.__pvStill&&!document.hidden){pos=inv(off(pos)+S.drift*Math.min(100,now-lt)/1000,pos);pos=((pos%N)+N)%N;paint()}lt=now;requestAnimationFrame(tick)})(0)}
return true}
if(cfg.strip&&strip())return;
// A round that joins at a later state than the first (cfg.join, capture.mjs): the last state goes on to that one.
// Going back from the opening states, the page is first put in the same slide's state from the round (it looks the same).
var J=cfg.join||0;var pk=function(){};function go(i,dir){var was=cur;if(J){if(dir>0&&was===n-1&&((i%n)+n)%n===0)i=J;else if(dir<0&&was<=J&&((i%n)+n)%n===(was-1+n)%n){if(was<J){was=n-J+was;put(was)}i=was===J?n-1:was-1}}cur=((i%n)+n)%n;if(!(T&&!reduce&&play(was,cur,dir)))draw(cur,true,dir);pk(cur)}
// (For our stylesheet, __pvShowT shows each stage on every part that can wear it, on top of the step it starts from.)
// A change the live page made in stages (cfg.tr) is played in the same stages at the same times: parts with no stages
// of their own get their new look at once, the others each of theirs in turn, and the whole step is settled at the end.
// Where the site's code faded a part in or out by writing its opacity (cfg.sf, set by capture on other platforms), the
// fade is played over the stages' time for the part that leaves and the one that arrives: the arriving slide of
// Augustink's product gallery (Flickity fade) kept its old "opacity: 0" until the last stage, a second later, while
// the leaving one was hidden at once, and the gallery stood empty for a second at every change, at times for the
// whole four (missing-on-scroll, widget-frozen; Shopify held-back stores, 2026-12-23).
// The same for a part the site's code slid by writing its transform each frame (Flickity's row): its record holds only
// the place before and after, and the copy jumped where the live slideshow glides for a second (Primitive Skate's hero:
// control-moves-differently, 2026-12-24). It glides over the stages' time. window.__pvNoGlide switches it off.
// Where the row's place changes by more than a slide and a half (Flickity going round from the first slide to the
// last: 0% to -600%), a glide the long way crossed every slide, and Primitive Skate's hero stood blank for most of a
// second. The live row goes the short way, so the copy does too: a stand-in of the row as it was glides out by one
// slide while the row glides in by one from the other side. window.__pvNoWrapGlide switches it off.
// (Some themes leave the row itself in the page's flow, only its slides placed by hand: Primitive Skate's second hero
// ran back through all seven slides where the live one goes straight on to the first; 2026-12-27. The stand-in is laid
// exactly over such a row. window.__pvNoFlowWrap switches it off.)
function wear(e,p){p.c.forEach(function(x){e.classList.add(ren(x))});p.x.forEach(function(x){e.classList.remove(ren(x))});for(var k in p.a){if(p.a[k]==null)e.removeAttribute(k);else e.setAttribute(k,p.a[k])}}
function play(a,b,dir){var tab=T[dir<0?'b':'f'];if(!tab||!tab.length||a===b)return false;var ev=[],skip={},end=0;
steps[b].forEach(function(s,j){if(!els[j])return;var en=null,k;for(k=0;k<tab.length&&!en;k++)if(fits(tab[k].f,steps[a][j])&&fits(tab[k].t,s))en=tab[k];
if(!en)return;skip[j]=1;en.s.forEach(function(x){ev.push([x[0],j,x[1]]);if(x[0]>end)end=x[0]})});
if(!ev.length)return false;ends.forEach(clearTimeout);ends=[];els.forEach(function(e){if(e){e.style.transition='';e.style.translate=''}});
[].forEach.call(g.querySelectorAll('[data-pv-ghost]'),function(c){c.remove()});
var gh=null;if(cfg.sf&&!window.__pvNoGlide&&!window.__pvNoWrapGlide)els.forEach(function(e,j){if(!e||gh)return;var R=/(?:^|;)\\s*transform\\s*:\\s*translateX\\((-?[\\d.]+)(%|px)\\)/,m0=R.exec(steps[a][j][1]||''),m1=R.exec(steps[b][j][1]||'');
if(!m0||!m1||m0[2]!==m1[2])return;var ab=getComputedStyle(e).position==='absolute';
if(!ab&&(window.__pvNoFlowWrap||e.children.length<2||[].some.call(e.children,function(k){return getComputedStyle(k).position!=='absolute'})))return;var u=m0[2]==='%'?100:g.offsetWidth;if(Math.abs(m1[1]-m0[1])<1.5*u)return;
var c=e.cloneNode(true);c.setAttribute('data-pv-ghost','');c.setAttribute('aria-hidden','true');c.removeAttribute('data-pv-gi');c.style.pointerEvents='none';if(!ab)c.style.cssText+=';position:absolute;margin:0;left:'+e.offsetLeft+'px;top:'+e.offsetTop+'px;width:'+e.offsetWidth+'px;height:'+e.offsetHeight+'px';e.parentNode.insertBefore(c,e.nextSibling);
gh={e:e,c:c,un:m0[2],from:+m1[1]-(dir<0?1:-1)*u,to:+m0[1]+(dir<0?1:-1)*u}});
put(b,skip);
if(cfg.sf){var D=Math.min(Math.max(end,200),1500),op=function(t){var m=/(?:^|;)\\s*opacity\\s*:\\s*([\\d.]+)/.exec(t||'');return m?+m[1]:null};
var tf=function(t){var m=/(?:^|;)\\s*transform\\s*:\\s*([^;]+)/.exec(t||'');return m?m[1].trim():null},gl=!window.__pvNoGlide;
var fd=[];els.forEach(function(e,j){if(!e)return;var o0=op(steps[a][j][1]),o1=op(steps[b][j][1]),t0=gl?tf(steps[a][j][1]):null,t1=gl?tf(steps[b][j][1]):null,x={e:e,tr:[]};
if(o0!==null&&o1!==null&&o0!==o1){e.style.transition='none';e.style.opacity=o0;x.o=o1;x.tr.push('opacity '+D+'ms linear')}
if(gh&&gh.e===e&&t1)t0='translateX('+gh.from+gh.un+')';
if(t0&&t1&&t0!==t1&&/^translate/.test(t0)&&/^translate/.test(t1)){e.style.transition='none';e.style.transform=t0;x.t=t1;x.tr.push('transform '+D+'ms cubic-bezier(.2,.7,.2,1)')}
if(x.tr.length)fd.push(x)});
if(gh){fd.push({e:gh.c,t:'translateX('+gh.to+gh.un+')',tr:['transform '+D+'ms cubic-bezier(.2,.7,.2,1)']});ends.push(setTimeout(function(){gh.c.remove()},D+60))}
if(fd.length){void g.offsetWidth;fd.forEach(function(x){x.e.style.transition=x.tr.join(',');if('o' in x)x.e.style.opacity=x.o;if(x.t)x.e.style.transform=x.t});
ends.push(setTimeout(function(){fd.forEach(function(x){if(x.t)x.e.style.transition=''})},D+60))}}
var by={};ev.forEach(function(x){(by[x[0]]=by[x[0]]||[]).push(x)});
Object.keys(by).map(Number).sort(function(x,y){return x-y}).forEach(function(t){var run=function(){by[t].forEach(function(x){wear(els[x[1]],x[2]);void g.offsetWidth})};if(t<8)run();else ends.push(setTimeout(run,t))});
ends.push(setTimeout(function(){put(b)},end+40));return true}
g.__pvTn=TS.length;g.__pvShowT=function(k){ends.forEach(clearTimeout);ends=[];back();cur=cur0;var x=TS[k];els.forEach(function(e,j){if(!e)return;var fs=null;steps.forEach(function(st){if(!fs&&fits(x[0].f,st[j]))fs=st[j]});if(!fs||!steps.some(function(st){return fits(x[0].t,st[j])}))return;cls(e,j,fs[0]);var a1=kv(fs[2]);for(var a in allA[j])if(!(a in a1))e.removeAttribute(a);for(a in a1)e.setAttribute(a,a1[a]);wear(e,x[1])})};
g.__pvShow=function(i){ends.forEach(clearTimeout);ends=[];if(i<0){back();cur=cur0;pk(cur);return}cur=i;draw(i,false);pk(i)};
// A recorded rhythm (dt: ms before each step) can split one slide change into quick steps; an arrow plays a whole one.
var dt=cfg.dt||null;function wait(i){return dt?dt[i]||cfg.auto:cfg.auto}var dmax=dt?Math.max.apply(null,dt):0;function major(i){return !dt||dt[i]>=dmax/2}
var timer=null,sub=null;function restart(){clearTimeout(timer);if(!cfg.auto||reduce||window.__pvStill)return;
timer=setTimeout(function tick(){if(!document.hidden&&!window.__pvGalHeld)go(cur+1,1);timer=setTimeout(tick,wait((cur+1)%n))},wait((cur+1)%n))}
// Steps that differ only in a style variable the site's code keeps counting (a progress line's --intervalTime, read
// twice per slide on Maiden Home) are one slide: an arrow or a swipe goes on to the next one that differs, and going
// back lands on that slide's first step.
var kin=steps.map(function(st){return JSON.stringify(st).replace(/--[\\w-]+:[^;"]*;?/g,'')});
function slide(d){if(fe)fe();clearTimeout(sub);var i=cur;if(cfg.fin&&(d>0?cur>=n-1:cur<=0))return;if(d>0){do{i=(i+1)%n}while(!major(i)&&i!==cur)}else{while(!major(i)&&i)i--;do{i=(i-1+n)%n}while(!major(i)&&i!==cur)}
if(kin[i]===kin[cur]&&i!==cur){var k=0;while(kin[i]===kin[cur]&&k++<n)i=(i+(d>0?1:n-1))%n;if(kin[i]===kin[cur])i=(cur+(d>0?1:n-1))%n}
if(d<0){var k2=0;while(kin[(i-1+n)%n]===kin[i]&&(i-1+n)%n!==cur&&k2++<n)i=(i-1+n)%n}
go(i,d);(function more(){var j=(cur+1)%n;if(!major(j)&&j){sub=setTimeout(function(){go(j,d);more()},Math.min(wait(j),900))}})()}
function bind(sel,d){[].forEach.call(ctl('['+sel+'="'+cfg.id+'"]'),function(b){b.addEventListener('click',function(e){if(away())return;e.preventDefault();e.stopImmediatePropagation();slide(d);restart()},true)})}
bind('data-pv-gal-next',1);bind('data-pv-gal-prev',-1);
// Slide pickers (capture.mjs, cfg.pick: the slide each one brought up live): pressing one goes to its slide, and the one
// for the slide on screen wears what the marked one wore at capture (its classes the others lacked, and theirs not;
// never our stylesheet's one-element names, u0, u1…, which stay with their element).
var P=cfg.pick;if(P){var pe=[];[].forEach.call(ctl('[data-pv-gal-pick^="'+cfg.id+':"]'),function(e){pe[+e.getAttribute('data-pv-gal-pick').split(':')[1]]=e});
var pa=pe[P.indexOf(cur0)],pb=pe.filter(function(e){return e&&e!==pa})[0],pOn=[],pOff=[];
function own(c){return !/^u\\d+$/.test(c)}if(pa&&pb){pOn=[].filter.call(pa.classList,function(c){return own(c)&&!pb.classList.contains(c)});pOff=[].filter.call(pb.classList,function(c){return own(c)&&!pa.classList.contains(c)})}
var zs=0;if(zs&&pa&&pb){var zw=dotWay(pe.filter(Boolean),pa,pb,{on:pOn,off:pOff},function(e,y,w){w.on.forEach(function(c){e.classList.toggle(c,y)});w.off.forEach(function(c){e.classList.toggle(c,!y)});if(e.hasAttribute('aria-current'))e.setAttribute('aria-current',y?'true':'false')},1);pOn=zw.on;pOff=zw.off}
pk=function(i){var k=-1;P.forEach(function(s,j){if(s>=0&&s<=i&&(k<0||s>=P[k]))k=j});pe.forEach(function(e,j){if(!e)return;var y=j===k;pOn.forEach(function(c){e.classList.toggle(c,y)});pOff.forEach(function(c){e.classList.toggle(c,!y)});if(e.hasAttribute('aria-current'))e.setAttribute('aria-current',y?'true':'false')})};
pe.forEach(function(e,k){if(e&&P[k]>=0)e.addEventListener('click',function(ev){if(away())return;ev.preventDefault();ev.stopImmediatePropagation();if(P[k]!==cur)go(P[k],P[k]>cur?1:-1);restart()},true)})}
// Drag or swipe: Squarespace lets visitors slide carousels and slideshows with the mouse held down or a finger, so a
// sideways drag of more than 40 pixels plays one step, like the arrow on that side. A drag doesn't count as a click.
// Not where the capture swiped the live one and nothing changed (cfg.swipe 0: colorize's summary carousel).
var sx=null,sy=0,moved=false;
// Where the live row went along with the pointer (cfg.fol, capture.mjs rowFollows: which part carries the slides, and how
// far it came to rest after a drag of so many pixels), the copy's does too, and glides on to a slide once let go. Rows
// whose every slide is placed by hand inside one moving part (Flickity, Slick) only jumped when let go (Dos Foxes'
// coffees; Shopify held-back stores, 2026-12-30). Where the row goes round, a slide that has left on one side comes in
// on the other: the round's length is read from the steps themselves. window.__pvNoRowFollow switches it off.
var fw=!J&&cfg.fol&&!window.__pvNoRowFollow?els[cfg.fol.e]:null,fm=null,fr=0,fe=null,fx=0;
function fmap(){var pr=fw.parentElement.getBoundingClientRect(),W=pr.width;if(fm&&fm.W===W&&fm.at===cur)return fm.st>1;
var ks=[].filter.call(fw.children,function(c){return !c.hasAttribute('data-pv-ghost')&&c.offsetWidth>0}),was=cur,X=[],i;
function look(){void fw.offsetWidth;(fw.getAnimations?fw.getAnimations({subtree:true}):[]).forEach(function(q){if(q.transitionProperty)try{q.finish()}catch(x){}});var o=fw.parentElement.getBoundingClientRect().left;return ks.map(function(c){return c.getBoundingClientRect().left-o})}
for(i=0;i<n;i++){put(i);X.push(look())}put(was);var now=look(),C=0,go1=[],md;
for(i=0;i<n;i++){var hi=-1e9,lo=1e9;X[i].forEach(function(x,j){var d=X[(i+1)%n][j]-x;if(d>hi)hi=d;if(d<lo)lo=d});if(hi-lo>50)C=Math.max(C,hi-lo)}
for(i=0;i<n;i++){var d=X[i][0]-X[(i+1)%n][0];go1.push(C?((d%C)+C)%C:d);if(C&&C-go1[i]<2)go1[i]=0}
md=go1.slice(0,cfg.fin||!C?n-1:n).filter(function(x){return x>1}).sort(function(x,y){return x-y});md=md.length?md[md.length>>1]:0;if(!C&&n>1)go1[n-1]=md;
fm={W:W,at:was,ks:ks,X:now,w:ks.map(function(c){return c.offsetWidth}),C:C,go:go1,st:md};return md>1}
function fput(dx){fx=dx;fw.style.transition='none';fw.style.translate=dx+'px 0';if(fm.C)fm.ks.forEach(function(c,j){var x=fm.X[j]+dx+fm.w[j],k=x<=0.5?Math.ceil((0.5-x)/fm.C):x>fm.C+0.5?-Math.ceil((x-fm.C-0.5)/fm.C):0,v=k?k*fm.C+'px 0':'';if(c.style.translate!==v){c.style.transition='none';c.style.translate=v}})}
// (A row that can go several cards at once is also carried on by the speed it is let go at, as such rows are: a quick
// drag over one card and a bit went two cards on Dos Foxes' live page and one in the copy; 2026-12-30. fv: px a millisecond.)
function fgo(dx){var D=dx<0?1:-1,far=Math.abs(dx),t=0,b=cur,many=cfg.fol.land*fm.W/(cfg.fol.w||fm.W)>1.5*fm.st,k=0;
if(many&&fv*dx>0&&far>40&&!window.__pvNoFling)far+=Math.min(0.45*fm.st,60*Math.abs(fv));
if(far>40)while(k<n-1&&!(cfg.fin&&(D>0?b>=n-1:b<=0))){var q=fm.go[D>0?b:(b-1+n)%n];if(q>1&&t>0&&!(many&&far-t>q/2))break;if(!(q>=0)||q>fm.W*3)q=fm.st;t+=q;b=(b+D+n)%n;k++}
var from=dx,to=-D*t,t0=0;fe=function(){cancelAnimationFrame(fr);fe=null;fw.style.translate='';fm.ks.forEach(function(c){c.style.translate=''});cur=b;draw(cur,false);pk(cur)};if(b!==cur)pk(b);if(reduce){fe();return}
fr=requestAnimationFrame(function tick(z){t0=t0||z;var p=Math.min(1,(z-t0)/450),v=1-Math.pow(1-p,3);fput(from+(to-from)*v);if(p<1)fr=requestAnimationFrame(tick);else fe()})}
var fon=false,fv=0,ft=[];
g.addEventListener('pointerdown',function(e){if(e.button)return;if(fe)fe();fon=false;sx=e.clientX;sy=e.clientY;moved=false;ft=[];fv=0},true);
g.addEventListener('pointermove',function(e){if(sx===null)return;var dx=e.clientX-sx;if(Math.abs(dx)>8)moved=true;if(!fw)return;
if(!fon){if(Math.abs(dx)<=8||Math.abs(dx)<Math.abs(e.clientY-sy))return;if(!fmap()){fw=null;return}fon=true;try{g.setPointerCapture(e.pointerId)}catch(x){}}
if(cfg.fin&&(dx<0?cur>=n-1:cur<=0))dx/=3;ft.push([e.timeStamp,e.clientX]);if(ft.length>5)ft.shift();fput(dx)},true);
// The click a drag ends with is swallowed (above), but a drag that ends over another element than it began on
// brings no click at all, and the next real one was swallowed in its place: the first press of an arrow after a
// drag did nothing (Lachenaie's reviews carousel, "next does nothing" in the check; Shopify round 3).
g.addEventListener('pointerup',function(e){if(sx===null)return;var dx=e.clientX-sx,dy=e.clientY-sy;sx=null;setTimeout(function(){moved=false},30);
if(fon){fon=false;var a=ft[0],z=ft[ft.length-1];fv=a&&z[0]>a[0]&&e.timeStamp-z[0]<60?(z[1]-a[1])/(z[0]-a[0]):0;ft=[];fgo(fx);restart();return}
if(cfg.swipe!==0&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){slide(dx<0?1:-1);restart()}},true);
g.addEventListener('pointercancel',function(){sx=null;if(fon){fon=false;fgo(0)}},true);
// (A press on the picture itself turns one that does so live: cfg.press, capture.mjs pressTests. The click a mouse drag ends
// with counts too where the live one knows no drag of its own. window.__pvNoGalPress switches it off.)
var PR=window.__pvNoGalPress?0:cfg.press;
g.addEventListener('click',function(e){if(moved&&!(PR&&cfg.swipe===0)){e.preventDefault();e.stopImmediatePropagation();moved=false;return}moved=false;
if(!PR||away())return;var q=e.target.closest('a[href],button,[role="button"],input,select,textarea,label,summary,video,audio,iframe,[data-pv-gal-next],[data-pv-gal-prev],[data-pv-gal-pick]');if(q&&g.contains(q))return;
var r=g.getBoundingClientRect();slide(PR===2&&e.clientX<r.left+r.width/2?-1:1);restart()},true);
g.addEventListener('dragstart',function(e){e.preventDefault()},true);
if(!g.style.touchAction)g.style.touchAction='pan-y';
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){if(cur||trk)draw(cur,false)},60)});
if(trk||(cur&&!window.__pvNoFitOpen&&cfg.w&&Math.abs(g.getBoundingClientRect().width/cfg.w-1)>=0.01))draw(cur,false);
restart();
});
})();</script>`;

// Text highlights drawn as shapes (Squarespace's marker, underline, wave, scribble, circle...): absolutely placed SVG
// strokes, sized by Squarespace's script for the width it was drawn at. At any other width the text wraps differently,
// so this script places them again from where the highlighted text now falls, on load and on resize. Every shape is
// handled: a marker's stroke is redrawn; a wave's pattern is repeated and cut to length; any other shape is stretched
// from its drawn size. Shapes that ring the whole phrase (circle, box) cover the phrase, the rest go one per line.
// Shapes are placed where the text sits once its entrance animation is over: an animation partway through (myrtle-green's headings rise
// 18px into place) moves the text but not the shapes, which then sat a line-third low on every heading (2026-11-11).
// Strokes may run past their box, as live (not crispy enough's scribbled underline lost its loops, 2026-11-13); only a
// repeated wave is cut to length. A shape saved mid-redraw keeps a box far narrower than its stroke (Her Healing Hub's
// underline: a 97 px box round a 564 px stroke, which then ran to the window's edge): its drawn size is the stroke's own.
// A marker sits a quarter of its stroke's width in from the ends of its words, as Squarespace places it (Her Healing
// Hub, Dec 7 audit: 3 to 4 px at a 13.5 px stroke), measured from the words themselves, not the spaces where lines wrap.
// A block hidden when the page loads (a caption on a slideshow's later slide, Ontario Lacrosse 2026-12-10) has no size to
// measure then, so its shapes are placed again whenever a block holding shapes changes size, as when its slide shows.
// A highlight round no text draws nothing live, so a mark saved for it is hidden (a stray yellow bar, 2026-12-14).
const SHAPES_SCRIPT = `<script id="preserve-shapes">(function(){
var RING=/circle|oval|ellipse|box|rect|bracket|bubble|cloud/i;
function rects(el){var out=[],w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),t,r=document.createRange(),re=/\\S+/g,m;while(t=w.nextNode()){re.lastIndex=0;while(m=re.exec(t.nodeValue)){r.setStart(t,m.index);r.setEnd(t,m.index+m[0].length);[].push.apply(out,[].slice.call(r.getClientRects()))}}return out.length?out:[].slice.call(el.getClientRects())}
function lines(el,hr){var out=[];rects(el).forEach(function(q){if(q.width<1)return;var l=out[out.length-1];
if(l&&Math.abs(l.top-(q.top-hr.top))<2){l.right=Math.max(l.right,q.right-hr.left);l.left=Math.min(l.left,q.left-hr.left)}
else out.push({left:q.left-hr.left,right:q.right-hr.left,top:q.top-hr.top,height:q.height})});return out}
function moved(el,host){var x=0,y=0;for(var e=el;e&&e!==host;e=e.parentElement){var t=getComputedStyle(e).transform;if(t&&t!=='none'&&window.DOMMatrix){var m=new DOMMatrix(t);x+=m.e;y+=m.f}}return{x:x,y:y}}
function orig(n){var d=n.dataset;if(!d.pvW){d.pvW=+d.pvTsw||parseFloat(n.style.width)||n.offsetWidth;d.pvH=+d.pvTsh||parseFloat(n.style.height)||n.offsetHeight;var p=n.querySelector('path');if(p){d.pvD=p.getAttribute('d')||'';
var ds=n.style.display;n.style.display='';try{var bb=p.getBBox(),r=bb.x+bb.width;if(r>1.5*d.pvW)d.pvW=r}catch(e){}n.style.display=ds}}return{w:+d.pvW,h:+d.pvH,d:d.pvD||''}}
function draw(n,shape,fs,w,h){var p=n.querySelector('path'),svg=n.querySelector('svg');if(!p||!svg)return;
if(shape==='marker'){var y=h*0.55;p.setAttribute('d','M 0,'+y+' c '+w/8+',0 '+w/4+',0 '+w/2+',0 c '+w/4+',0 '+3*w/8+',0 '+w/2+',0');p.setAttribute('stroke-dasharray',String(w));p.setAttribute('stroke-dashoffset',String(2*w));return}
var o=orig(n);svg.style.width=w+'px';svg.style.height=h+'px';svg.style.overflow=/wave|zigzag/i.test(shape)?'hidden':'visible';
if(/wave|zigzag/i.test(shape)){var sc=h/o.h||1,vw=w/sc,m=/^\\s*(M[^cCsSlLqQ]*)([\\s\\S]*)$/.exec(o.d),d=o.d;if(m&&o.w>0)for(var i=1;i*o.w<vw;i++)d+=' '+m[2];p.setAttribute('d',d);svg.setAttribute('viewBox','0 0 '+vw+' '+o.h);svg.setAttribute('preserveAspectRatio','none')}
else{svg.setAttribute('viewBox','0 0 '+o.w+' '+o.h);svg.setAttribute('preserveAspectRatio','none')}
p.removeAttribute('stroke-dasharray');p.removeAttribute('stroke-dashoffset');p.style.strokeDasharray='none';p.style.strokeDashoffset='0'}
function place(){var hosts=new Set();document.querySelectorAll('.TextShape-node').forEach(function(n){orig(n);hosts.add(n.parentElement)});
hosts.forEach(function(host){var hr=host.getBoundingClientRect();if(!hr.width)return;
var spans=host.querySelectorAll('[class*="text-highlight"]');var nodes=[].filter.call(host.children,function(n){return n.classList.contains('TextShape-node')});
var groups=[];nodes.forEach(function(n){if(n.getAttribute('data-index')==='0'||!groups.length)groups.push([]);groups[groups.length-1].push(n)});
groups.forEach(function(grp,g){if(g>=spans.length)grp.forEach(function(n){n.style.display='none'})});
[].forEach.call(spans,function(sp,g){var grp=groups[g];if(!grp||!grp.length)return;var shape=grp[0].getAttribute('data-shape')||'',fs=parseFloat(getComputedStyle(sp).fontSize)||16;
var ls=lines(sp,hr);if(!ls.length){grp.forEach(function(n){n.style.display='none'});return}var sh=moved(sp,host);ls.forEach(function(l){l.left-=sh.x;l.right-=sh.x;l.top-=sh.y});
if(RING.test(shape)){var o=orig(grp[0]),L=Math.min.apply(null,ls.map(function(l){return l.left})),R=Math.max.apply(null,ls.map(function(l){return l.right})),T=ls[0].top,B=ls[ls.length-1].top+ls[ls.length-1].height;
var px=Math.max(0,(o.w-(R-L))/2),py=Math.max(0,(o.h-(B-T))/2);if(ls.length>1||o.w<R-L){px=fs*0.3;py=fs*0.2}
ls=[{left:L-px,right:R+px,top:T-py,height:B-T+2*py,ring:1}]}
while(grp.length<ls.length){var c=grp[grp.length-1].cloneNode(true);c.setAttribute('data-index',String(grp.length));grp[grp.length-1].after(c);grp.push(c)}
var sw=0;if(shape==='marker'){var pp=grp[0].querySelector('path');sw=pp?parseFloat(getComputedStyle(pp).strokeWidth)||0:0}var k=shape==='marker'?(sw>0?sw/4:fs*0.369):-fs*0.08;
grp.forEach(function(n,i){var l=ls[i];if(!l){n.style.display='none';return}n.style.display='';var o=orig(n);
var w=l.ring?l.right-l.left:Math.max(0,l.right-l.left-2*k),h=l.height,top=l.top;
n.style.fontSize=fs+'px';n.style.left=(l.ring?l.left:l.left+k)+'px';n.style.top=top+'px';n.style.width=w+'px';n.style.height=h+'px';draw(n,shape,fs,w,h)})})})}
var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(place,60)});
if(window.ResizeObserver){var seen=new WeakMap(),ro=new ResizeObserver(function(es){var go=0;es.forEach(function(e){var w=Math.round(e.contentRect.width),h=Math.round(e.contentRect.height),k=w+'x'+h;if(seen.get(e.target)!==k){seen.set(e.target,k);go=1}});if(go){clearTimeout(t);t=setTimeout(place,30)}});
document.querySelectorAll('.TextShape-node').forEach(function(n){if(n.parentElement)ro.observe(n.parentElement)})}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(place);addEventListener('load',place);place();
})();</script>`;

// Squarespace's portfolio "hover" layouts (a list of titles; hovering one shows its picture, in "follow" mode trailing the
// pointer): its script is dropped, so the pictures never showed (backbipoc, 2026-11-10). Ours shows the hovered title's
// picture with a short fade, and in follow mode moves the picture box to the pointer as Squarespace does. A tap on a
// phone has no hover, as live.
const HOVER_SCRIPT = `<script id="preserve-hover">(function(){
document.querySelectorAll('.portfolio-hover').forEach(function(root){
var items=[].slice.call(root.querySelectorAll('.portfolio-hover-item')),bgs=[].slice.call(root.querySelectorAll('.portfolio-hover-bg')),box=root.querySelector('.portfolio-hover-backgrounds');
if(!items.length||!bgs.length||!box)return;
var follow=/translate3d/.test(box.getAttribute('style')||'')||/hover-follow/.test(document.body.className)&&!/hover-static/.test(root.className);
bgs.forEach(function(b){var w=b.querySelector('.portfolio-hover-bg-img'),i=b.querySelector('img');if(i){i.style.display='block';if(!i.getAttribute('src')&&i.dataset.src)i.src=i.dataset.src;i.loading='eager'}if(w){w.style.transition='opacity .3s,visibility .3s,transform .3s'}});
function show(k){box.setAttribute('data-active',k<0?'false':'true');box.style.opacity=k<0?'0':'1';bgs.forEach(function(b,j){var on=j===k,w=b.querySelector('.portfolio-hover-bg-img');b.setAttribute('data-active',on?'true':'false');if(w){w.style.opacity=on?'1':'0';w.style.visibility=on?'visible':'hidden';w.style.transform=on?'none':''}})}
items.forEach(function(it,k){it.addEventListener('mouseenter',function(){show(k)});it.addEventListener('focus',function(){show(k)})});
var list=root.querySelector('.portfolio-hover-items')||root;list.addEventListener('mouseleave',function(){show(-1)});
if(follow){var host=box.parentElement||root;root.addEventListener('mousemove',function(e){var r=host.getBoundingClientRect();box.style.transform='translate3d('+(e.clientX-r.left-box.offsetWidth/2)+'px,'+(e.clientY-r.top-box.offsetHeight/2)+'px,0)'})}
show(-1)});
})();</script>`;

// Squarespace's radial gradient background set to follow the pointer (backbipoc's orange glow, 2026-11-10): capture
// keeps a still of the glow where it sat and its settings (capture.mjs canvasStills, data-pv-follow). Ours lays a CSS
// gradient over the still the first time the pointer moves in the section, drawn to match it (the same colours, a
// radius of the setting's percent of the section's shorter side, a smooth fall-off, the position measured from the
// bottom left as Squarespace does), then eases the glow to the pointer. Until then the still shows, as it looked.
// It goes as the template's own does: 1.6% of the way left each frame at full speed (ours went 20%, twelve times as
// fast), on mouse moves only (a swipe on a phone moved it in the copy alone), and back to where it rests two seconds
// after the pointer leaves the section, which ours never did (2027-01-01). PRESERVE_OFF=glowPace
const FOLLOW_SCRIPT = `<script id="preserve-follow">(function(){
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelectorAll('img[data-pv-follow]').forEach(function(im){
var c;try{c=JSON.parse(im.getAttribute('data-pv-follow'))}catch(e){return}
function rgb(s){var m=String(s).match(/[\\d.]+/g)||[];return[+m[0]||0,+m[1]||0,+m[2]||0,m[3]==null?1:+m[3]]}
var a=rgb(c.c0),b=rgb(c.c1);if(c.inv){var t=a;a=b;b=t}
function mix(t){t=t*t*(3-2*t);return'rgba('+[0,1,2].map(function(k){return Math.round(a[k]+(b[k]-a[k])*t)}).join(',')+','+(a[3]+(b[3]-a[3])*t).toFixed(3)+')'}
var stops=[];for(var i=0;i<=8;i++)stops.push(mix(i/8)+' '+(i*12.5)+'%');stops=stops.join(',');
var d=document.createElement('div');if(im.className)d.className=im.className;d.setAttribute('style',im.getAttribute('style')||'');d.setAttribute('aria-hidden','true');
d.style.opacity='0';d.style.pointerEvents='none';im.parentNode.insertBefore(d,im.nextSibling);
var host=im.closest('section')||im.parentNode,px=(c.x||0)/100,py=1-(c.y||0)/100,tx=px,ty=py,on=false,raf=0,at=0,bye=0,old=window.__pvGlowOld,k=reduce?1:old?Math.min(1,0.04+0.16*(c.s==null?100:c.s)/100):0.016*(c.s==null?100:c.s)/100;
function paint(){var r=d.getBoundingClientRect(),R=Math.max(1,Math.min(r.width,r.height)*(c.r||30)/100);
d.style.background='radial-gradient(circle '+R.toFixed(1)+'px at '+(px*r.width).toFixed(1)+'px '+(py*r.height).toFixed(1)+'px,'+stops+')'}
function step(t){raf=0;var q=old||reduce?k:1-Math.pow(1-k,Math.min(60,at?t-at:16)/16.667);at=t;px+=(tx-px)*q;py+=(ty-py)*q;if(Math.abs(tx-px)<0.0005&&Math.abs(ty-py)<0.0005){px=tx;py=ty}paint();if(px!==tx||py!==ty)raf=requestAnimationFrame(step);else at=0}
host.addEventListener(old?'pointermove':'mousemove',function(e){clearTimeout(bye);var r=d.getBoundingClientRect();if(!r.width||!r.height)return;
tx=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));ty=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
if(!on){on=true;paint();d.style.opacity='1';im.style.visibility='hidden'}if(!raf)raf=requestAnimationFrame(step)});
if(!old)host.addEventListener('mouseleave',function(){clearTimeout(bye);if(on)bye=setTimeout(function(){tx=(c.x||0)/100;ty=1-(c.y||0)/100;if(!raf)raf=requestAnimationFrame(step)},2000)});
addEventListener('resize',function(){if(on)paint()})});
})();</script>`;

// Squarespace's parallax background effect (capture.mjs mediaBackgrounds, data-pv-parallax): the section's picture
// zooms by zoomStart..zoomEnd percent around its focal point, and drifts by "intensity" along "rotation", as the section
// travels up the screen. Live draws it with WebGL; we move the picture itself with the same sums.
// Every picture is placed on each update, on screen or not, so where one sits depends only on where the page is
// scrolled to, not on which scroll positions were passed on the way (Xanadu's party section differed between two
// photos of the same copy, 58-site re-run 2026-11-28).
// The effect runs from the first scroll position where the section shows to the one where it leaves: from the top of
// the page for a section already on screen when the page opens (a hero). Measured from its entry at the window's
// bottom instead, a hero started half way through and moved at about half the live speed (Ballroom at the Reserve,
// Dec 7: refinement's own fix, folded into the first copy).
// A picture in an image block (b: 1 in its settings) is measured from its entry at the window's bottom wherever it
// sits: live does so, and with the section's start a block near the top of the page opened shifted (2026-12-22).
// A picture whose parent box has no height (the picture is placed from another box) is measured from its own size
// with our move taken off: from the empty box its progress, zoom and drift were all wrong (first copies of the
// 60-site test, 2026-12-26). PRESERVE_OFF=parallaxOwnBox (the build then sets window.__pvPxBox0).
// CSS animations the part's styles hold paused and a script of the page had set going (capture.mjs noteScriptRun):
// played when the drawing they are in, or the part itself, comes into view, as such a script does.
const RUN_SCRIPT = `<script id="preserve-run">(function(){
if(window.__pvStill||!('IntersectionObserver' in window))return;var G=[];
[].forEach.call(document.querySelectorAll('[data-pv-run]'),function(e){var h=e.closest('svg')||e,g=null;G.forEach(function(x){if(x.h===h)g=x});if(!g)G.push(g={h:h,l:[]});g.l.push(e)});
G.forEach(function(g){var io=new IntersectionObserver(function(es){es.forEach(function(x){if(!x.isIntersecting)return;io.disconnect();
g.l.forEach(function(e){try{e.getAnimations().forEach(function(a){if(a.animationName&&a.playState!=='running'&&a.playState!=='finished')a.play()})}catch(z){}})})},{threshold:.2});io.observe(g.h)});
})();</script>`;

const PARALLAX_SCRIPT = `<script id="preserve-parallax">(function(){
var L=[].slice.call(document.querySelectorAll('img[data-pv-parallax]')).map(function(im){var c={};try{c=JSON.parse(im.getAttribute('data-pv-parallax'))}catch(e){}
var fx=c.fx==null?0.5:c.fx,fy=c.fy==null?0.5:c.fy;im.style.transformOrigin=(fx*100)+'% '+(fy*100)+'%';im.style.willChange='transform';
var box=im.parentElement;if(box)box.style.overflow='hidden';return{im:im,c:c,fx:fx,fy:fy,box:box||im}});
if(!L.length)return;
function upd(){var vh=innerHeight;L.forEach(function(o){var r=o.box.getBoundingClientRect();
if(r.height<1&&o.box!==o.im&&!window.__pvPxBox0){var t=o.im.style.transform;o.im.style.transform='none';r=o.im.getBoundingClientRect();o.im.style.transform=t}
var sy=scrollY||pageYOffset||0,s0=o.c.b?r.top+sy-vh:Math.max(0,r.top+sy-vh),s1=r.top+sy+r.height;
var p=Math.min(1,Math.max(0,s1>s0?(sy-s0)/(s1-s0):0)),c=o.c,a=(c.a||0)*0.005,z0=(c.z0||0)*0.01,z1=(c.z1||0)*0.01;
var k=Math.max(0.05,1-a-(z0+(z1-z0)*p)),t=(c.r||0)*Math.PI/180,ox=o.fx,oy=1-o.fy;
var dx=Math.cos(t)*((1-ox)*-a+(ox*a-(1-ox)*-a)*p),dy=Math.sin(t)*((1-oy)*-a+(oy*a-(1-oy)*-a)*p);
o.im.style.transform='translate('+(dx/k*r.width).toFixed(2)+'px,'+(-dy/k*r.height).toFixed(2)+'px) scale('+(1/k).toFixed(4)+')'})}
var q=0;addEventListener('scroll',function(){if(!q){q=1;requestAnimationFrame(function(){q=0;upd()})}},{passive:true});addEventListener('resize',upd);upd();
})();</script>`;

// Squarespace's older parallax sections (7.0 templates such as Brine: One Mag, 2026-11-28): each section's picture sits
// in a layer of its own at the top of the page (.Parallax-item, matched to its section by data-parallax-id), which the
// site lays over its section whenever the page changes size, with the picture taller than the layer by half the
// difference between the window's height and the layer's. The copy kept the layers at the capture's size, so at any
// other width or window height the pictures no longer covered their sections (a black band under One Mag's top
// picture on a narrower phone). Ours lays them out the same way. The picture's drift as the page scrolls stays with
// the recorded effect (data-pv-scroll), which is measured from the layer's top.
const PARALLAX7_SCRIPT = `<script id="preserve-parallax7">(function(){
var L=[].slice.call(document.querySelectorAll('[data-parallax-item][data-parallax-id]')).map(function(it){
var s=document.querySelector('[data-parallax-original-element][data-parallax-id="'+it.getAttribute('data-parallax-id')+'"]');return s?{it:it,s:s,f:it.querySelector('[data-parallax-image-wrapper]')}:null}).filter(Boolean);
if(!L.length)return;
// A layer whose nearest placed parent is the page's body, when the body itself is not placed, is laid out from the top
// of the page, not from the body: uCANRise's body starts below its 59 px phone header, and measured from the body the
// layers sat 59 px too high, leaving a white band under the top picture and its scroll-down arrow (gap row 133).
function cb(it){var h=it.offsetParent||document.body;return h===document.body&&getComputedStyle(h).position==='static'?document.documentElement:h}
function upd(){var vh=innerHeight;L.forEach(function(o){var h=cb(o.it),q=h.getBoundingClientRect(),r=o.s.getBoundingClientRect();
o.it.style.top=(r.top-q.top)+'px';o.it.style.left=(r.left-q.left)+'px';o.it.style.width=r.width+'px';o.it.style.height=r.height+'px';
if(o.f)o.f.style.bottom=(-(vh-r.height)/2)+'px'})}
// Fixed items (desktop) follow the page as Squarespace moves them: with its section while the section is on screen
// (parked off to the left otherwise), the picture inside drifting at half the scroll speed. The recorded scroll samples
// (every 225px, at one width) swept One Mag's last picture in diagonally between samples (Jeremy's review 2026-11-30).
var F=L.filter(function(o){return getComputedStyle(o.it).position==='fixed'});
F.forEach(function(o){o.it.removeAttribute('data-pv-scroll');if(o.f)o.f.removeAttribute('data-pv-scroll')});
function move(){var vh=innerHeight,y=scrollY;F.forEach(function(o){var r=o.s.getBoundingClientRect(),on=r.top<vh&&r.bottom>0;
o.it.style.transform=on?'translate3d(0px,'+(-y)+'px,0px)':'translate3d('+(-o.it.offsetWidth||-innerWidth)+'px,0px,0px)';
if(on&&o.f)o.f.style.transform='translate3d(0px,'+(-r.top/2)+'px,0px)'})}
addEventListener('resize',upd);addEventListener('load',upd);if(window.ResizeObserver){var ro=new ResizeObserver(upd);L.forEach(function(o){ro.observe(o.s)})}upd();
if(F.length){addEventListener('scroll',move,{passive:true});addEventListener('resize',move);addEventListener('load',move);if(window.ResizeObserver)new ResizeObserver(move).observe(document.documentElement);move()}
})();</script>`;

// The site puts each of those layers in place in one step the first time its section comes into view, and the capture may
// record that step as an entrance (16 ms long). Played in the copy it holds the layer where it stood at that moment,
// over the place PARALLAX7_SCRIPT gives it: six full-screen photos of a photographer's page were white (2026-12-29).
// Moves are taken out of the entrances of a layer and its picture; a fade stays. PRESERVE_OFF=parallax7NoEntrance
export function parallax7Entrances($) {
  if (ruleOff('parallax7NoEntrance')) return 0;
  let n = 0;
  $('[data-parallax-item][data-parallax-id][data-pv-reveal],[data-parallax-item][data-parallax-id] [data-parallax-image-wrapper][data-pv-reveal]').each((_, el) => {
    let c; try { c = JSON.parse($(el).attr('data-pv-reveal')); } catch { return; }
    if (!Array.isArray(c && c.a) || !c.a.some((x) => (x.k || []).some((f) => 'transform' in f || 'translate' in f))) return;
    c.a = c.a.map((x) => ({ ...x, k: (x.k || []).map(({ transform, translate, ...f }) => f) })).filter((x) => x.k.some((f) => Object.keys(f).some((k) => !/^(offset|easing|composite)$/.test(k))));
    if (c.a.length) $(el).attr('data-pv-reveal', JSON.stringify(c)); else $(el).removeAttr('data-pv-reveal');
    n++;
  });
  return n;
}

// Squarespace's "liquid" image effect (capture.mjs mediaBackgrounds, data-pv-liquid; Xanadu, 2026-11-27): the picture
// ripples slowly, as if seen through moving water. Our own drawing, not Squarespace's: smooth noise that drifts along
// "rotation" at "speed" and changes shape at "morphSpeed" bends the picture by "intensity", in blobs sized by "scale",
// rougher as "smoothness" drops, with "shadow" darkening the troughs. The picture is drawn as the page lays it out
// (cover, around its focal point; stretched when it is a photo of a background drawing), in a canvas laid over it; the picture stays underneath and shows whenever the drawing
// can't (no WebGL, picture not readable). Draws only on screen; one still frame while our checks compare pictures; the
// plain picture for visitors who ask for less motion. Matched to the live effect by how much the picture changes over
// 0.3 and 1.5 seconds on Xanadu (speed 50, intensity 10) and The Garret Group (speed 20, intensity 5): speed counts
// twice over (squared), as on the live sites.
const LIQUID_SCRIPT = `<script id="preserve-liquid">(function(){
var L0=[].slice.call(document.querySelectorAll('img[data-pv-liquid]'));
L0.forEach(function(im){if(im.style.visibility==='hidden')im.style.visibility=''});
if(window.__pvNoLiquid||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
var VS='attribute vec2 p;varying vec2 v;void main(){v=p*0.5+0.5;gl_Position=vec4(p,0.,1.);}';
var FS='precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 R,I,F;uniform float t,amp,frq,ang,spd,mor,shd,oct,sd;'+
'float h(vec3 q){q=fract(q*.1031+sd*.013);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}'+
'float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);'+
'return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}'+
'float fb(vec3 x){float a=.5,s=0.,w=0.;for(int k=0;k<4;k++){if(float(k)>=oct)break;s+=a*n(x);w+=a;x=x*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s/w;}'+
'void main(){vec2 u=vec2(v.x,1.-v.y);float ar=R.x/R.y;vec2 d=vec2(cos(ang),-sin(ang));'+
'vec2 q=vec2(u.x*ar,u.y)*frq-d*spd*t;float m=mor*t;'+
'float a=fb(vec3(q,m)),b=fb(vec3(q+vec2(5.2,1.3),m+4.7));vec2 o=(vec2(a,b)-.5)*2.*amp;'+
'vec2 w=(u-.5)*(1.-2.*amp)+.5+o;'+
'float ri=I.x/I.y;vec2 sc=ri>ar?vec2(ar/ri,1.):vec2(1.,ri/ar);vec2 tu=F+(w-F)*sc;tu=clamp(tu,0.,1.);'+
'vec4 c=texture2D(T,tu);c.rgb*=1.-shd*(.5-a);gl_FragColor=c;}';
// The image effect's own model (q: an image block's or section picture's liquid, capture.mjs): written here from what
// the settings do live, not taken from Squarespace. Smooth 3D noise (simplex form, own hash) drifting along rotation+45
// degrees at speed and morphing at morphSpeed, sampled at the picture's coordinates times scale; where it rises past
// 1-smoothness the picture is magnified toward its middle by up to intensity percent, so low smoothness gives a few
// soft lenses wandering over the picture (Xanadu's hero, smoothness 38) and full smoothness a broad swell (its photos
// below); shadow dims the rest a little.
var FS2='precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 R,I,F;uniform float t,amp,frq,ang,spd,mor,shd,oct,sd;'+
'float hh(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}'+
'vec3 gd(vec3 c){float a=hh(c)*6.2831853,z=hh(c+19.19)*2.-1.,r=sqrt(max(0.,1.-z*z));return vec3(r*cos(a),r*sin(a),z);}'+
'float sx(vec3 p){vec3 i=floor(p+dot(p,vec3(1./3.))),x0=p-i+dot(i,vec3(1./6.));vec3 g=step(x0.yzx,x0.xyz),l=1.-g,i1=min(g,l.zxy),i2=max(g,l.zxy);'+
'vec3 x1=x0-i1+1./6.,x2=x0-i2+1./3.,x3=x0-.5;vec4 w=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);w*=w;w*=w;'+
'return 42.*dot(w,vec4(dot(gd(i),x0),dot(gd(i+i1),x1),dot(gd(i+i2),x2),dot(gd(i+1.),x3)));}'+
'void main(){vec2 u=v;float ca=cos(ang),sa=sin(ang),d=spd*t;vec2 dr=vec2(d*ca+d*sa,-d*sa+d*ca);'+
'float z=sx(vec3(u*frq+dr,mor*t)+sd);float e=smoothstep(1.-oct,1.,z)-1.;float k=1.-(e*e*e+1.)*amp;'+
'float s=smoothstep(1.-amp,1.,k)*shd*.5;vec2 w=(u-.5)*k+.5;w.y=1.-w.y;'+
'float ar=R.x/R.y,ri=I.x/I.y;vec2 sc=ri>ar?vec2(ar/ri,1.):vec2(1.,ri/ar);vec2 tu=clamp(F+(w-F)*sc,0.,1.);'+
'vec4 c=texture2D(T,tu);gl_FragColor=vec4(max(c.rgb-s,0.),c.a);}';
var L=L0;if(!L.length)return;
L.forEach(function(im){var c={};try{c=JSON.parse(im.getAttribute('data-pv-liquid'))}catch(e){return}
var src=new Image();src.crossOrigin='anonymous';src.decoding='async';
src.onload=function(){go(im,c,src)};
function load(){src.src=im.currentSrc||im.src}
if(im.complete&&(im.currentSrc||im.src))load();else im.addEventListener('load',load,{once:true});});
function go(im,c,src){
var cv=document.createElement('canvas');cv.setAttribute('aria-hidden','true');cv.setAttribute('data-pv-runtime','');
cv.setAttribute('style','position:absolute;pointer-events:none;display:block;margin:0;padding:0;border:0');
var gl=cv.getContext('webgl',{premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)return;
function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o}
var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,c.q?FS2:FS));gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return;gl.useProgram(pr);
var bf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
var pl=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(pl);gl.vertexAttribPointer(pl,2,gl.FLOAT,false,0,0);
var tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);
var mx=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048,2048),pic=src,k=Math.min(1,mx/Math.max(src.naturalWidth,src.naturalHeight));if(k<1){pic=document.createElement('canvas');pic.width=Math.max(1,Math.floor(src.naturalWidth*k));pic.height=Math.max(1,Math.floor(src.naturalHeight*k));pic.getContext('2d').drawImage(src,0,0,pic.width,pic.height)}try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic)}catch(e){return}if(gl.getError())return;
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
var U={};['T','R','I','F','t','amp','frq','ang','spd','mor','shd','oct','sd'].forEach(function(k){U[k]=gl.getUniformLocation(pr,k)});
function cl(x,a,b){return Math.max(a,Math.min(b,x))}
gl.uniform1i(U.T,0);gl.uniform2f(U.I,src.naturalWidth,src.naturalHeight);gl.uniform2f(U.F,cl(c.fx==null?.5:c.fx,0,1),cl(c.fy==null?.5:c.fy,0,1));
gl.uniform1f(U.amp,cl(c.i||0,0,100)*0.0008);gl.uniform1f(U.frq,1.2+cl(c.s||0,0,20)*0.55);gl.uniform1f(U.ang,(c.r||0)*Math.PI/180);
gl.uniform1f(U.spd,cl(c.v||0,0,100)*cl(c.v||0,0,100)*0.0005);gl.uniform1f(U.mor,cl(c.m||0,0,100)*0.003);gl.uniform1f(U.shd,cl(c.sh||0,0,100)*0.012);
gl.uniform1f(U.oct,1+Math.round((100-cl(c.sm==null?100:c.sm,0,100))/34));gl.uniform1f(U.sd,(c.sd||0)%997);
if(c.q){gl.uniform1f(U.amp,cl(c.i||0,0,100)*0.01);gl.uniform1f(U.frq,cl(c.s||0,0,40));gl.uniform1f(U.ang,(45+(c.r||0))*Math.PI/180);gl.uniform1f(U.spd,cl(c.v||0,0,100)*0.003);gl.uniform1f(U.mor,cl(c.m||0,0,100)*0.006);gl.uniform1f(U.shd,cl(c.sh||0,0,100)*0.01);gl.uniform1f(U.oct,cl(c.sm==null?100:c.sm,1,100)*0.01);gl.uniform1f(U.sd,(c.sd||0)%997)}
var box=im.parentNode;box.insertBefore(cv,im.nextSibling);
var W=0,H=0;function fit(){var a=im.getBoundingClientRect(),cs=getComputedStyle(im);if(cs.objectFit==='fill'&&a.width&&a.height)gl.uniform2f(U.I,a.width,a.height);if(cs.objectFit==='contain'&&a.width&&a.height){var ri=src.naturalWidth/src.naturalHeight,w0=a.width,h0=a.height;if(w0/h0>ri)w0=h0*ri;else h0=w0/ri;var pp=(cs.objectPosition||'50% 50%').split(' '),px=parseFloat(pp[0])/100,py=parseFloat(pp[1]||pp[0])/100;if(!isFinite(px))px=.5;if(!isFinite(py))py=.5;a={left:a.left+(a.width-w0)*px,top:a.top+(a.height-h0)*py,width:w0,height:h0}}
var op=cv.offsetParent,x,y;if(!op||op===document.body&&getComputedStyle(op).position==='static'){x=a.left+scrollX;y=a.top+scrollY}else{var o=op.getBoundingClientRect();x=a.left-o.left-op.clientLeft+op.scrollLeft;y=a.top-o.top-op.clientTop+op.scrollTop}cv.style.left=x+'px';cv.style.top=y+'px';cv.style.width=a.width+'px';cv.style.height=a.height+'px';
cv.style.borderRadius=cs.borderRadius;cv.style.zIndex=cs.zIndex==='auto'?'':cs.zIndex;
var dp=Math.min(window.devicePixelRatio||1,2),w=Math.max(1,Math.round(a.width*dp)),h=Math.max(1,Math.round(a.height*dp));
if(w!==W||h!==H){W=w;H=h;cv.width=w;cv.height=h;gl.viewport(0,0,w,h);gl.uniform2f(U.R,w,h)}}
var t0=performance.now(),on=false,raf=0,shown=false;
function draw(){fit();gl.uniform1f(U.t,window.__pvStill?0:(performance.now()-t0)/1000);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
if(!shown){shown=true;im.style.visibility='hidden'}}
function step(){raf=0;if(!on||document.hidden)return;draw();if(!window.__pvStill)raf=requestAnimationFrame(step)}
draw();
if('IntersectionObserver' in window)new IntersectionObserver(function(es){on=es[es.length-1].isIntersecting;if(on&&!raf)raf=requestAnimationFrame(step)},{rootMargin:'100px'}).observe(box);
else{on=true;raf=requestAnimationFrame(step)}
document.addEventListener('visibilitychange',function(){if(on&&!document.hidden&&!raf)raf=requestAnimationFrame(step)});
addEventListener('resize',function(){if(!on)draw()});
cv.addEventListener('webglcontextlost',function(){on=false;cv.remove();im.style.visibility=''});
}
})();</script>`;

// Squarespace's "refracted circles" and "refracted lines" image effects (capture.mjs mediaBackgrounds, data-pv-refract):
// the picture seen through rings or strips of glass, each ring or strip turned, scaled or shifted a little more than the
// last, and nudged toward the pointer (or along with the scroll) when the site asks for it. Our own drawing, not
// Squarespace's, from the effect's settings as saved in the page. The picture is drawn as the page lays it out (cover,
// around its focal point) in a canvas laid over it; the picture stays underneath and shows whenever the drawing can't
// (no WebGL, picture not readable), and for visitors who ask for less motion (as on the live site). Phones follow the
// scroll instead of a pointer, as on the live site.
const REFRACT_SCRIPT = `<script id="preserve-refract">(function(){
var L=[].slice.call(document.querySelectorAll('img[data-pv-refract]'));
L.forEach(function(im){if(im.style.visibility==='hidden')im.style.visibility=''});
if(!L.length||window.__pvNoRefract||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
var touch=('ontouchstart' in window)||navigator.maxTouchPoints>0;
var VS='attribute vec2 p;varying vec2 v;void main(){v=p*0.5+0.5;gl_Position=vec4(p,0.,1.);}';
var COM='precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 R,I,F,S;uniform float A,B,C,D,E,G,H,J,K,M,N,O;'+
'vec2 turn(vec2 q,float a){float c=cos(a),s=sin(a);return vec2(q.x*c+q.y*s,-q.x*s+q.y*c);}'+
'vec4 pic(vec2 w){w=abs(mod(w+1.,2.)-1.);w.y=1.-w.y;float ar=R.x/R.y,ri=I.x/I.y;vec2 sc=ri>ar?vec2(ar/ri,1.):vec2(1.,ri/ar);return texture2D(T,clamp(F+(w-F)*sc,0.,1.));}';
// Rings: A centre radius, B ring width (device pixels), C last ring, D turn, E/G scale on odd/even rings, H/J taper on
// odd/even rings, K how far the pointer pulls, M/N/O 1 when turn / x / y alternate from ring to ring.
var RINGS=COM+'void main(){vec2 u=v,c=(u-.5)*R;float ar=R.x/R.y;'+
'float k=min(floor(max(0.,length(c)-A)/B),C),odd=mod(k,2.),alt=odd>.5?-1.:1.;'+
'float pr=sin(1.5707963*(k+1.)/(C+1.)),pt=C>0.?sin(1.5707963*k/C):0.;'+
'float rot=pt*D*(M>.5?alt:1.);vec2 fl=vec2(N>.5?alt:1.,O>.5?alt:1.);'+
'float s=odd>.5?G:E,tp=odd>.5?J:H;vec2 q=u-.5;q.x*=ar;q=turn(q,rot);q.x/=ar;'+
'q=(q+S*K*pr)*fl*s*(1.+(1.-pr)*tp)+.5;gl_FragColor=pic(q);}';
// Strips: A strip width (device pixels), B strip count, C turn, D bulge, E scale, G/H offset along x/y, K shift.
var LINES=COM+'void main(){vec2 u=v,c=(u-.5)*R;float ar=R.x/R.y;'+
'float x=turn(c,C).x,k=1.+floor(abs(x)/A),sg=x<0.?-1.:1.;'+
'vec2 mid=(sg*k-sg*.5)*A*vec2(ar,1.)*vec2(G,H)*vec2(cos(C),sin(C));'+
'float e=(k+1.)/B-1.;c+=S*R*K*(e*e*e+1.);c=(c-mid)*(2.-E+k/(B*.5)*D)+mid;gl_FragColor=pic(c/R+.5);}';
L.forEach(function(im){var c={};try{c=JSON.parse(im.getAttribute('data-pv-refract'))}catch(e){return}
var src=new Image();src.crossOrigin='anonymous';src.decoding='async';src.onload=function(){go(im,c,src)};
function load(){src.src=im.currentSrc||im.src}
if(im.complete&&(im.currentSrc||im.src))load();else im.addEventListener('load',load,{once:true});});
function n(v,d){v=+v;return isFinite(v)?v:d}
function go(im,c,src){
var lines=c.type==='refractedLines';
var cv=document.createElement('canvas');cv.setAttribute('aria-hidden','true');cv.setAttribute('data-pv-runtime','');
cv.setAttribute('style','position:absolute;pointer-events:none;display:block;margin:0;padding:0;border:0');
var gl=cv.getContext('webgl',{premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});if(!gl)return;
function sh(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o}
var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,lines?LINES:RINGS));gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return;gl.useProgram(pr);
var bf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,bf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
var pl=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(pl);gl.vertexAttribPointer(pl,2,gl.FLOAT,false,0,0);
var tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);
var mx=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE)||2048,2048),pic=src,k=Math.min(1,mx/Math.max(src.naturalWidth,src.naturalHeight));if(k<1){pic=document.createElement('canvas');pic.width=Math.max(1,Math.floor(src.naturalWidth*k));pic.height=Math.max(1,Math.floor(src.naturalHeight*k));pic.getContext('2d').drawImage(src,0,0,pic.width,pic.height)}try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic)}catch(e){return}if(gl.getError())return;
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
var U={};['T','R','I','F','S','A','B','C','D','E','G','H','J','K','M','N','O'].forEach(function(k){U[k]=gl.getUniformLocation(pr,k)});
gl.uniform1i(U.T,0);gl.uniform2f(U.I,src.naturalWidth,src.naturalHeight);gl.uniform2f(U.F,Math.max(0,Math.min(1,n(c.fx,.5))),Math.max(0,Math.min(1,n(c.fy,.5))));
var box=im.parentNode,sec=im.closest('section')||box;box.insertBefore(cv,im.nextSibling);
var W=0,H=0,dp=1;
function sizes(){if(lines){var ls=Math.max(1,n(c.size,0)*dp),cnt=Math.max(1,Math.ceil(Math.sqrt(W*W+H*H)/ls));
gl.uniform1f(U.A,ls);gl.uniform1f(U.B,cnt);gl.uniform1f(U.C,n(c.rotation,0)*Math.PI/180);gl.uniform1f(U.D,n(c.intensity,0)*.01);gl.uniform1f(U.E,n(c.scale,0)*.01);
gl.uniform1f(U.G,n(c.offsetScaleX,0)*.01);gl.uniform1f(U.H,n(c.offsetScaleY,0)*.01);gl.uniform1f(U.K,n(c.shiftIntensity,0)*.01)}
else{var rs=Math.max(1,n(c.size,0)*dp),off=n(c.centerOffsetSize,0),cr=.5*Math.min(W,H)*off*.01*dp,most=Math.ceil((.5*Math.sqrt(W*W+H*H)-off*dp)/rs);
gl.uniform1f(U.A,cr);gl.uniform1f(U.B,rs);gl.uniform1f(U.C,Math.max(0,c.isLimitRings?Math.min(n(c.numRings,0),most):most));gl.uniform1f(U.D,n(c.rotation,0)*Math.PI/180);
gl.uniform1f(U.E,n(c.scaleOdd,0)*.01);gl.uniform1f(U.G,n(c.scaleEven,0)*.01);gl.uniform1f(U.H,n(c.scaleTaperEven,0)*.01);gl.uniform1f(U.J,n(c.scaleTaperOdd,0)*.01);
gl.uniform1f(U.K,n(c.shiftIntensity,0)*.002);gl.uniform1f(U.M,c.isStepFlipRotation?1:0);gl.uniform1f(U.N,c.isStepFlipX?1:0);gl.uniform1f(U.O,c.isStepFlipY?1:0)}}
function fit(){var a=im.getBoundingClientRect(),cs=getComputedStyle(im);if(cs.objectFit==='contain'&&a.width&&a.height){var ri=src.naturalWidth/src.naturalHeight,w0=a.width,h0=a.height;if(w0/h0>ri)w0=h0*ri;else h0=w0/ri;var pp=(cs.objectPosition||'50% 50%').split(' '),px=parseFloat(pp[0])/100,py=parseFloat(pp[1]||pp[0])/100;if(!isFinite(px))px=.5;if(!isFinite(py))py=.5;a={left:a.left+(a.width-w0)*px,top:a.top+(a.height-h0)*py,width:w0,height:h0}}
var op=cv.offsetParent,x,y;if(!op||op===document.body&&getComputedStyle(op).position==='static'){x=a.left+scrollX;y=a.top+scrollY}else{var o=op.getBoundingClientRect();x=a.left-o.left-op.clientLeft+op.scrollLeft;y=a.top-o.top-op.clientTop+op.scrollTop}cv.style.left=x+'px';cv.style.top=y+'px';cv.style.width=a.width+'px';cv.style.height=a.height+'px';
cv.style.borderRadius=cs.borderRadius;cv.style.zIndex=cs.zIndex==='auto'?'':cs.zIndex;
dp=Math.min(window.devicePixelRatio||1,2);var w=Math.max(1,Math.round(a.width*dp)),h=Math.max(1,Math.round(a.height*dp));
if(w!==W||h!==H){W=w;H=h;cv.width=w;cv.height=h;gl.viewport(0,0,w,h);gl.uniform2f(U.R,w,h);sizes()}}
// The pull: toward the pointer, back to rest 2 seconds after it stops; or, following the scroll, how far the section
// has come through the window. Eased each frame by "shiftSpeed".
var how=c.interactionType==='mouse'&&touch?'scroll':c.interactionType,sp=Math.max(0,n(c.shiftSpeed,0)),S=[0,0],goal=[0,0],tid=0,raf=0,shown=false,first=true;
function draw(){fit();gl.uniform2f(U.S,S[0],S[1]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(!shown){shown=true;im.style.visibility='hidden'}}
function scrollGoal(){var r=sec.getBoundingClientRect(),vh=innerHeight||1;var p=Math.max(0,Math.min(1,(vh-r.top)/(vh+r.height)));goal=[0,p];if(first){S=[0,p];first=false}}
function step(){raf=0;var dx=goal[0]-S[0],dy=goal[1]-S[1];if(window.__pvStill){S=[goal[0],goal[1]];draw();return}
if(how==='scroll'){var r2=Math.abs(dy)<.01?dy:dy*.01*sp;S=[0,S[1]+r2]}else{S=[S[0]+dx*.002*sp,S[1]+dy*.002*sp];if(Math.abs(dx)<1e-4&&Math.abs(dy)<1e-4)S=[goal[0],goal[1]]}
draw();if(S[0]!==goal[0]||S[1]!==goal[1])raf=requestAnimationFrame(step)}
function kick(){if(!raf)raf=requestAnimationFrame(step)}
if(how==='mouse'){sec.addEventListener('mousemove',function(e){var r=sec.getBoundingClientRect();goal=[-2*(e.clientX-r.left)/r.width+1,2*(e.clientY-r.top)/r.height-1];clearTimeout(tid);tid=setTimeout(function(){goal=[0,0];kick()},2000);kick()});
sec.addEventListener('mouseleave',function(){clearTimeout(tid);tid=setTimeout(function(){goal=[0,0];kick()},2000)})}
else if(how==='scroll'){scrollGoal();addEventListener('scroll',function(){scrollGoal();kick()},{passive:true})}
draw();
addEventListener('resize',function(){draw()});
cv.addEventListener('webglcontextlost',function(){cv.remove();im.style.visibility=''});
}
})();</script>`;

// Video blocks that embed a Vimeo or YouTube video (Squarespace's click-to-play wrapper; gap list, Clean Energy Bridge
// 2026-12-03): the still and play button show as captured; a tap or Enter on the block puts the provider's own player
// over it and starts the video, with sound and controls, as on the live site. Same rule as background videos (Jeremy
// 2026-11-17): the video plays from the provider and is never saved, and the still stays if it is taken down. The
// player only loads when asked for, so the first screen stays fast. Not while our checks compare pictures, and not in a
// sealed page (the provider's player can't start there; the viewer serves pages with data-pv-embed unsealed).
export function embedVideoId(html) {
  const u = (/<iframe[^>]*\ssrc=["']([^"']+)/i.exec(html || '') || [])[1] || '';
  let m;
  if ((m = /player\.vimeo\.com\/video\/(\d+)/i.exec(u))) { const h = (/[?&]h=([0-9a-f]+)/i.exec(u) || [])[1]; return { p: 'vimeo', id: m[1], ...(h ? { h } : {}) }; }
  if ((m = /youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/i.exec(u))) return { p: 'youtube', id: m[1] };
  // Bunny Stream's player (iframe.mediadelivery.net/embed/<library>/<video>): Diane Hill's film beside her hero text
  // plays by itself on the live page and was a still in the copy (Shopify working set, 2026-12-22). Not Squarespace
  // until a site check there. PRESERVE_OFF=embedBunny
  if (otherPlatform() && !ruleOff('embedBunny') && (m = /iframe\.mediadelivery\.net\/embed\/(\d+)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/i.exec(u))) return { p: 'bunny', id: m[2], lib: m[1] };
  // Wistia's player pasted in as a frame (fast.wistia.net/embed/iframe/<id>): Jane Street's hero film. Its still was a
  // photo of the frame in our copy's server, which showed the copy's own page shrunk into the hero instead of the film
  // (custom-built sites, held-back set, 2026-12-25). Other platforms only. PRESERVE_OFF=embedWistiaFrame
  if (otherPlatform() && !ruleOff('embedWistiaFrame') && (m = /fast\.wistia\.(?:net|com)\/embed\/iframe\/([0-9a-z]{6,16})/i.exec(u))) return { p: 'wistia', id: m[1] };
  return null;
}
// A film that a press opens in a window of its own (a lightbox the page's code adds, with the provider's player in a
// frame inside): the recorded window used to come back empty and dark, its frame dropped with the other frames no one
// can see at rest (spot check 2, 2026-12-16, gap row 239). The frame's place is kept as a box that starts the
// provider's player by itself once the window shows it, and lets go of it when the window closes. Only frames inside
// something a recorded press adds to the page.
export function openedFilms($) {
  let D; try { D = JSON.parse($('#preserve-acts-data').html() || '[]'); } catch { return 0; }
  const added = new Set(); for (const d of D) for (const id of d.add || []) added.add(String(id));
  if (!added.size) return 0;
  let n = 0;
  $('iframe').each((_, el) => {
    const f = $(el);
    if (f.closest('[data-pv-embed]').length || !(added.has(String(f.attr('data-pv-at'))) || f.parents('[data-pv-at]').toArray().some((a) => added.has($(a).attr('data-pv-at'))))) return;
    const v = embedVideoId(`<iframe src="${(f.attr('src') || f.attr('data-src') || '').replace(/"/g, '')}">`); if (!v) return;
    const box = $('<div></div>').attr('data-pv-embed', JSON.stringify(v)).attr('data-pv-embed-auto', '').attr('style', 'position:relative;width:100%;height:100%;background:#000');
    for (const a of ['class', 'data-pv-at', 'id']) if (f.attr(a) != null) box.attr(a, f.attr(a));
    // Until its player starts the box is empty, and a theme may hide every empty box (div:empty{display:none}, as
    // Shopify's Dawn themes do): it was never seen, so the player never started and Hikeep's film window opened empty on
    // the phone (2026-12-29). The box says for itself that it shows, and says so again to the script that opens it.
    // Other platforms only. PRESERVE_OFF=filmBoxShown
    if (otherPlatform() && !ruleOff('filmBoxShown')) { box.attr('style', box.attr('style') + ';display:block'); if (added.has(String(f.attr('data-pv-at')))) box.attr('data-pv-hide', 'block'); }
    f.replaceWith(box); n++;
  });
  return n;
}
// A Wistia frame's film settings, read from its page as the capture saved it ("autoPlay":"true", "muted":"true",
// "endVideoBehavior":"loop", "silentAutoPlay"): keys lowercased, values true when "true".
export function wistiaSettings(siteDir, url) {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8'));
    const u = /\/x\/[\w.-]+\//.test(url) && !/^https?:/.test(url) ? 'https://' + url.replace(/^.*?\/x\//, '') : url.replace(/^\/\//, 'https://');
    const e = m[u] || m[u.split('?')[0]]; if (!e || !e.file) return null;
    const t = fs.readFileSync(path.join(siteDir, 'raw', e.file), 'utf8'), o = {};
    for (const k of ['autoPlay', 'muted', 'silentAutoPlay']) { const v = (new RegExp(`"${k}":"?(true|false|allow)`).exec(t) || [])[1]; if (v) o[k.toLowerCase()] = v === 'true' || v === 'allow'; }
    if (/"endVideoBehavior":"loop"/.test(t)) o.loop = true;
    return o;
  } catch { return null; }
}
// A Vimeo or YouTube player the owner pasted in as code (an embed block, a code block: Minnie Bird's franchise film,
// 2026-12-21) was saved as a still with nothing behind it. Its box now starts the provider's player like a video block:
// on a tap, or by itself once in view when the site's own address had it start by itself without sound (autoplay and
// muted), muted and looping as the address asked. The still stays until the player draws over it.
export function embedFilms($, { settings = () => null } = {}) {
  let n = 0;
  $('iframe').each((_, el) => {
    const f = $(el), box = f.parent();
    if (!box.length || box.is('body') || f.closest('[data-pv-embed],[data-pv-bgvideo]').length) return;
    const src = (f.attr('src') || f.attr('data-src') || '').replace(/&amp;/g, '&');
    const v = embedVideoId(`<iframe src="${src.replace(/"/g, '')}">`); if (!v) return;
    // A Wistia frame keeps its film's settings in its own page (saved by the capture), not in its address.
    const own = v.p === 'wistia' ? settings(src) || {} : {};
    const on = (k) => new RegExp(`[?&]${k}=(1|true)(&|$)`, 'i').test(src) || own[k.toLowerCase()] === true;
    const auto = on('autoplay') && (on('muted') || on('mute') || on('background') || own.silentautoplay === true);
    const t = (f.attr('title') || '').slice(0, 120);
    box.attr('data-pv-embed', JSON.stringify({ ...v, ...(t ? { t } : {}), ...(auto ? { m: 1, ...(on('loop') || on('background') || own.loop ? { l: 1 } : {}) } : {}) }));
    if (auto) box.attr('data-pv-embed-auto', '');
    n++;
  });
  return n;
}
// A Wistia player (a box with "wistia_embed wistia_async_<id>" that Wistia's script fills): it is no frame, so the copy
// kept its first picture and big play button, and a press did nothing (Guardian Direct's ten stories, custom-built
// sites, round 4, 2026-12-23). Its box now starts Wistia's own player in a frame, like the films above: on a press, or
// by itself once in view when the box asks for a silent start (autoPlay=true with muted=true or silentAutoPlay).
// Other platforms only. PRESERVE_OFF=embedWistia
export function wistiaFilms($) {
  if (!otherPlatform() || ruleOff('embedWistia')) return 0;
  let n = 0;
  $('.wistia_embed').each((_, el) => {
    const box = $(el), cls = box.attr('class') || '';
    if (box.closest('[data-pv-embed],[data-pv-bgvideo]').length) return;
    const id = (/(?:^|\s)wistia_async_([0-9a-z]{6,16})(?:\s|$)/.exec(cls) || [])[1]; if (!id) return;
    const on = (k) => new RegExp(`(?:^|\\s)${k}=true(?:\\s|$)`).test(cls);
    const auto = on('autoPlay') && (on('muted') || /(?:^|\s)silentAutoPlay=(true|allow)(?:\s|$)/.test(cls));
    const l = /(?:^|\s)endVideoBehavior=loop(?:\s|$)/.test(cls);
    box.attr('data-pv-embed', JSON.stringify({ p: 'wistia', id, ...(auto ? { m: 1, ...(l ? { l: 1 } : {}) } : {}) }));
    if (auto) box.attr('data-pv-embed-auto', '');
    n++;
  });
  return n;
}
// A play button the site laid over its film (Guardian Direct's posterShield, a textless "Play video: …" button over its
// Wistia box, 2026-12-23): a press lands on that button, outside the film's box, so the stand-in never started. A
// textless button or role=button labelled play/video/film/watch, beside the box within four levels and holding no
// film of its own, is tied to the box (data-pv-embed-go). Other platforms only. PRESERVE_OFF=embedCover
export function embedCovers($) {
  if (!otherPlatform() || ruleOff('embedCover')) return 0;
  let n = 0, k = 0;
  $('[data-pv-embed]:not([data-pv-embed-auto])').each((_, el) => {
    const box = $(el); let up = box, hit = null;
    for (let i = 0; i < 4 && !hit; i++) {
      up = up.parent(); if (!up.length || up.is('body')) break;
      up.find('button,[role="button"]').each((_, c) => {
        if (hit) return; const b = $(c);
        if (b.closest('[data-pv-embed]').length || b.find('[data-pv-embed]').length || b.closest('a[href]').length) return;
        if (b.text().replace(/\s+/g, '')) return;
        const say = `${b.attr('aria-label') || ''} ${b.attr('title') || ''} ${b.attr('class') || ''}`;
        if (/play|video|film|watch|poster/i.test(say)) hit = b;
      });
    }
    if (!hit || hit.attr('data-pv-embed-go')) return;
    const key = box.attr('data-pv-embed-key') || `e${k++}`; box.attr('data-pv-embed-key', key); hit.attr('data-pv-embed-go', key); n++;
  });
  return n;
}
// A film's own play / pause button (Altos Labs' hero "Play / Pause video", 2026-12-25): capture leaves it unpressed
// (interact.mjs filmControls), so in the copy it did nothing and the film could not be stopped. A button or
// role=button, not a link, saying play or pause in under 40 letters, with a film within five parts of it (not across a
// recorded slideshow), is tied to that film (data-pv-ftog / data-pv-fkey); a press in the copy starts or stops it.
// Its two pictures keep step with the film: a button that holds a "play" and a "pause" picture and shows one of them
// was saved before the film had started, and the copy said "play" over a running film (Sharge, 2026-12-27).
// Other platforms only. PRESERVE_OFF=filmToggles
export function filmToggles($) {
  if (!otherPlatform() || ruleOff('filmToggles') || !$('video').length) return 0;
  let n = 0;
  $('button,[role="button"]').each((_, el) => {
    const b = $(el);
    if (b.attr('data-pv-ftog') || b.is('[data-pv-vplay],[data-pv-at],[data-pv-film-b]') || b.closest('a[href]').length || b.attr('data-pv-embed-go') || b.find('video').length) return;
    const say = `${b.attr('aria-label') || ''} ${b.attr('title') || ''} ${b.text()}`.replace(/\s+/g, ' ').trim();
    if (!(say.length < 40 && /\b(play|pause)\b/i.test(say))) return;
    let film = null;
    for (let up = b.parent(), k = 0; up.length && !up.is('body') && k < 5 && !film; up = up.parent(), k++) {
      if (up.is('[data-pv-gal]')) break;
      const v = up.find('video').first(); if (v.length) film = v;
    }
    if (!film) return;
    const key = film.attr('data-pv-fkey') || `f${n}`; film.attr('data-pv-fkey', key); b.attr('data-pv-ftog', key); n++;
  });
  return n;
}
export const FTOG_SCRIPT = `<script id="preserve-ftog">(function(){
if(window.__pvStill)return;
function hit(e){var t=e.target&&e.target.closest?e.target.closest('[data-pv-ftog]'):null;if(!t)return;
var v=document.querySelector('video[data-pv-fkey="'+t.getAttribute('data-pv-ftog')+'"]');if(!v)return;
e.preventDefault();e.stopImmediatePropagation();
if(v.paused){v.__pvHeld=0;var p=v.play();if(p&&p.catch)p.catch(function(){})}else{v.__pvHeld=1;v.pause()}
t.setAttribute('aria-pressed',v.paused?'true':'false')}
document.addEventListener('click',hit,true);
[].forEach.call(document.querySelectorAll('[data-pv-ftog]'),function(b){var v=document.querySelector('video[data-pv-fkey="'+b.getAttribute('data-pv-ftog')+'"]');if(!v)return;
var K=[].slice.call(b.querySelectorAll('svg,i,img,span')).filter(function(e){return !e.querySelector('svg,i,img,span')}),n=function(e){return e.getAttribute('class')||''},f=function(re,no){return K.filter(function(e){return re.test(n(e))&&!no.test(n(e))})},P=f(/play/i,/pause/i),Q=f(/pause/i,/play/i);if(P.length!==1||Q.length!==1)return;
P=P[0];Q=Q[0];var dp=getComputedStyle(P).display,dq=getComputedStyle(Q).display;if((dp==='none')===(dq==='none'))return;var d=dp==='none'?dq:dp;
function sync(){var go=!v.paused;Q.style.setProperty('display',go?d:'none','important');P.style.setProperty('display',go?'none':d,'important')}
sync();['play','playing','pause'].forEach(function(t){v.addEventListener(t,sync)})});
})();</script>`;

// A part that plays a timed entrance where the page reaches it, and plays it back when the page goes up again, has
// both records: the entrance (data-pv-reveal, its frames in time) and a sampled record tied to the scroll
// (data-pv-scroll), since it came back the same way going up. The scroll walk saw it change across one of its steps only
// (a few hundred px), so the record is a slope over that one step, starting at the step's top: in the copy the part ran
// early and with the scroll, not as a timed move once there. Drinkzello's 21 line masks (a GSAP trigger that plays
// back) slid open as the line reached the middle of the phone screen, not its upper third, and the check found no
// entrance where the live page has one (Webflow thread, 2026-12-26). Where the scroll record changes across one step
// alone (or two side by side: a step that caught the move's last moment), the entrance is kept and the scroll record
// dropped. Other platforms only. PRESERVE_OFF=revealOverStep. -> how many parts.
export function revealOverStep($) {
  if (!otherPlatform() || ruleOff('revealOverStep')) return 0;
  let n = 0;
  $('[data-pv-reveal][data-pv-scroll]').each((_, el) => {
    const e = $(el); let pts; try { pts = JSON.parse(e.attr('data-pv-scroll')); } catch { return; }
    if (!Array.isArray(pts) || pts.length < 2) return;
    const key = (p) => JSON.stringify(p.slice(1));
    const ch = []; for (let i = 1; i < pts.length; i++) if (key(pts[i]) !== key(pts[i - 1])) ch.push(i);
    if (!ch.length || ch.length > 2 || (ch.length === 2 && ch[1] !== ch[0] + 1)) return;
    if (e.attr('data-pv-scroll-clip') || e.attr('data-pv-scroll-h')) return;
    e.removeAttr('data-pv-scroll data-pv-scroll-s data-pv-scroll-w data-pv-scroll-hu data-pv-scroll-pc data-pv-scroll-a data-pv-scroll-vis');
    n++;
  });
  return n;
}

// A play button whose film is a player the copy does not start (an Instagram post in a gallery, for one) did nothing and
// said nothing when pressed, while live opens the player there (four Squarespace sites, 2026-12-29). It now brings up the
// same note a link to elsewhere does: the press is handed to a link nobody sees, so the words are the viewer's own.
// PRESERVE_OFF=otherPlayerNote
export function otherPlayer($, el) {
  // One whose own press was recorded is left to that. (A recorded change's mark on a box around it says nothing about it:
  // the phone page's body carries one wherever the menu was opened, and there no play button spoke, 2026-12-29.)
  const recorded = (e) => { let D; try { D = JSON.parse($('#preserve-acts-data').html() || '[]'); } catch { return false; }
    return D.some((d) => d.k === 'c' && (d.t || []).some((id) => { const t = $(`[data-pv-at="${id}"]`); return t.is(e) || t.closest(e).length || t.has(e[0]).length; })); };
  const e = $(el), src = (/<iframe\b[^>]*\ssrc=["']((?:https?:)?\/\/[^"']+)/i.exec(e.attr('data-html') || '') || [])[1];
  if (!src || ruleOff('otherPlayerNote') || e.closest('a[href],[data-pv-lightbox-btn]').length || e.find('iframe,video').length || recorded(e)) return false;
  e.attr('data-pv-embed-none', ''); return true;
}
export const NO_PLAYER_SCRIPT = `<script id="preserve-no-player">(function(){
function go(e){if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;var b=e.target&&e.target.closest&&e.target.closest('[data-pv-embed-none]');if(!b||e.target.closest('a[href]'))return;e.preventDefault();e.stopPropagation();
var a=document.createElement('a');a.href='https://player.invalid/';a.style.display='none';a.addEventListener('click',function(x){x.preventDefault()});document.body.appendChild(a);a.click();a.remove()}
document.addEventListener('click',go,true);document.addEventListener('keydown',go,true)})();</script>`;
export const EMBED_SCRIPT = `<script id="preserve-embed">(function(){
if(window.__pvStill||self.origin==='null')return;
function start(box,hand){if(box.__pv)return;var c;try{c=JSON.parse(box.getAttribute('data-pv-embed'))}catch(e){return}
if(!c||!/^[0-9A-Za-z_-]+$/.test(c.id||''))return;box.__pv=1;var f=document.createElement('iframe');
if(c.p==='bunny'){if(!/^\\d+$/.test(c.lib||''))return;f.src='https:/'+'/iframe.mediadelivery.net/embed/'+c.lib+'/'+c.id+'?autoplay=true&preload=true&responsive=true'+(c.m?'&muted=true':'')+(c.l?'&loop=true':'')}else if(c.p==='wistia'){f.src='https:/'+'/fast.wistia.net/embed/iframe/'+c.id+'?autoPlay=true&playsinline=true'+(c.m?'&muted=true&silentAutoPlay=allow':'')+(c.l?'&endVideoBehavior=loop':'')}else{
f.src=c.p==='youtube'?'https:/'+'/www.youtube-nocookie.com/embed/'+c.id+'?autoplay=1&playsinline=1&rel=0'
:'https:/'+'/player.vimeo.com/video/'+c.id+'?autoplay=1&dnt=1'+(c.h&&/^[0-9a-f]+$/.test(c.h)?'&h='+c.h:'');
if(c.m)f.src+=c.p==='youtube'?'&mute=1':'&muted=1';if(c.l)f.src+=c.p==='youtube'?'&loop=1&playlist='+c.id:'&loop=1'}
f.setAttribute('allow','autoplay; fullscreen; picture-in-picture; encrypted-media');f.setAttribute('allowfullscreen','');f.setAttribute('data-pv-runtime','');f.title=c.t||'Video';
f.setAttribute('style','position:absolute;left:0;top:0;width:100%;height:100%;border:0;z-index:2');
if(getComputedStyle(box).position==='static')box.style.position='relative';box.appendChild(f);if(hand&&f.focus)f.focus()}
function hit(e){var t=e.target&&e.target.closest?e.target:null,b=t&&t.closest('[data-pv-embed]:not([data-pv-embed-auto])'),g=!b&&t&&t.closest('[data-pv-embed-go]');if(g){b=document.querySelector('[data-pv-embed-key="'+g.getAttribute('data-pv-embed-go')+'"]:not([data-pv-embed-auto])');if(b){g.style.setProperty('pointer-events','none','important');g.style.setProperty('opacity','0','important')}}if(!b)return;e.preventDefault();e.stopPropagation();start(b,1)}
document.addEventListener('click',hit,true);
if(window.IntersectionObserver){var io=new IntersectionObserver(function(l){l.forEach(function(x){var b=x.target;if(x.isIntersecting)start(b);else if(b.__pv){var f=b.querySelector('iframe[data-pv-runtime]');if(f)f.remove();b.__pv=0}})});
[].forEach.call(document.querySelectorAll('[data-pv-embed-auto]'),function(b){io.observe(b)})}
document.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' ')hit(e)},true);
})();</script>`;

// Background videos hosted on Vimeo or YouTube (capture.mjs mediaBackgrounds, data-pv-bgvideo; Jeremy 2026-11-17): the
// still from the video shows first; once the page has loaded, the provider's own background player (muted, looping, no
// controls) goes in over it, sized to cover the section as live, and fades in only when it reports that it is playing.
// A video taken down, or a player that can't start, leaves the still. (Addresses are split so the build's address
// rewriting leaves them alone.) Not while our checks compare pictures (they
// allow no outside requests), not in a sealed page (the provider's player can't start there: the still stays), and not
// for visitors who ask for less motion.
const BGVIDEO_SCRIPT = `<script id="preserve-bgvideo">(function(){
if(window.__pvStill||self.origin==='null'||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
function go(){[].slice.call(document.querySelectorAll('[data-pv-bgvideo]')).forEach(function(box){var c;try{c=JSON.parse(box.getAttribute('data-pv-bgvideo'))}catch(e){return}
if(!c||!/^[0-9A-Za-z_-]+$/.test(c.id||''))return;var ar=c.ar>0?c.ar:16/9,yt=c.p==='youtube',f=document.createElement('iframe');
f.src=yt?'https:/'+'/www.youtube-nocookie.com/embed/'+c.id+'?autoplay=1&mute=1&loop=1&playlist='+c.id+'&controls=0&playsinline=1&rel=0&disablekb=1&iv_load_policy=3&enablejsapi=1'
:'https:/'+'/player.vimeo.com/video/'+c.id+'?background=1&autoplay=1&loop=1&muted=1&autopause=0&dnt=1'+(c.h&&/^[0-9a-f]+$/.test(c.h)?'&h='+c.h:'');
f.setAttribute('allow','autoplay; encrypted-media; picture-in-picture');f.setAttribute('data-pv-runtime','');f.setAttribute('tabindex','-1');f.setAttribute('aria-hidden','true');f.title='';
f.setAttribute('style','position:absolute;border:0;pointer-events:none;opacity:0;transition:opacity .8s ease;max-width:none');
box.style.overflow='hidden';if(getComputedStyle(box).position==='static')box.style.position='relative';
function fit(){var W=box.clientWidth,H=box.clientHeight,w=W,h=W/ar;if(h<H){h=H;w=H*ar}f.style.width=w+'px';f.style.height=h+'px';f.style.left=((W-w)/2)+'px';f.style.top=((H-h)/2)+'px'}
fit();addEventListener('resize',fit);
function shown(){f.style.opacity='1'}
addEventListener('message',function(e){if(e.source!==f.contentWindow)return;var d=e.data;if(typeof d==='string'){try{d=JSON.parse(d)}catch(x){return}}if(!d)return;
if(yt){var s=d.info&&d.info.playerState;if(d.event==='onStateChange'?d.info===1:s===1)shown();return}
if(d.event==='ready'){['play','playProgress','timeupdate'].forEach(function(v){f.contentWindow.postMessage(JSON.stringify({method:'addEventListener',value:v}),'*')})}
if(d.event==='play'||d.event==='playProgress'||d.event==='timeupdate')shown()});
if(yt)f.addEventListener('load',function(){var n=0,t=setInterval(function(){if(++n>20||f.style.opacity==='1')return clearInterval(t);f.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*')},500)});
box.appendChild(f)})}
if(document.readyState==='complete')setTimeout(go,300);else addEventListener('load',function(){setTimeout(go,300)});
})();</script>`;

// Content the template fades or slides in the first time it comes into view (capture.mjs scrollReveals, data-pv-reveal:
// Caylon Hackwith's project pictures, La Playa's gallery tiles). Each one holds the animation the browser ran on the live
// page (keyframes, length, curve, delay) and how far up the screen its top was when it started, as a share of the window
// (its top as laid out, before the start pose shifts it);
// it waits at its first frame until it gets there, then plays exactly that and hands back to its own styles. One that
// starts above that line plays at once, as live. At rest while our checks compare pictures (and while our own stylesheet
// is worked out from the page) and for visitors who ask for less motion.
// An opening animation (f below 0) is left out where the part, as the copy opens, is held unseen by its own styles:
// something else of ours brings it in then (the stand-in for Squarespace's site-wide entrances, MOTION_SCRIPT), and
// played over that, the record showed the first screen at once and then made it jump (Minaa B, 2026-12-12). Where
// such a part stands shown all the same (the next paragraph's case), the record is its only entrance and plays.
// Unseen is judged for every part before any record is set waiting: a part inside one that has an entrance of its
// own (a section that fades in, its heading and form then sliding in one after the other) would otherwise find the
// section already held at its first frame by us, count as unseen by its own styles, and never play: the newsletter
// section at the foot of Tenn Travel's page faded in with its words simply there (Shopify round 4, 2026-12-22).
// Where a rule marked "!important" holds a property the entrance animates (a template's own "shown" rule, carried into
// our stylesheet: Squarespace's site-wide fade-in sets opacity that way, so the first screen of such copies opened
// with everything already there; Ryan Matthew Cohn, 2026-12-12), a browser animation cannot move it. Such a property
// is found by running the animation to its end and seeing nothing change; it is then written on the part itself each
// frame, read from the same animation playing on a hidden stand-in of the part's size, and taken off again at the end.
// A part the scroll player also moves (SCROLL_FX_SCRIPT writes its look on the part itself, which no browser animation
// can move) is driven the same way; at the end the scroll player is asked to paint again, so a visitor who scrolled
// while the opening played finds the part where the scroll puts it.
// Where a part stands is read as the capture read it: its place as laid out plus the shift of whatever holds it (a
// photo wall that moves each tile to its place with a transform; The Babe, 2026-12-15).
const REVEAL_SCRIPT = `<script id="preserve-reveal">(function(){
if(window.__pvStill||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
function unseen(e){for(var o=1,i=0;e&&e.nodeType===1&&i<8;e=e.parentElement,i++){var s=getComputedStyle(e);if(s.visibility==='hidden')return true;o*=+s.opacity;if(o<.05)return true}return false}
var L=[],Q=[];[].forEach.call(document.querySelectorAll('[data-pv-reveal]'),function(el){var c;try{c=JSON.parse(el.getAttribute('data-pv-reveal'))}catch(e){return}if(!el.animate||!c||!c.a)return;
if(c.f<0&&unseen(el))return;Q.push([el,c])});
Q.forEach(function(q){var el=q[0],c=q[1];
var as=[],sp=[];c.a.forEach(function(x){try{var o={duration:x.d,delay:(x.dl||0)+(c.st||0),easing:x.e||'linear',iterations:x.n||1,direction:x.dir||'normal',fill:'both'};if(x.pe)o.pseudoElement=x.pe;var a=el.animate(x.k,o);a.pause();as.push(a);sp.push(x.pe?null:[x.k,o])}catch(e){}});
if(as.length)L.push({el:el,f:+c.f||0,as:as,sp:sp})});
if(!L.length)return;
function kb(p){return p.replace(/[A-Z]/g,function(m){return'-'+m.toLowerCase()})}
function held(o){var cs=getComputedStyle(o.el),H=[];o.as.forEach(function(a,i){var s=o.sp[i];if(!s)return;var k=s[0],f0=k[0],f1=k[k.length-1],t=a.effect.getComputedTiming(),v0={},p;
for(p in f0)if(p!=='offset'&&p!=='easing'&&p!=='composite'&&f1[p]!=null&&String(f0[p])!==String(f1[p]))v0[p]=cs[p];
try{a.currentTime=(t.delay||0)+(+t.duration||0)*(t.iterations||1)+1}catch(e){return}
for(p in v0)if(cs[p]===v0[p]&&H.indexOf(p)<0)H.push(p);a.currentTime=0});return H}
function drive(o,H){var el=o.el,pr=document.createElement('i'),was={};pr.style.cssText='position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;width:'+(el.offsetWidth||0)+'px;height:'+(el.offsetHeight||0)+'px';
document.body.appendChild(pr);var pa=[];o.sp.forEach(function(s){if(s)try{pa.push(pr.animate(s[0],s[1]))}catch(e){}});var cp=getComputedStyle(pr);
H.forEach(function(p){was[p]=[el.style.getPropertyValue(kb(p)),el.style.getPropertyPriority(kb(p))]});
(function f(){H.forEach(function(p){el.style.setProperty(kb(p),cp[p],'important')});
if(pa.every(function(a){return a.playState==='finished'})){H.forEach(function(p){if(was[p][0])el.style.setProperty(kb(p),was[p][0],was[p][1]);else el.style.removeProperty(kb(p))});pr.remove();if(el.hasAttribute('data-pv-scroll'))try{dispatchEvent(new Event('scroll'))}catch(e){}return}
requestAnimationFrame(f)})()}
function go(o){o.done=true;var H=[];try{H=held(o)}catch(e){}if(H.length)drive(o,H);
var n=o.as.length;o.as.forEach(function(a){a.onfinish=function(){if(--n<=0)o.as.forEach(function(b){b.cancel()})};a.play()})}
function mv(e){if(e.__pvMv)return e.__pvMv;var l=[];for(var n=e.parentElement;n&&n!==document.body;n=n.parentElement){if(n.hasAttribute('data-pv-reveal'))continue;var c=getComputedStyle(n);if(c.transform!=='none'||(c.translate&&c.translate!=='none'))l.push(n)}return e.__pvMv=l}
function sh(e){var y=0;mv(e).forEach(function(n){var c=getComputedStyle(n);if(c.transform!=='none')try{y+=new DOMMatrix(c.transform).f}catch(x){}if(c.translate&&c.translate!=='none')y+=parseFloat(c.translate.split(' ')[1])||0});return y}
function top(e){if(!('offsetTop' in e))return e.getBoundingClientRect().top;var y=sh(e);while(e){y+=e.offsetTop;e=e.offsetParent}return y-scrollY}
function upd(){var vh=innerHeight;L.forEach(function(o){if(!o.done&&top(o.el)<vh*(1-o.f))go(o)})}
var q=0;addEventListener('scroll',function(){if(!q){q=1;requestAnimationFrame(function(){q=0;upd()})}},{passive:true});addEventListener('resize',function(){L.forEach(function(o){o.el.__pvMv=0});upd()});upd();
})();</script>`;

// Squarespace block animations that play as the block comes into view (capture.mjs markBlockAppears, data-pv-appear):
// the block starts from the saved start state (turn, size, move, fade) and comes to rest. "Scrolls" ones follow the
// scroll between the two points Squarespace names (the block's entry onto the screen, or how far it has crossed it) and
// never go back, as live; the rest play over their duration once the block reaches the trigger line. At rest while our
// checks compare pictures and for visitors who ask for less motion.
const APPEAR_SCRIPT = `<script id="preserve-appear">(function(){
if(window.__pvStill||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
function num(v,i){return parseFloat(String(v||'').split(' ')[i]||String(v||'').split(' ')[0])}
var L=[].slice.call(document.querySelectorAll('[data-pv-appear]')).map(function(el){var c={};try{c=JSON.parse(el.getAttribute('data-pv-appear'))}catch(e){}
var cs=getComputedStyle(el),s0=cs.getPropertyValue('--pv-as').trim(),t0=cs.getPropertyValue('--pv-at').trim().split(/ +/);
var o={el:el,c:c,p:0,done:false,r:parseFloat(cs.getPropertyValue('--pv-ar'))||0,sx:num(s0,0),sy:num(s0,1),tx:t0[0]||'0px',ty:t0[1]||t0[0]||'0px',op:parseFloat(cs.getPropertyValue('--pv-ao'))};
if(isNaN(o.sx))o.sx=1;if(isNaN(o.sy))o.sy=o.sx;if(isNaN(o.op))o.op=1;el.style.transformOrigin=cs.getPropertyValue('--pv-aog').trim()||cs.getPropertyValue('--pv-hog').trim()||'50% 50%';
if(el.hasAttribute('data-pv-rest')){var rs=cs.getPropertyValue('--pv-rs').trim();o.rest={r:parseFloat(cs.getPropertyValue('--pv-rr'))||0,sx:num(rs,0),sy:num(rs,1),tx:cs.getPropertyValue('--pv-rtx').trim()||'0px',ty:cs.getPropertyValue('--pv-rty').trim()||'0px',op:parseFloat(cs.getPropertyValue('--pv-ro'))};
['sx','sy','op'].forEach(function(k){if(isNaN(o.rest[k]))o.rest[k]=1})}set(o,0);return o});
if(!L.length)return;
function mix(a,b,p){return a+(b-a)*p}
function len(v,p){var m=/^(-?[0-9.]+)([a-z%]*)$/.exec(v);if(!m)return '0px';return (parseFloat(m[1])*(1-p)).toFixed(3)+(m[2]||'px')}
function set(o,p){var e=o.el.style,R=o.rest;if(R){e.rotate=(R.r+o.r*(1-p)).toFixed(3)+'deg';e.scale=Math.max(1e-6,R.sx*mix(o.sx,1,p)).toFixed(5)+' '+Math.max(1e-6,R.sy*mix(o.sy,1,p)).toFixed(5);
e.translate='calc('+R.tx+' + '+len(o.tx,p)+') calc('+R.ty+' + '+len(o.ty,p)+')';e.setProperty('opacity',String(R.op*mix(o.op,1,p)),'important');return}
e.rotate=(o.r*(1-p)).toFixed(3)+'deg';e.scale=Math.max(1e-6,mix(o.sx,1,p)).toFixed(5)+' '+Math.max(1e-6,mix(o.sy,1,p)).toFixed(5);
e.translate=len(o.tx,p)+' '+len(o.ty,p);e.opacity=String(mix(o.op,1,p))}
function at(q,vh,h){var m=q&&q[0],v=q?q[1]:0;if(m==='cover')return v*(vh+h);if(m==='contain')return Math.min(h,vh)+v*Math.abs(vh-h);if(m==='exit')return Math.max(h,vh)+v*Math.min(h,vh);return v*Math.min(h,vh)}
// The owner's curve along the way (capture.mjs markBlockAppears: tc), worked out by the browser itself; copies made
// before the curve was kept use our old ease-out.
var EZ=document.createElement('i');function curve(c){if(!c.tc||!EZ.animate)return function(p){return 1-Math.pow(1-p,3)};var a;try{a=EZ.animate([{opacity:0},{opacity:1}],{duration:1000,easing:c.tc,fill:'both'});a.pause()}catch(e){return function(p){return 1-Math.pow(1-p,3)}}
return function(p){a.currentTime=p*1000;return a.effect.getComputedTiming().progress}}
L.forEach(function(o){o.ease=curve(o.c)});
function upd(){var vh=innerHeight;L.forEach(function(o){if(o.done)return;var el=o.el,c=o.c,b=(el.parentElement||el).getBoundingClientRect(),h=el.offsetHeight||b.height;
var r=el.getBoundingClientRect(),top=r.top+r.height/2-h/2,gone=vh-top;
if(c.s){var a=at(c.rs,vh,h),z=at(c.re,vh,h),p=z>a?(gone-a)/(z-a):(gone>=a?1:0);p=Math.min(1,Math.max(0,p));if(p>o.p){o.p=p;set(o,o.ease(p))}if(p>=1)o.done=true;return}
var line=c.ap==='top'?0:c.ap==='bottom'?vh:vh/2;if(top<line||top+h<vh){o.done=true;var e=o.el.style;var tc=c.tc||'ease',fc=c.fc||tc,sc=c.tc||'cubic-bezier(.34,1.3,.64,1)';e.transition='rotate '+c.d+'s '+tc+' '+c.dl+'s,scale '+c.d+'s '+sc+' '+c.dl+'s,translate '+c.d+'s '+tc+' '+c.dl+'s,opacity '+c.d+'s '+fc+' '+c.dl+'s';requestAnimationFrame(function(){set(o,1)})}})}
var q=0;addEventListener('scroll',function(){if(!q){q=1;requestAnimationFrame(function(){q=0;upd()})}},{passive:true});addEventListener('resize',upd);upd();
})();</script>`;

// A row that scrolls sideways as you scroll down (capture.mjs scrollLinked, data-pv-htrack: State of Sage's gallery).
// The section around it sticks while the row moves left as far as the page has scrolled past the box around that
// section, until the row's far end is in view; the box is made tall enough for the whole row at this window's width.
// The row is the content, so it follows the scroll for visitors who ask for less motion too.
// A row recorded at another pace ("p": the whole row passes while the page scrolls through the box, which the page's
// code made a set number of windows tall, "bh") keeps that pace and that box height at any window size, and lets go
// where the site's own rules stop the section sticking (a narrow window: the panels then stack as they do live).
// With no height kept ("bh" 0) the box's height is the site's own rule, which the copy has: it is left alone.
const HTRACK_SCRIPT = `<script id="preserve-htrack">(function(){
var items=[];[].forEach.call(document.querySelectorAll('[data-pv-htrack]'),function(e){var c;try{c=JSON.parse(e.getAttribute('data-pv-htrack'))}catch(x){return}
var st=null;for(var x=e.parentElement;x&&x!==document.body;x=x.parentElement)if(getComputedStyle(x).position==='sticky')st=x;if(!st)return;items.push({e:e,s:st,b:st.parentElement||st,o:+c.o||0,p:c.p?1:0,bh:+c.bh||0})});
if(!items.length)return;
function size(){items.forEach(function(it){it.on=getComputedStyle(it.s).position==='sticky';
if(it.p){if(!it.on){it.max=0;if(it.bh)it.b.style.removeProperty('height');it.e.style.removeProperty('transform');return}if(it.bh)it.b.style.setProperty('height',Math.round(it.bh*innerHeight)+'px','important');it.max=Math.max(0,it.e.scrollWidth-it.s.clientWidth);return}
it.max=Math.max(0,it.e.scrollWidth-it.s.clientWidth);it.b.style.setProperty('height',(it.max?it.max+innerHeight:it.s.offsetHeight)+'px','important')});paint()}
function paint(){raf=0;items.forEach(function(it){var s=scrollY-(it.b.getBoundingClientRect().top+scrollY),x;
if(it.p){if(!it.on)return;var room=it.b.offsetHeight-it.s.offsetHeight;x=room>0?-it.max*Math.max(0,Math.min(1,s/room)):0}else x=Math.max(-it.max,Math.min(0,it.o-s));
it.e.style.setProperty('transform','translateX('+x.toFixed(1)+'px)','important')})}
var raf=0;addEventListener('scroll',function(){if(!raf)raf=requestAnimationFrame(paint)},{passive:true});addEventListener('resize',size);addEventListener('load',size);size();
})();</script>`;

// A full-screen photo pinned behind its section (an older site-builder template's stacked index photos): while the
// section is off the screen the site parks the photo a screen above, and where the section comes in it jumps under it
// and goes with the page. Recorded every 211 px, the jump lay somewhere between two places, and the player slid the
// photo across the whole screen from one to the other: for that stretch a photo of another section lay over the one in
// view (a winery's home page on a phone, 2027-01-01). On a part the window holds, such a jump is now made at the far
// end: the run that goes with the page is carried on through the gap, where it is off the screen as well. What lies
// inside it jumps at the same place. And a part parked exactly one screen up is parked by its own height, so none of it
// shows at the top of a taller phone. PRESERVE_OFF=pinnedJumps. -> places set.
export function pinnedJumps($, vh) {
  let n = 0;
  const y = (p) => { const m = /^matrix\(1, 0, 0, 1, (-?[\d.]+), (-?[\d.]+)\)$/.exec(p[1]); return m ? [+m[1], +m[2]] : null; };
  const read = (el) => { try { const P = JSON.parse($(el).attr('data-pv-scroll')); return Array.isArray(P) && P.length > 3 && P.every(y) ? P : null; } catch { return null; } };
  const slope = (P, i) => (P[i] && P[i + 1] ? (y(P[i + 1])[1] - y(P[i])[1]) / ((P[i + 1][0] - P[i][0]) || 1) : null);
  const same = (a, b) => a != null && b != null && Math.abs(a - b) < 0.03;
  const settle = (P) => {
    const out = [P[0]];
    for (let i = 0; i < P.length - 1; i++) {
      const k = slope(P, i), after = slope(P, i + 1), before = slope(P, i - 1), A = P[i], B = P[i + 1], at = (q, to, sl) => [+(to).toFixed(2), `matrix(1, 0, 0, 1, ${y(q)[0]}, ${+(y(q)[1] + sl * (to - q[0])).toFixed(2)})`, ...q.slice(2)];
      const steep = (sl) => Math.abs(sl) > 0.05 && Math.abs(k) > 3 * Math.abs(sl) && Math.abs(y(B)[1] - y(A)[1]) > 300;
      if (after != null && same(after, slope(P, i + 2)) && steep(after)) { out.push(at(B, A[0] + 0.01, after)); n++; }
      else if (before != null && same(before, slope(P, i - 2)) && steep(before)) { out.push(at(A, B[0] - 0.01, before)); n++; }
      out.push(B);
    }
    return out;
  };
  $('[data-pv-fixed][data-pv-scroll]').each((_, el) => {
    const P = read(el); if (!P || !P.some((_, i) => Math.abs((slope(P, i) ?? 0) + 1) < 0.02 && Math.abs((slope(P, i + 1) ?? 0) + 1) < 0.02)) return;
    const Q = settle(P); if (Q.length === P.length) return;
    $(el).attr('data-pv-scroll', JSON.stringify(Q.map((p, i) => { const v = y(p); return v && v[0] === 0 && Math.abs(v[1] + vh) < 1 && ((Q[i + 1] && y(Q[i + 1])[1] === v[1]) || (Q[i - 1] && y(Q[i - 1])[1] === v[1])) ? [p[0], 'translate(0px, -100%)', ...p.slice(2)] : p; })));
    $(el).find('[data-pv-scroll]').each((_, c) => { const C = read(c); if (C) $(c).attr('data-pv-scroll', JSON.stringify(settle(C))); });
  });
  return n;
}

// Effects tied to the scroll position (capture.mjs scrollLinked, data-pv-scroll: the element's transform, opacity and, where it has one, blur at
// scroll positions measured from the top of its box, or of the box around a section that sticks). Ours sets the in-between look as the page scrolls: a 2D transform
// is taken apart into move, turn, slant and size so a half turn passes through the angles between, as live, rather than
// shrinking through the middle. (The slant was left out until 2026-12-23: CRREO's slanted buttons, kept as tied to
// the scroll, stood upright in the copy.) Still for visitors who ask for less motion.
// A piece the live page eases into place after the scroll stops (a smoothed effect: "scrub" in GSAP's terms) carries the
// pace it eased at (data-pv-scroll-s, the time constant in ms): the copy lets it trail the scroll the same way.
// A move that was written as a share of the part's own size (data-pv-scroll-pc: the shares across and down, and the
// size they were read at) is shifted by that share of however much the part's size differs now, so it sits right
// in a window narrower or wider than the one it was recorded in.
// (The shifted move is a copy: at either end of its stretch the record itself is what the look-up hands back, and
// writing the shift into it added the shift again at every repaint, so a line of Hubcycle's phone page stood 280 px
// too high after the window was resized, 2026-12-25.)
// Inside a box the window holds (position: fixed) the measure is the section it keeps step with (data-pv-scroll-a -> data-pv-sa),
// else the scroll itself, from the top of the page, as capture took it.
// A box cut down to a rectangle that opens or closes down the page carries the four edges at each place
// (data-pv-scroll-clip, in hundredths of its own width and height, then its corners' size in pixels where they are round) and is cut the same way in between; a piece the
// live page hides outright where it is see-through (data-pv-scroll-vis) is hidden and shown at the same places.
// Where the live page had no transform at all (both places either side say "none"), ours writes none too, not a
// transform that moves nothing: any transform makes its part the box that pinned (position: fixed) parts inside it are
// placed in, and a title pinned to the screen ended up hundreds of px above it (first-copy fix, 2026-12-18).
const SCROLL_FX_SCRIPT = `<script id="preserve-scroll-fx">(function(){
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
function dec(m){if(!m||m==='none')return{x:0,y:0,r:0,sx:1,sy:1,none:1};var v=(m.slice(m.indexOf('(')+1).match(/-?[\\d.e-]+/g)||[]).map(Number);if(v.length===16)return{m3:v};if(v.length!==6)return{raw:m};
var a=v[0],b=v[1],c=v[2],d=v[3],sx=Math.hypot(a,b),r=Math.atan2(b,a),sy=(a*d-b*c)/(sx||1),k=sx&&sy?(a*c+b*d)/(sx*sy):0;return{x:v[4],y:v[5],r:r,sx:sx,sy:sy,k:Math.abs(k)>1e-4?k:0}}
var items=[];
[].forEach.call(document.querySelectorAll('[data-pv-scroll]'),function(e){var pts;try{pts=JSON.parse(e.getAttribute('data-pv-scroll'))}catch(x){return}if(!pts||pts.length<2)return;
var prev=null;pts=pts.map(function(p){var t=dec(p[1]);if(prev&&t.raw==null&&prev.raw==null){while(t.r-prev.r>Math.PI)t.r-=2*Math.PI;while(t.r-prev.r<-Math.PI)t.r+=2*Math.PI}prev=t;return{y:p[0],t:t,o:p[2],b:p[3]||0,w:p[4]||0}});
var st=null,fx=false;for(var x=e.parentElement;x&&x!==document.body;x=x.parentElement){var ps=getComputedStyle(x).position;if(ps==='sticky')st=x;if(ps==='fixed')fx=true}
var sa=e.getAttribute('data-pv-scroll-a'),sb=sa!=null&&document.querySelector('[data-pv-sa="'+sa+'"]');if(sb)fx=false;
var cl=null;try{cl=JSON.parse(e.getAttribute('data-pv-scroll-clip')||'null')}catch(x){}if(cl)cl=cl.map(function(c){return{y:c[0],v:String(c[1]).split(' ').map(Number)}}).filter(function(c){return(c.v.length===4||c.v.length===5)&&!c.v.some(isNaN)});
items.push({e:e,p:pts,cl:cl&&cl.length>1?cl:null,vz:e.hasAttribute('data-pv-scroll-vis'),hb:pts.some(function(p){return p.b>0}),wu:e.getAttribute('data-pv-scroll-w'),hp:(function(){try{var h=JSON.parse(e.getAttribute('data-pv-scroll-h')||'null');return h&&h.length?h:null}catch(x){return null}})(),hu:e.getAttribute('data-pv-scroll-hu')||'px',pc:(function(v){v=(v||'').split(',').map(Number);return v.length===4&&v[2]>0&&v[3]>0?v:null})(e.getAttribute('data-pv-scroll-pc')),sm:+e.getAttribute('data-pv-scroll-s')||0,cur:null,fx:fx,base:sb||(st?st.parentElement||st:e.parentElement||e)})});
if(!items.length)return;
function lerp(a,b,k){return a+(b-a)*k}
function m3(t){if(t.m3)return t.m3;var c=Math.cos(t.r),n=Math.sin(t.r),k=t.k||0;return[t.sx*c,t.sx*n,0,0,t.sy*(k*c-n),t.sy*(k*n+c),0,0,0,0,1,0,t.x,t.y,0,1]}
function clipAt(it){var top=it.fx?0:it.base.getBoundingClientRect().top+scrollY,s=(it.sm&&it.cur!=null?it.cur:scrollY)-top,p=it.cl,i=0,v;
if(s<=p[0].y)v=p[0].v;else if(s>=p[p.length-1].y)v=p[p.length-1].v;else{while(i<p.length-2&&p[i+1].y<s)i++;var A=p[i],B=p[i+1],k=(s-A.y)/((B.y-A.y)||1);v=A.v.map(function(a,j){return lerp(a,B.v[j],k)})}
return'inset('+v.slice(0,4).map(function(x){return(+x.toFixed(2))+'%'}).join(' ')+(v[4]>0?' round '+(+v[4].toFixed(1))+'px':'')+')'}
// The written height of a piece whose width and height both follow the scroll (data-pv-scroll-h, beside the width in
// the record): read at the same place down the page as the rest.
function hAt(it){var top=it.fx?0:it.base.getBoundingClientRect().top+scrollY,s=(it.sm&&it.cur!=null?it.cur:scrollY)-top,p=it.hp,i=0;
if(s<=p[0][0])return p[0][1];if(s>=p[p.length-1][0])return p[p.length-1][1];while(i<p.length-2&&p[i+1][0]<s)i++;return lerp(p[i][1],p[i+1][1],(s-p[i][0])/((p[i+1][0]-p[i][0])||1))}
function look(it){var top=it.fx?0:it.base.getBoundingClientRect().top+scrollY,s=(it.sm&&it.cur!=null?it.cur:scrollY)-top,p=it.p,i=0;
if(s<=p[0].y)return p[0];if(s>=p[p.length-1].y)return p[p.length-1];while(i<p.length-2&&p[i+1].y<s)i++;
var A=p[i],B=p[i+1],k=(s-A.y)/((B.y-A.y)||1);if(A.t.raw!=null||B.t.raw!=null)return k<0.5?A:B;
if(A.t.m3||B.t.m3){var ma=m3(A.t),mb=m3(B.t);return{t:{m3:ma.map(function(v,j){return lerp(v,mb[j],k)})},o:lerp(A.o,B.o,k),b:lerp(A.b,B.b,k),w:lerp(A.w,B.w,k)}}
return{t:{x:lerp(A.t.x,B.t.x,k),y:lerp(A.t.y,B.t.y,k),r:lerp(A.t.r,B.t.r,k),sx:lerp(A.t.sx,B.t.sx,k),sy:lerp(A.t.sy,B.t.sy,k),k:lerp(A.t.k||0,B.t.k||0,k),none:A.t.none&&B.t.none},o:lerp(A.o,B.o,k),b:lerp(A.b,B.b,k),w:lerp(A.w,B.w,k)}}
function css(t){return t.none?'none':t.raw!=null?t.raw:t.m3?'matrix3d('+t.m3.map(function(v){return+v.toFixed(5)}).join(',')+')':'translate('+t.x.toFixed(2)+'px,'+t.y.toFixed(2)+'px) rotate('+(t.r*180/Math.PI).toFixed(3)+'deg) '+(t.k?'skewX('+(Math.atan(t.k)*180/Math.PI).toFixed(3)+'deg) ':'')+'scale('+t.sx.toFixed(4)+','+t.sy.toFixed(4)+')'}
var raf=0,tp=0;function paint(now){raf=0;var dt=tp&&now?Math.min(100,now-tp):16,more=0;tp=now||0;items.forEach(function(it){if(it.sm){var y=scrollY;if(it.cur==null||!now)it.cur=y;else{it.cur+=(y-it.cur)*(1-Math.exp(-dt/it.sm));if(Math.abs(y-it.cur)<0.5)it.cur=y;else more=1}}var l=look(it);if(it.pc&&!l.t.none&&l.t.raw==null&&!l.t.m3){var T={};for(var k in l.t)T[k]=l.t[k];T.x+=it.pc[0]/100*(it.e.offsetWidth-it.pc[2]);T.y+=it.pc[1]/100*(it.e.offsetHeight-it.pc[3]);var L={};for(var k2 in l)L[k2]=l[k2];L.t=T;l=L}it.e.style.setProperty('transform',css(l.t),'important');it.e.style.setProperty('opacity',String(l.o),'important');if(it.hb)it.e.style.setProperty('filter',l.b>0.05?'blur('+l.b.toFixed(2)+'px)':'none','important');if(it.wu)it.e.style.setProperty(it.wu.charAt(0)==='h'?'height':'width',(+l.w.toFixed(3))+it.wu.replace(/^h/,''),'important');if(it.hp)it.e.style.setProperty('height',(+hAt(it).toFixed(3))+it.hu,'important');if(it.cl)it.e.style.setProperty('clip-path',clipAt(it),'important');if(it.vz)it.e.style.setProperty('visibility',l.o>0.02?'visible':'hidden','important')});if(more)q();else tp=0}
function q(){if(!raf)raf=requestAnimationFrame(paint)}
addEventListener('scroll',q,{passive:true});addEventListener('resize',q);paint();
})();</script>`;

// Scroll effects rebuilt from the settings the page carried (capture.mjs markSettingsScroll, data-pv-sfx on the piece,
// data-pv-sfx-box on its block). How far the centre of the block has come through the window, 0 at the bottom edge and
// 100 at the top, picks the amount: the start amount up to the first place, a straight line to the middle amount at
// the second, held to the third, a straight line to the end amount at the fourth. Up or down in window heights,
// sideways in window widths, a turn in degrees; amounts set for a narrower window win there (the narrowest that fits).
// Still for visitors who ask for less motion, like the sampled kind.
const SETTINGS_FX_SCRIPT = `<script id="preserve-settings-fx">(function(){
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var items=[];
[].forEach.call(document.querySelectorAll('[data-pv-sfx]'),function(e){var c;try{c=JSON.parse(e.getAttribute('data-pv-sfx'))}catch(x){return}if(!c||!c.t||!c.e)return;items.push({e:e,c:c,box:e.closest('[data-pv-sfx-box]')||e.parentElement||e})});
if(!items.length)return;
function pick(l,w){var W=innerWidth,best=null,def=l[0];l.forEach(function(x){if(!x.id)def=x;else{var m=w[x.id-1];if(m&&W<=m&&(!best||m<w[best.id-1]))best=x}});return best||def}
function amt(P,t,p,w){var a=pick(p[0],w).v,b=pick(p[1],w).v,c=pick(p[2],w).v;
if(P<=t[0])return a;if(P<t[1])return a+(b-a)*(P-t[0])/((t[1]-t[0])||1);if(P<=t[2])return b;if(P<t[3])return b+(c-b)*(P-t[2])/((t[3]-t[2])||1);return c}
var raf=0;function paint(){raf=0;items.forEach(function(it){var r=it.box.getBoundingClientRect(),P=(innerHeight-(r.top+r.height/2))/innerHeight*100,c=it.c,t=pick(c.t,c.w).t,o={};
c.e.forEach(function(f){o[f.id]=amt(P,t,f.p,c.w)});
var s=(o.v!=null?'translateY('+(+o.v.toFixed(4))+'vh) ':'')+(o.h!=null?'translateX('+(+o.h.toFixed(4))+'vw) ':'')+(o.r!=null?'rotateZ('+(+o.r.toFixed(4))+'deg)':'');
it.e.style.setProperty('transform',s.trim()||'none','important')})}
function q(){if(!raf)raf=requestAnimationFrame(paint)}
addEventListener('scroll',q,{passive:true});addEventListener('resize',q);addEventListener('load',q);paint();
})();</script>`;

// Animations the browser itself ties to the scroll (capture.mjs markViewTimelines, data-pv-view: keyframes, repeats and
// the stretch of the element's way through the window each one covers, as the live page's browser held them). The
// page's script made them and is gone; ours makes the same ones again. Where the browser has scroll timelines it gets
// the very same animation; elsewhere (Firefox, Safari before 26) the same keyframes are held still and moved along by
// hand as the page scrolls, by the same sums the timeline does (for a box that sticks while its section scrolls by:
// from where it first shows to where it last does, as the browser counts it). The types of animated custom properties are
// registered first (their values only exist once they are), and the formula that turns them into the element's look
// (data-pv-view-use: the page's own rule, saved with the element because the copy's rewritten styles hold plain values)
// is put on the element, also for visitors who ask for less motion, who then see everything at rest.
// Loops on the clock (c.tl 'time', Squarespace's "Loop" block animations) play the same keyframes for ever with the
// same length and curve; while our own tools read the copy (__pvStill) they stay at rest.
const VIEW_FX_SCRIPT = `<script id="preserve-view-fx">(function(){
var els=[].slice.call(document.querySelectorAll('[data-pv-view]')),all=[];
els.forEach(function(el){var list;try{list=JSON.parse(el.getAttribute('data-pv-view'))}catch(e){return}
var u=el.getAttribute('data-pv-view-use');if(u){try{u=JSON.parse(u);for(var k in u)el.style.setProperty(k,u[k],'important')}catch(e){}}
(list||[]).forEach(function(c){var r=c.reg;if(r&&window.CSS&&CSS.registerProperty)for(var n in r){try{CSS.registerProperty({name:n,syntax:r[n][0],inherits:!!r[n][1],initialValue:r[n][2]})}catch(e){}}all.push({el:el,c:c})})});
if(!all.length||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
var nat=!!(window.ViewTimeline&&window.ScrollTimeline)&&!window.__pvNoViewTimeline,D=1000,L=[],root=document.scrollingElement||document.documentElement;
function pt(q){return (q[0]?q[0]+' ':'')+q[1]+q[2]}
all.forEach(function(o){var c=o.c,el=o.el,sj=c.sj?document.querySelector('[data-pv-view-subj="'+c.sj+'"]'):el;if(!sj||!c.k||c.k.length<2)return;
var t={fill:c.t.fill||'both',iterations:c.t.it||1,direction:c.t.dir||'normal',easing:c.t.ease||'linear',iterationStart:c.t.is||0};
if(c.tl==='time'){if(!window.__pvStill)try{t.iterations=Infinity;t.duration=c.d;el.animate(c.k,t)}catch(e){}return}
try{if(nat){var vo={subject:sj,axis:c.ax||'block'};if(c.ins!=='none')vo.inset=c.ins==='auto'?'auto':c.ins?c.ins[0]+'% '+c.ins[1]+'%':'0px';t.timeline=c.tl==='view'?new ViewTimeline(vo):new ScrollTimeline({source:root,axis:c.ax||'block'});
t.rangeStart=pt(c.rs);t.rangeEnd=pt(c.re);el.animate(c.k,t)}
else{t.duration=D;var a=el.animate(c.k,t);a.pause();L.push({a:a,c:c,sj:sj})}}catch(e){}});
if(!L.length)return;
function pos(e){var y=0;while(e){y+=e.offsetTop;e=e.offsetParent}return y}
function geo(o){var sj=o.sj,cs=getComputedStyle(sj),h=sj.offsetHeight;if(cs.position!=='sticky'){o.g=null;return}
var was=sj.style.position;sj.style.position='static';var top=pos(sj);sj.style.position=was;
var p=sj.parentElement,pc=getComputedStyle(p),bot=pos(p)+p.clientTop+p.clientHeight-(parseFloat(pc.paddingBottom)||0);
o.g={top:top,end:Math.max(top,bot-h-(parseFloat(cs.marginBottom)||0))}}
function at(q,top,end,h,V,i1,i2){var A=top-(V-i2),B=end+h-i1,C=top+h-(V-i2),C1=end+h-(V-i2),E0=top-i1,E=end-i1,lo=A,hi=B,n=q[0];
if(n==='contain'){lo=Math.min(C,E0);hi=Math.max(C1,E)}else if(n==='entry'){hi=Math.min(C,E0)}else if(n==='exit'){lo=Math.max(C1,E)}else if(n==='entry-crossing'){hi=C}else if(n==='exit-crossing'){lo=E}
return q[2]==='px'?lo+q[1]:lo+(hi-lo)*q[1]/100}
var tick=0;function upd(){raf=0;var V=root.clientHeight,s=root.scrollTop,max=root.scrollHeight-V,rs=getComputedStyle(root),pad={t:parseFloat(rs.scrollPaddingTop)||0,b:parseFloat(rs.scrollPaddingBottom)||0},fresh=!(tick++%90);L.forEach(function(o){var c=o.c,a,b;
if(c.tl==='view'){if(fresh||o.g===undefined)geo(o);var top=o.g?o.g.top:pos(o.sj),end=o.g?o.g.end:top,h=o.sj.offsetHeight,i1=(c.ins==='auto'||c.ins==='none')?pad.t:c.ins?c.ins[0]*V/100:0,i2=(c.ins==='auto'||c.ins==='none')?pad.b:c.ins?c.ins[1]*V/100:0;a=at(c.rs,top,end,h,V,i1,i2);b=at(c.re,top,end,h,V,i1,i2)}
else{a=c.rs[2]==='px'?c.rs[1]:max*c.rs[1]/100;b=c.re[2]==='px'?c.re[1]:max*c.re[1]/100}
var f=b>a?(s-a)/(b-a):(s>=a?1:0);try{o.a.currentTime=f*D*(o.c.t.it||1)}catch(e){}})}
var raf=0;function q(){if(!raf)raf=requestAnimationFrame(upd)}
addEventListener('scroll',q,{passive:true});addEventListener('resize',function(){tick=0;q()});addEventListener('load',function(){tick=0;q()});upd();
})();</script>`;

// Things that move on their own on a timer (capture.mjs timedMotion, data-pv-tick: which way, how fast, how far before
// it repeats, whether hovering stops it), such as a logo strip a plugin slides sideways forever. Ours keeps it moving
// from where it was saved (in place of any stylesheet animation that drove it), the same way at the same speed, starting over where the live one does, and stops it under
// the pointer where the live one stopped. Still for visitors who ask for less motion.
// A strip that slides by moving its content left or right stays between one repeat to the left and none (where the
// content always covers the strip): one that slides rightwards ran from where it was saved to a whole repeat right of it,
// leaving a gap on its left that grew until most of Breathpod's second testimonial row was off screen (Jeremy's review,
// 2026-11-30).
// Digital Moves' "Adaptive Background on Scroll" plugin (Naughty Nancy, Nov 28 re-run): every section's background is a
// layer pinned to the window behind the page, and each one fades in over the last stretch (200 px unless the site sets
// another number) before its section's top reaches the top of the window, so the colour behind the page changes as you
// scroll. The plugin is paid and scrambled, and it runs on GSAP from another site, so a copy never ships it: the layers
// were saved at whatever opacity they had when captured, and the colour never changed. Ours does the same sums.
// Newsletter blocks switch to a tighter look (smaller title gaps, plain line spacing) when the form is narrower than
// 320 pixels: Squarespace's block script sets a class on the block as its width changes, and the copy has no such
// script, so at in-between widths the form kept the wide look and came out taller than live (The Sorry Girls). Ours
// applies the same rule, so the width-by-width look (own-css.mjs, which looks for where it switches) and the visitor's
// window both follow it.
const NEWSLETTER_FIT_SCRIPT = `<script id="preserve-newsletter-fit">(function(){
var f=[].slice.call(document.querySelectorAll('.sqs-block .newsletter-form'));if(!f.length)return;
f.forEach(function(e){var b=e.closest('.sqs-block');if(b)b.setAttribute('data-pv-wfit','')});\nfunction fit(){f.forEach(function(e){var b=e.closest('.sqs-block');if(b)b.classList.toggle('newsletter-form-has-small-container',e.offsetWidth<320)})}
fit();addEventListener('resize',fit);if(window.ResizeObserver){var o=new ResizeObserver(fit);f.forEach(function(e){o.observe(e.closest('.sqs-block')||e)})}
})();</script>`;

const ADAPTIVE_BG_SCRIPT = (d) => `<script id="preserve-adaptive-bg">(function(D){
var secs=[].slice.call(document.querySelectorAll('.container .page-section')),L=[];
var f=document.querySelector('footer');if(f)f.style.zIndex='999';
secs.forEach(function(s,i){var a=s.querySelector('.section-border');L[i]=a;if(!a)return;
var st=a.style;st.position='fixed';st.top='0';st.left='0';st.width='100%';st.height='100%';st.pointerEvents='none';st.zIndex='-1';st.opacity=i?'0':'1';});
function u(){for(var i=1;i<secs.length;i++){var a=L[i];if(!a)continue;var t=secs[i].getBoundingClientRect().top;a.style.opacity=String(Math.max(0,Math.min(1,(D-t)/D)));}}
addEventListener('scroll',u,{passive:true});addEventListener('resize',u);u();
})(${d});</script>`;

// A film that plays as the visitor scrolls (capture.mjs scrollFilms): n pictures, one a thirtieth of a second, taken
// at even steps along the tall part the film is pinned inside (data-pv-sfilm-a). The film is never played: it is
// set to the picture for the place the page is scrolled to, and again once that picture has arrived if the page has
// moved on meanwhile. Shown from the start, also to visitors who ask for less motion (it only moves with their
// scrolling). window.__pvNoSfilm leaves the first picture standing.
const SFILM_SCRIPT = `<script id="preserve-sfilm">(function(){
if(window.__pvNoSfilm)return;
[].forEach.call(document.querySelectorAll('video[data-pv-sfilm]'),function(v){var c;try{c=JSON.parse(v.getAttribute('data-pv-sfilm'))}catch(x){return}
var A=c&&document.querySelector('[data-pv-sfilm-a="'+c.a+'"]');if(!A||!(c.n>1))return;var want=-1,busy=false;
function at(){var r=A.getBoundingClientRect(),d=r.height-innerHeight,p=d>0?Math.min(1,Math.max(0,-r.top/d)):0;return(Math.round(p*(c.n-1))+0.5)/30}
function put(){var t=at();if(t===want)return;want=t;if(v.readyState<1||busy)return;busy=true;try{v.currentTime=t}catch(x){busy=false}}
v.addEventListener('seeked',function(){busy=false;if(Math.abs(v.currentTime-want)>0.01){busy=true;try{v.currentTime=want}catch(x){busy=false}}});
v.addEventListener('loadedmetadata',function(){var t=want;want=-1;busy=false;put()});
try{v.pause()}catch(x){}v.__pvSfilmAt=at;addEventListener('scroll',put,{passive:true});addEventListener('resize',put);put()});
})();</script>`;

// A strip whose length follows the window's width (photos sized by the window) repeats after a share of its own
// length, not a fixed distance: Sapporo's row of photos, saved 14,976 px long on a desktop, is 12,374 px long in a
// window 1024 wide, so run by the saved distance it jumped at the end of each round there, and after a resize it stood
// 3,900 px from where the same copy opened at that width stands, which held the copy (Webflow held-back set,
// A place saved in px is a share of the round as it was saved, so the strip starts at the same share at every width
// (homeup.nl's row of cards opened on a phone 58 px from where the same copy stood after a resize, second Webflow
// clean test; window.__pvTickPhaseOld = the old reading); a place saved in % already follows the strip.
// 2026-12-26). Where the capture noted the strip's length (l), the distance is scaled by the strip's length now, and
// again when the window is resized, keeping the place in the round and the round's own clock (so its start is the
// same place whenever the window was resized). window.__pvNoTickFit = the old way.
const TICKER_SCRIPT = `<script id="preserve-ticker">(function(){
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var hov=window.matchMedia&&matchMedia('(hover: hover)').matches;
[].forEach.call(document.querySelectorAll('[data-pv-tick]'),function(e){var c;try{c=JSON.parse(e.getAttribute('data-pv-tick'))}catch(x){return}
if(!c||!(c.p>0)||!c.v||!e.animate)return;
if(c.w&&c.k!=='r'){wrap(e,c);return}
var m=(getComputedStyle(e).transform.match(/-?[\\d.e-]+/g)||[]).map(Number),d=c.v<0?-1:1,f,S=1,P=c.p,an;
function fit(){var l=c.k!=='r'&&c.l>0&&!window.__pvNoTickFit?(c.k==='x'?e.offsetWidth:e.offsetHeight)/c.l:1;return l>0&&Math.abs(l-1)>=0.01?l:1}
if(c.k==='r'){var a=m.length===6?Math.atan2(m[1],m[0])*180/Math.PI:0;f=function(t){return'rotate('+(a+t)+'deg)'}}
else{S=fit();P=c.p*S;var o=m.length===6?(c.k==='x'?m[4]:m[5]):0;if(c.pr){o=parseFloat(e.style[c.pr])||0;e.style.setProperty(c.pr==='left'?'left':'margin-left','0px','important')}var P0=window.__pvNoTickFit||window.__pvTickPhaseOld||/%/.test(e.style.transform||'')?P:c.p,n=o%P0;if(n>0)n-=P0;
f=function(t){return(c.k==='x'?'translateX(':'translateY(')+((d<0?0:-P)+t)+'px)'}}
e.style.setProperty('animation','none','important');var ph=c.k==='r'?0:Math.min(0.9999,Math.max(0,d<0?-n/P0:(n+P0)/P0));
function go(h){an=e.animate([{transform:f(0)},{transform:f(d*P)}],{duration:c.p/Math.abs(c.v)*1000,iterations:Infinity,easing:'linear',iterationStart:h})}go(ph);
if(c.hp&&hov){e.addEventListener('mouseenter',function(){an.pause()});e.addEventListener('mouseleave',function(){an.play()})}
if(c.k!=='r'&&c.l>0)window.addEventListener('resize',function(){var s=fit();if(Math.abs(s-S)<0.01*S)return;
var t=an.currentTime,held=an.playState==='paused';an.cancel();S=s;P=c.p*S;go(ph);try{an.currentTime=t}catch(x){}if(held)an.pause()});
});
// A strip whose items each move on by its whole length once they have left (w): the strip slides one length, every item
// that has gone past its start is queued behind the last, and the whole repeats, so it never jumps (ramp.com, 2026-12-12).
function wrap(e,c){var x=c.k==='x',K=[].slice.call(e.children),P=[],p=c.p,sp=Math.abs(c.v)/1000,run=true,last=0;
K.forEach(function(k){k.style.setProperty('transform','none','important')});
K.forEach(function(k){P.push(x?k.offsetLeft+k.offsetWidth-K[0].offsetLeft:k.offsetTop+k.offsetHeight-K[0].offsetTop)});
var o=(getComputedStyle(e).transform.match(/-?[\d.e-]+/g)||[]).map(Number),s=o.length===6?-(x?o[4]:o[5]):0;s=((s%p)+p)%p;
var T=x?'translateX(':'translateY(';e.style.setProperty('animation','none','important');
function put(){e.style.setProperty('transform',T+(-s)+'px)','important');for(var i=0;i<K.length;i++)K[i].style.setProperty('transform',P[i]<s?T+p+'px)':'none','important')}
function f(t){if(last&&run){s+=(c.v<0?1:-1)*sp*(t-last);s=((s%p)+p)%p}last=t;put();requestAnimationFrame(f)}
if(c.hp&&hov){e.addEventListener('mouseenter',function(){run=false});e.addEventListener('mouseleave',function(){run=true})}
put();requestAnimationFrame(f)}
})();</script>`;

// A class on the root that the site switched on a timer, round and round (capture.mjs classCycles, data-pv-tcyc): the
// names are switched again on the same timer, starting from the stop the page was saved on, and the stop is named on
// the root (data-pv-tcs) for our own stylesheet's rules. A press on one of its dots (data-pv-tcd) goes to that stop
// and starts the wait over. Not with reduced motion (the dots still work).
const TCYC_SCRIPT = `<script id="preserve-tcyc">(function(){
var still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var e=document.querySelector('html[data-pv-tcyc],body[data-pv-tcyc]');if(!e)return;var c;try{c=JSON.parse(e.getAttribute('data-pv-tcyc'))}catch(x){return}
if(!c||!c.seq||!c.v||c.seq.length<2)return;var n=c.seq.length,root=document.documentElement,t=null,cur=0;
for(var i=0;i<n;i++){if(c.v.every(function(x){return e.classList.contains(x)===(c.seq[i].indexOf(x)>=0)})){cur=i;break}}
var cur0=cur;function set(k){cur=((k%n)+n)%n;c.v.forEach(function(x){e.classList.toggle(x,c.seq[cur].indexOf(x)>=0)});
if(cur===cur0)root.removeAttribute('data-pv-tcs');else root.setAttribute('data-pv-tcs',(c.id||0)+':'+cur)}
function arm(){clearTimeout(t);if(still||window.__pvStill||!c.dt)return;t=setTimeout(function(){if(!document.hidden)set(cur+1);arm()},c.dt[cur]||c.dt[0]||5000)}
[].forEach.call(document.querySelectorAll('[data-pv-tcd]'),function(d){var p=d.getAttribute('data-pv-tcd').split(':');if(+p[0]!==(c.id||0))return;d.style.cursor='pointer';
d.addEventListener('click',function(ev){ev.preventDefault();set(+p[1]);arm()})});
arm()})();</script>`;

// Sets of parts that step between places and pause there (capture.mjs steppingSets, data-pv-cycle): every T ms each
// child moves to the next place, sliding over d ms. A child starts from the place nearest where it was saved, so a copy
// saved mid-step still opens on a rest. Not with reduced motion.
// A part that goes round from one end of a row out of sight to the other, also out of sight, jumps there instead of
// sliding back across the frame: AvroKO's hero row of eight photos, each placed a frame's width apart, slid its last
// photo back over the whole row every time the row came round (Jeremy's review, 2026-12-23). One that is in sight at
// either end still slides (ramp.com's fan of cards). PRESERVE_OFF=cycleWrapJump
// One whose own arrows were found is also dragged by mouse and swiped on a phone: it follows the pointer a little and
// steps on release past 40 px, the way AvroKO's hero springs to the next photo. The drag starts anywhere over the
// set's visible box, since a layer the site lays over it can take the press (AvroKO's phone hero), and locks to
// sideways after 6 px so an up-and-down swipe still scrolls the page. PRESERVE_OFF=cycleDrag
// Places saved with the parts' size (u: [width, height],
// 0 where it does not apply) are a whole number of that size apart: each distance is scaled to the size the part has
// now, and set again, without a slide, when the window or the set changes size. PRESERVE_OFF=cycleUnit
const CYCLE_SCRIPT = `<script id="preserve-cycle">(function(){
var still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,wrapJump=${!ruleOff('cycleWrapJump')},drag=${!ruleOff('cycleDrag')};
[].forEach.call(document.querySelectorAll('[data-pv-cycle]'),function(p){var c;try{c=JSON.parse(p.getAttribute('data-pv-cycle'))}catch(x){return}
if(!c||!c.places||!c.m||!(c.T>0))return;var K=[].slice.call(p.children).filter(function(e){return e.hasAttribute('data-pv-cyc')}),n=c.places.length;if(K.length!==n)return;
var at=K.map(function(e){return +e.getAttribute('data-pv-cyc')});
var xy=function(t){var m=new DOMMatrix(t&&t!=='none'?t:undefined);return[m.m41,m.m42]};
if(c.places[0].t){var used={},near=K.map(function(e){var a=xy(getComputedStyle(e).transform),b=-1,bd=1e9;c.places.forEach(function(q,j){var w=xy(q.t),dd=Math.hypot(a[0]-w[0],a[1]-w[1]);if(!used[j]&&dd<bd){bd=dd;b=j}});used[b]=1;return b});if(near.every(function(x){return x>=0}))at=near}
var map={t:'transform',o:'opacity',vis:'visibility',z:'z-index'};
function tr(e,t){if(!c.u)return t;var m=new DOMMatrix(t&&t!=='none'?t:undefined);var g=getComputedStyle(e);if(c.u[0])m.m41*=(parseFloat(g.width)||e.offsetWidth)/c.u[0];if(c.u[1])m.m42*=(parseFloat(g.height)||e.offsetHeight)/c.u[1];return m.toString()}
function put(e,j,slide){var q=c.places[j],s=e.style;s.setProperty('transition',slide?'transform '+c.d+'ms cubic-bezier(.3,0,.2,1),opacity '+c.d+'ms ease':'none','important');for(var k in q)s.setProperty(map[k],k==='t'?tr(e,q[k]):q[k],'important')}
K.forEach(function(e,i){put(e,at[i],false)});
if(c.u){var again=function(){K.forEach(function(e,i){put(e,at[i],false)})};addEventListener('resize',again);if(window.ResizeObserver)new ResizeObserver(again).observe(p)}
if(still)return;
var clip=function(){for(var a=p;a&&a!==document.body;a=a.parentElement){var s=getComputedStyle(a);if(s.overflowX!=='visible'||s.overflowY!=='visible'||s.clipPath!=='none')return a.getBoundingClientRect()}return p.getBoundingClientRect()};
var off=function(r,C){return r.right<=C.left+1||r.left>=C.right-1||r.bottom<=C.top+1||r.top>=C.bottom-1};
var inv=[];c.m.forEach(function(x,j){inv[x]=j});
function go(dir){var C=clip();K.forEach(function(e,i){var j=dir<0?inv[at[i]]:c.m[at[i]],slide=true;if(wrapJump&&c.places[j].t){var r=e.getBoundingClientRect(),a=xy(tr(e,c.places[at[i]].t)),w=xy(tr(e,c.places[j].t)),dx=w[0]-a[0],dy=w[1]-a[1],r2={left:r.left+dx,right:r.right+dx,top:r.top+dy,bottom:r.bottom+dy};if(off(r,C)&&off(r2,C)&&Math.abs(dx)+Math.abs(dy)>Math.max(r.width,r.height)*1.5)slide=false}at[i]=j;put(e,j,slide)})}
var tick=setInterval(function(){if(!document.hidden)go(1)},c.T);
if(c.id!=null)[].forEach.call(document.querySelectorAll('[data-pv-cycn]'),function(b){var q=b.getAttribute('data-pv-cycn').split(':');if(+q[0]!==c.id)return;var dir=+q[1]||1,a=b.closest('a[href]'),h=null;b.style.cursor='pointer';
b.addEventListener('pointerdown',function(){if(a&&a.hasAttribute('href')){h=a.getAttribute('href');a.removeAttribute('href');setTimeout(function(){if(h!=null){a.setAttribute('href',h);h=null}},600)}},true);
b.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();go(dir);clearInterval(tick);tick=setInterval(function(){if(!document.hidden)go(1)},c.T);
var sc=document.querySelector('[data-pv-cycscope="'+c.id+'"]');if(sc)(window.__pvTpR||[]).forEach(function(r){if(r.n===K.length&&r.parts.some(function(e){return sc.contains(e)}))r.step(dir)})},true)});
if(drag&&c.id!=null&&document.querySelector('[data-pv-cycn^="'+c.id+':"]')){var d0=null,dx=0,lock=0,eat=0,box=function(){var C=clip(),r=p.getBoundingClientRect();return{left:Math.max(C.left,r.left),right:Math.min(C.right,r.right),top:Math.max(C.top,r.top),bottom:Math.min(C.bottom,r.bottom)}};
addEventListener('pointerdown',function(ev){if(ev.button||(ev.target.closest&&ev.target.closest('[data-pv-cycn],input,textarea,select')))return;var R=box();if(ev.clientX<R.left||ev.clientX>R.right||ev.clientY<R.top||ev.clientY>R.bottom)return;d0={x:ev.clientX,y:ev.clientY};dx=0;lock=0;clearInterval(tick)},true);
addEventListener('pointermove',function(ev){if(!d0)return;var x=ev.clientX-d0.x,y=ev.clientY-d0.y;if(!lock&&Math.abs(x)+Math.abs(y)>6)lock=Math.abs(x)>Math.abs(y)?1:-1;if(lock!==1)return;dx=x;p.style.setProperty('translate',(dx*.35).toFixed(1)+'px 0','important');if(ev.cancelable)ev.preventDefault()},{capture:true,passive:false});
var up=function(){if(!d0)return;var was=lock===1?dx:0;d0=null;lock=0;p.style.removeProperty('translate');clearInterval(tick);tick=setInterval(function(){if(!document.hidden)go(1)},c.T);if(Math.abs(was)>40){eat=Date.now();go(was<0?1:-1);
var sc=document.querySelector('[data-pv-cycscope="'+c.id+'"]');if(sc)(window.__pvTpR||[]).forEach(function(r){if(r.n===K.length&&r.parts.some(function(e){return sc.contains(e)}))r.step(was<0?1:-1)})}};
addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true);addEventListener('click',function(ev){if(eat&&Date.now()-eat<400){eat=0;ev.preventDefault();ev.stopPropagation()}},true);
p.style.setProperty('touch-action','pan-y');}
});
})();</script>`;

// Scenes that play themselves in a loop (capture.mjs scenes: script#preserve-scenes-data, the box's data-pv-scene, each
// part's data-pv-sc): every part's written styles run through the frames kept for one period as one animation that
// goes round for ever, all of a scene's parts on the same clock, and its texts (and a drawing's own attributes, such
// as a circle's place and size) are set at their times by that clock. A style a frame did not carry shows what the stylesheet gives. Paused while the box is off screen. Not with
// reduced motion: the page then stays as it was saved.
const SCENE_SCRIPT = `<script id="preserve-scenes">(function(){
var D;try{D=JSON.parse(document.getElementById('preserve-scenes-data').textContent)}catch(x){return}
if(!D||!D.length||window.__pvStill||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches))return;
function camel(k){return k.indexOf('--')===0?k:k.replace(/^-/,'').replace(/-([a-z])/g,function(_,c){return c.toUpperCase()})}
D.forEach(function(S,si){var root=document.querySelector('[data-pv-scene="'+si+'"]');if(!root||!(S.T>0))return;
var A=[],X=[],start=performance.now(),run=true;
S.e.forEach(function(o,i){var e=document.querySelector('[data-pv-sc="'+si+':'+i+'"]');if(!e)return;
if(o.k&&o.k.length&&o.f&&e.animate){o.k.forEach(function(k){e.style.removeProperty(k)});
var cs=getComputedStyle(e),base=o.k.map(function(k){return cs.getPropertyValue(k)});
var mk=function(off,v){var q={offset:off,easing:'linear'};o.k.forEach(function(k,j){var w=(v[j]||'').replace(/\\s*!\\s*important\\s*$/i,'');q[camel(k)]=w===''?base[j]:w});return q};
var kf=[],prev=null,last=0;
o.f.forEach(function(f){var off=Math.min(1,Math.max(last,f[0]/S.T));if(prev&&f[0]-prev[0]>70){var h=Math.max(last,off-0.0005);kf.push(mk(h,prev[1]));last=h}kf.push(mk(off,f[1]));last=off;prev=f});
if(prev&&last<1)kf.push(mk(1,prev[1]));
try{A.push(e.animate(kf,{duration:S.T,iterations:Infinity}))}catch(x){}}
if(o.x&&o.x.length)X.push({e:e,x:o.x,i:-1});
if(o.g)for(var gn in o.g)X.push({e:e,x:o.g[gn],i:-1,n:gn})});
function clock(){var a=A[0];return(a&&a.currentTime!=null?a.currentTime:performance.now()-start)%S.T}
function tick(){if(!run)return;var t=clock();X.forEach(function(o){var n=o.x.length,j=o.i;if(j<0||o.x[j][0]>t)j=0;while(j+1<n&&o.x[j+1][0]<=t)j++;if(j!==o.i){o.i=j;var v=o.x[j][1];if(o.n){if(v==null)o.e.removeAttribute(o.n);else o.e.setAttribute(o.n,v)}else if(o.e.textContent!==v)o.e.textContent=v}});requestAnimationFrame(tick)}
if(X.length)requestAnimationFrame(tick);
window.__pvScenes=(window.__pvScenes||[]);window.__pvScenes[si]={T:S.T,anims:A,clock:clock};
if(window.IntersectionObserver)new IntersectionObserver(function(en){var on=en[en.length-1].isIntersecting;A.forEach(function(a){try{if(on)a.play();else a.pause()}catch(x){}});if(on&&!run){run=true;if(X.length)requestAnimationFrame(tick)}else if(!on)run=false}).observe(root);
});
})();</script>`;

// Captures from before interact.mjs kept an added element's own display only once: one that several states add carries
// our own "none" as its display and would never show (Field Theory's mega menu page dimmer, gap 103).
function fixSharedAdds($) {
  try {
    const n = {}; for (const d of JSON.parse($('#preserve-acts-data').html() || '[]')) for (const id of d.add || []) n[id] = (n[id] || 0) + 1;
    for (const id in n) if (n[id] > 1) $(`[data-pv-at="${id}"][data-pv-hide="none!"]`).attr('data-pv-hide', '');
  } catch {}
}

// A part that a recorded press adds (a menu, a dialog) can bring a stylesheet of its own that holds the whole page
// still while it is open (Framer's "stop scroll" <style>: html, body { overflow: hidden }). Kept in the copy hidden
// with its part, that stylesheet still applied, and the copy could not be scrolled at all (Amby's phone copy, a Framer
// site, custom-built sites, round 7, 2026-12-24). Such a stylesheet inside a part hidden at rest is switched off; the
// page then scrolls while that part is open too, as most do. PRESERVE_OFF=stateLockStyles
export function quietStateLocks($) {
  if (ruleOff('stateLockStyles')) return 0;
  let n = 0;
  $('[data-pv-hide] style').each((_, el) => {
    const t = $(el).html() || '';
    if (!/(^|[\s,}])(html|body)\b[^{]*\{[^}]*overflow(-y)?\s*:\s*(hidden|clip)/i.test(t)) return;
    $(el).attr('media', 'not all').attr('data-pv-lockoff', ''); n++;
  });
  return n;
}

// A press recorded on a carousel's own arrow (a Swiper's, marked data-pv-swiper-next / -prev at capture) is the
// carousel's to answer: the real Swiper where the site's code is kept, our slider script otherwise. Made as a recorded
// state as well, it wrote the row back to where the capture's one press had left it: after a finger swipe the first
// tap on the arrow did nothing (Art Explora's news row on phones, Webflow round 2, 2026-12-11). -> how many dropped.
// A part placed by its own height (capture.mjs markSelfHeight, data-pv-selfh): the offsets saved there are kept in step
// with the part's height as it is now. Our stylesheet's value for the offset is read with ours taken off, and what
// the height has gained or lost since the capture is added at the rate saved. At the capture's height nothing is
// written. Runs when the part or the window changes size.
export const SELF_HEIGHT_SCRIPT = `<script id="preserve-self-height">(function(){
var L=[];[].forEach.call(document.querySelectorAll('[data-pv-selfh]'),function(e){try{L.push([e,JSON.parse(e.getAttribute('data-pv-selfh')),-1,-1])}catch(x){}});if(!L.length)return;
function one(o){var e=o[0],c=o[1],h=e.offsetHeight,w=innerWidth+'x'+innerHeight;if(!h||(h===o[2]&&w===o[3]))return;o[2]=h;o[3]=w;
for(var p in c.d)e.style.removeProperty(p);
if(Math.abs(h-c.h)<0.6)return;var cs=getComputedStyle(e),set={};
for(var p in c.d){var b=parseFloat(cs.getPropertyValue(p));if(isFinite(b))set[p]=+(b+c.d[p]*(h-c.h)).toFixed(2)}
for(var p in set)e.style.setProperty(p,set[p]+'px','important')}
function all(){L.forEach(one)}
all();addEventListener('resize',all);
if(window.ResizeObserver){var ro=new ResizeObserver(function(){all()});L.forEach(function(o){ro.observe(o[0])})}
})();</script>`;

// One driver for one value: where another part of the build takes a value over, the recorded widths let go of it.
export function dropWidthKeys($, el, gone) {
  const raw = $(el).attr('data-pv-ws'); if (!raw) return 0;
  let T; try { T = JSON.parse(raw); } catch { return 0; }
  let n = 0; for (const k of Object.keys(T)) if (k !== '~' && gone(k)) { delete T[k]; n++; }
  if (n) { if (Object.keys(T).some((k) => k !== '~')) $(el).attr('data-pv-ws', JSON.stringify(T)); else $(el).removeAttr('data-pv-ws'); }
  return n;
}
// Pictures the capture found fitted to their box in pixels (capture.mjs, data-pv-fit): fitted by the browser
// instead, the same way (cover or contain) and cut at the same place, so they fill their box at every width.
export function fitPhotos($, holdFit) {
  $('img[data-pv-fit]').each((_, el) => {
    const [fit, ox, oy] = $(el).attr('data-pv-fit').split(' ');
    const st = ($(el).attr('style') || '').replace(/(^|;)\s*(left|top|width|height|position)\s*:[^;]*/g, '$1').replace(/;\s*;+/g, ';').replace(/^\s*;/, '').trim();
    $(el).attr('style', `${st}${st && !/;$/.test(st) ? ';' : ''}position:absolute;left:0;top:0;width:100%;height:100%;object-fit:${fit};object-position:${ox} ${oy}`).removeAttr('data-pv-fit');
    if (holdFit) $(el).attr('data-pv-fitted', '');
    // The recorded place and size go with the old way: the size no longer read as saved and was left alone, but a
    // "left" of 0 did, and the photo was pushed 163 px off its box in a window 1024 wide (a wedding photographer's
    // first screen, 2026-12-30).
    if (!ruleOff('fitOwnsPlace')) dropWidthKeys($, el, (k) => /^(left|top|right|bottom|width|height|position|object-(fit|position))$/.test(k));
  });
}
// Sizes the site's own script worked out from the window (capture.mjs widthSizes, data-pv-ws): each such part carries,
// per written value, what the live page wrote at a row of window widths. Here the value for the visitor's width is
// read from that table, in a straight line between two widths, or the nearer one's where the live page jumps between
// them (marked 1) or writes another kind of value. Runs before our other scripts, and again when the window changes.
// A class name the site's script gave a part at some widths only (listed with a dot before it, '1' where the part
// carries it) is put on and taken off the same way, and so is an attribute of the script's own (listed with a
// question mark, '1' and its value where the part carries it). Such a part is marked data-pv-wfit, which has our stylesheet step
// look for the window width where the name switches and write the look on either side of it (own-css.mjs).
// A value is ours only while it reads as we left it: one that no longer stands as saved when the copy opens, or that
// something else has written since our last turn (a carousel player moving its slides), is left to whoever wrote it.
// A written size is still ours, though, when what stands there is a value we have had on that part before: the value
// as saved, or one we set at an earlier width. Another of our scripts has put it back (the gallery player writes a
// slide's recorded style on every slide change), and the part would otherwise keep the capture's size at every other
// width. Such a write is seen at once (a watch on the part's style) and set right before the page is drawn. The gallery
// player asks here (window.__pvWs) which values are ours, leaves those unscaled and hands the part back.
// Class names and attributes keep the stricter rule: once switched by someone else they are theirs for good, since a
// press may switch the same name the window does.
// "A value we have had before" is read with a little room (a pixel and a half, or two parts in a hundred): our scroll
// player writes a pinned part's width back rounded, 1351px for the 1350.41px the site wrote, and that near miss handed
// the part over for good, so a copy opened wide and then narrowed kept the wide size on the pinned part (Acova, a
// never-seen Webflow site, 2026-12-23: "12% differs when resized"). window.__pvWsExact = 1 before this script puts
// the exact test back.
export const WIDTH_SIZES_SCRIPT = `<script id="preserve-width-sizes">(function(){
var L=[];[].forEach.call(document.querySelectorAll('[data-pv-ws]'),function(e){try{L.push([e,JSON.parse(e.getAttribute('data-pv-ws')),null])}catch(x){}});if(!L.length)return;
var N=/-?\\d*\\.?\\d+(?:e-?\\d+)?/g;
function val(S,w){var i=0;while(i<S.length-2&&w>S[i+1][0])i++;var a=S[i],b=S[i+1];if(!b)return a[1];
var na=a[1].match(N)||[],nb=b[1].match(N)||[];
if(a[2]||na.length!==nb.length||a[1].replace(N,'#')!==b[1].replace(N,'#'))return w<(a[0]+b[0])/2?a[1]:b[1];
var t=(w-a[0])/(b[0]-a[0]),k=0;return a[1].replace(N,function(){var x=+na[k],y=+nb[k];k++;return String(+(x+(y-x)*t).toFixed(4))})}
function get(e,p){var c=p.charAt(0);return (c==='.'?(e.classList.contains(p.slice(1))?'1':''):c==='?'?(e.hasAttribute(p.slice(1))?'1'+e.getAttribute(p.slice(1)):''):c==='@'?e.getAttribute(p.slice(1)):e.style.getPropertyValue(p))||''}
function near(a,b){if(a.replace(N,'#').replace(/\\s+/g,'')!==b.replace(N,'#').replace(/\\s+/g,''))return false;var x=a.match(N)||[],y=b.match(N)||[];for(var i=0;i<x.length;i++)if(Math.abs(x[i]-y[i])>Math.max(1.5,Math.abs(x[i])*0.02)&&!(Math.abs(x[i])<5&&Math.abs(y[i])<5&&Math.abs(x[i]-y[i])<0.02))return false;return true}
var W=0,busy=0,LOOSE=!window.__pvWsExact;
function had(h,c){if(h.hasOwnProperty(c))return true;if(LOOSE)for(var x in h)if(x&&c&&near(c,x))return true;return false}
function one(o){var e=o[0],T=o[1],own=o[2],w=W;
if(!own){own=o[2]={};for(var q in T)if(q!=='~'){var c0=get(e,q),s0=val(T[q],T['~']||1440),st=q.charAt(0)!=='.'&&q.charAt(0)!=='?'&&q.charAt(0)!=='@';
if(!near(c0,s0)){own[q]=0;continue}if(st){own[q]={h:{}};own[q].h[c0]=1;own[q].h[s0]=1}else{own[q]=1;if(q.charAt(0)!=='@')e.setAttribute('data-pv-wfit','')}}}
for(var p in own){var c=get(e,p),k=own[p];if(!k)continue;
if(k.h){if(!had(k.h,c))continue}else if(k!==1&&c!==k[0]){own[p]=0;continue}
var v=val(T[p],w);
if(c!==v){if(p.charAt(0)==='.')e.classList.toggle(p.slice(1),v==='1');else if(p.charAt(0)==='?'){if(v==='')e.removeAttribute(p.slice(1));else e.setAttribute(p.slice(1),v.slice(1))}else if(p.charAt(0)==='@'){if(v==='')e.removeAttribute(p.slice(1));else e.setAttribute(p.slice(1),v)}else if(v==='')e.style.removeProperty(p);else e.style.setProperty(p,v,e.style.getPropertyPriority(p))}
if(k.h)k.h[get(e,p)]=1;else own[p]=[get(e,p)]}}
function fit(){var w=document.documentElement.clientWidth;if(!w)return;W=w;busy=1;L.forEach(one);if(mo)mo.takeRecords();busy=0}
function find(e){for(var i=0;i<L.length;i++)if(L[i][0]===e)return L[i];return null}
var mo=window.MutationObserver?new MutationObserver(function(R){if(busy||!W)return;busy=1;var seen=[];R.forEach(function(r){if(seen.indexOf(r.target)<0){seen.push(r.target);var o=find(r.target);if(o)one(o)}});mo.takeRecords();busy=0}):null;
window.__pvWs={has:function(e,p,v){var o=find(e);return !!(o&&o[2]&&o[2][p]&&o[2][p].h&&o[2][p].h.hasOwnProperty(v))},fit:function(e){var o=find(e);if(o&&W){busy=1;one(o);if(mo)mo.takeRecords();busy=0}}};
fit();if(mo)L.forEach(function(o){var st=0;for(var p in o[2])if(o[2][p]&&o[2][p].h)st=1;if(st)mo.observe(o[0],{attributes:true,attributeFilter:['style']})});
var q=0;addEventListener('resize',function(){if(!q){q=1;requestAnimationFrame(function(){q=0;fit()})}});
})();</script>`;
// A dropped overlay that the page's own styles wait for: a rule written for "while this part is not here yet"
// (":not(:has(.the-bar))", the band Squarespace 7.0 draws to hold an announcement bar's room until the bar loads)
// starts to apply the moment we drop the part, and the copy gets a band the live page never shows (an empty strip
// above the whole page, 62 px on a restaurant's Preserve; Dec 15 spot check). Such a part leaves an empty, undrawn
// shell behind (same tag, id and classes), so those rules read the page as they did at capture. Platform-neutral:
// only the page's own selectors decide.
export const waitedFor = (css) => [...String(css).matchAll(/:not\(\s*:has\(((?:[^()]|\([^()]*\))*)\)\s*\)/g)].map((m) => m[1]);
export function dropOverlays($, selectors, more = []) {
  const waits = [...more];
  $('style').each((_, st) => { waits.push(...waitedFor($(st).text())); });
  const names = new Set(waits.join(' ').match(/[.#][\w-]+/g) || []);
  let shells = 0; const styles = otherPlatform() && !ruleOff('droppedStylesKept');
  $(selectors).each((_, el) => {
    const e = $(el); if (!e.parent().length) return;
    // The styles that travel inside a dropped part are the whole page's: Rawls' theme links announcement-bar.css from
    // inside its announcement bar, and that file also sets the phone header's side margins (20 px became 40 in the
    // copy; Shopify held-back run 2, 2026-12-27). They stay, where the part stood.
    if (styles) e.find('link[rel~="stylesheet"],style').each((_, st) => { if ($(st).closest('noscript,template,svg').length) return;
      // Never drawn: standing where the part stood, one can answer a rule meant for the part ("everything directly in this
      // box is a block"), and then its text is printed on the page (Premiata, 2026-12-28).
      const was = String($(st).attr('style') || '').replace(/;?\s*$/, ''); $(st).attr('style', (was ? was + ';' : '') + 'display:none!important').insertBefore(e); });
    const own = [...String(e.attr('class') || '').split(/\s+/).filter(Boolean).map((c) => '.' + c), ...(e.attr('id') ? ['#' + e.attr('id')] : [])];
    if (own.some((n) => names.has(n)) && !e.parents(selectors).length) { e.empty(); for (const a of Object.keys(el.attribs || {})) if (a !== 'class' && a !== 'id') e.removeAttr(a); e.attr('hidden', ''); e.attr('style', 'display:none!important'); e.attr('data-pv-gone', ''); shells++; } else e.remove();
  });
  return shells;
}

// A pop-up that opens over the whole page (an ordering window, a sign-up) marks the rest of the page "inert" while it
// is open, so nothing behind it takes a click. We drop the pop-up; the mark it left stayed on the page's own wrapper,
// and the copy looked right but nothing in it answered: no menu, no link, no hover, on both layouts (two restaurant
// sites with a food-ordering pop-up; found by Jeremy on the Soda Creek spot check, 2026-12-15). A page at rest never
// has most of itself switched off, so a part that holds half the page or more loses the mark, and "hidden from screen
// readers" with it. A small part marked inert (a closed panel, an off-screen slide) is the site's own and stays.
// A film that plays by itself, saved while its player still said "paused" or "stopped" (the player had not started it
// yet when the page was saved): the player's styles then keep its still picture over the film for good. The player's
// state names are set to "playing", which is what the copy's film does. Plyr's names on Squarespace's video block
// (plyr--paused, plyr--stopped), and any player that names its states the same way (gap row 231).
export function playingState($) {
  let n = 0;
  $('video[autoplay]').each((_, v) => {
    let a = $(v).parent();
    for (let i = 0; i < 4 && a.length && a[0].tagName !== 'body'; i++, a = a.parent()) {
      const cls = (a.attr('class') || '').split(/\s+/).filter(Boolean), was = cls.filter((c) => /^.+--(paused|stopped)$/.test(c));
      if (!was.length) continue;
      const keep = cls.filter((c) => !was.includes(c));
      for (const c of was) { const p = c.replace(/--(paused|stopped)$/, '--playing'); if (!keep.includes(p)) keep.push(p); }
      a.attr('class', keep.join(' ')); n++; break;
    }
  });
  return n;
}

export function liftInert($) {
  const all = $('body *').length; let n = 0;
  $('body [inert]').each((_, e) => {
    if ($(e).find('*').length < all * 0.5) return;
    $(e).removeAttr('inert'); if ($(e).attr('aria-hidden') === 'true') $(e).removeAttr('aria-hidden'); n++;
  });
  return n;
}

// A picture the browser fits to its box in the copy (data-pv-fit) takes no px fit from a recorded press: the site's
// script fitted it again while the press was being tried, the state kept "left: -622px; width: 1964px", and the
// press then stretched the picture in the copy (see FIT_HOLD_SCRIPT). Called before those pictures are converted.
export function dropFitActStyles($) {
  const el = $('#preserve-acts-data'); let D; try { D = JSON.parse(el.html() || '[]'); } catch { return 0; }
  let n = 0;
  for (const d of D) for (const id of Object.keys(d.ch || {})) {
    const c = d.ch[id]; if (!c || (!c.s && !c.m) || !$(`[data-pv-at="${id}"]`).is('img[data-pv-fit]')) continue;
    delete c.s; delete c.m; n++; if (!Object.keys(c).length) delete d.ch[id];
  }
  if (n) el.text(JSON.stringify(D));
  return n;
}

// A height a press wrote that is exactly the window's as the page was recorded is the window's height, whatever window
// the copy is opened in: many Shopify themes write it into a page setting as the phone menu opens
// ("--viewport-height: 844px") or straight onto the menu, and on a taller phone the copy's menu stopped short with the
// page showing beneath it (Ecostrong, and six more stores of the working set, 2026-12-28). Other platforms.
// PRESERVE_OFF=actsWindowTall
export function actsWindowTall($, H) {
  const el = $('#preserve-acts-data'); let D, n = 0; try { D = JSON.parse(el.html() || '[]'); } catch { return 0; }
  for (const d of D) for (const id in d.ch || {}) for (const [k, v] of Object.entries(d.ch[id].s || {})) {
    if (!Array.isArray(v) || typeof v[1] !== 'string') continue;
    const m = /^([\d.]+)px( !important)?$/.exec(v[1].trim()); if (!m) continue;
    if (/height$/i.test(k) && +m[1] === H) v[1] = `100dvh${m[2] || ''}`; else if (/^--(.*-)?vh$/i.test(k) && Math.abs(+m[1] - H / 100) < 0.011) v[1] = `1dvh${m[2] || ''}`; else continue;
    n++;
  }
  if (n) el.text(JSON.stringify(D));
  return n;
}

export function dropCarouselArrowActs($) {
  const el = $('#preserve-acts-data'); let D; try { D = JSON.parse(el.html() || '[]'); } catch { return 0; }
  const keep = D.filter((d) => !(d.k === 'c' && (d.t || []).some((id) => $(`[data-pv-at="${id}"]`).is('[data-pv-swiper-next],[data-pv-swiper-prev]'))));
  if (keep.length !== D.length) el.text(JSON.stringify(keep));
  return D.length - keep.length;
}

// Clicks and hovers that plugins drive (capture.mjs via interact.mjs: script#preserve-acts-data, elements numbered
// data-pv-at, ones a plugin added kept hidden by an inline display:none, their own display in data-pv-hide). Each state is the plugin's own changes (class names,
// attributes, inline style properties, added elements shown), made on the same gesture and undone the way live undid
// them: the pointer leaving the trigger and what it opened, a second click, Escape, its close button, or a click elsewhere. Hover states
// only where there is a pointer. window.__pvAct(i, on) shows a state (our own stylesheet records each one).
// A click state on a trigger that also has a hover state was recorded with the pointer already on it (so it is what
// the click changes after the hover): when the hover closes, that click state counts as closed too.
// A part that covers the whole screen (a dimmed backdrop behind a panel) doesn't count as "still over it": the pointer
// is always over a backdrop, so the hover would never close.
// A close button that takes its own pinned box off the page (interact.mjs: data-pv-dismiss on the button,
// data-pv-dismissed on the box): pressed in the copy, the box goes, as on the site. It stays gone until the page is
// opened again, as there.
const DISMISS_SCRIPT = `<script id="preserve-dismiss">document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('[data-pv-dismiss]');if(!b)return;var h=b.closest('[data-pv-dismissed]');if(!h)return;h.style.setProperty('display','none','important');e.preventDefault();e.stopPropagation()},true);</script>`;

// A tap on a part no one can see goes on to the press of ours under it. A site can keep a second, see-through copy of
// its header over the first (Pluto Aerospace's phone header, a Framer site: the copy over the menu button is at
// opacity 0, and live its own button opens the menu as well); in the copy that one has no press of ours, so the menu
// never opened (custom-built sites, round 8, 2026-12-24). Other platforms only. PRESERVE_OFF=faintTapPass
// (Judged as the finger goes down: the dark layer behind SoccerMaxx's phone menu shuts the menu and fades at once, was
// then taken for one no one can see, and the same tap went on to the menu button under it, which opened the menu
// again; Shopify, 2026-12-29. window.__pvNoFaintDown)
const FAINT_TAP_SCRIPT = `<script id="preserve-faint-tap">(function(){
function faint(e){for(var a=e;a&&a!==document.body&&a!==document.documentElement;a=a.parentElement){var s=getComputedStyle(a);if(+s.opacity<0.05||s.visibility==='hidden')return true}return false}
var dn=null,df=false;if(!window.__pvNoFaintDown)window.addEventListener('pointerdown',function(e){dn=e.target;df=!!dn&&dn.nodeType===1&&faint(dn)},true);
document.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest||t.closest('[data-pv-actc]')||!(t===dn?df:faint(t)))return;
var l=document.elementsFromPoint(e.clientX,e.clientY);for(var k=0;k<l.length;k++){var c=l[k].closest&&l[k].closest('[data-pv-actc]');if(c&&!t.contains(c)&&!faint(c)){e.preventDefault();e.stopPropagation();c.click();return}}},true);
})();</script>`;

// The site builder's script fits a picture to its box when the page loads and when the window changes size, not when
// the box grows by itself: a list that drops open in the page (a <details>) makes its section taller, and live the
// section's picture stays the size it was. Fitted by the browser in the copy, it grew with the section, and the
// hero zoomed in whenever the list opened (60-site test, Jeremy's review, 2026-12-27). While such a list is open
// the fitted pictures of its section keep the size they had; closed again, or the window resized, they fit their
// box as before. PRESERVE_OFF=fitHeldOnDetails
export const FIT_HOLD_SCRIPT = `<script id="preserve-fit-hold">(function(){var held=[];
function free(){held.forEach(function(h){h[0].style.width=h[1];h[0].style.height=h[2]});held=[]}
document.addEventListener('click',function(e){var s=e.target&&e.target.closest&&e.target.closest('summary');if(!s)return;var d=s.parentElement;if(!d||d.tagName!=='DETAILS')return;
if(d.open){setTimeout(function(){if(!document.querySelector('details[open]'))free()},0);return}
var box=d.closest('section')||document.body;[].slice.call(box.querySelectorAll('img[data-pv-fitted]'),0,12).forEach(function(im){if(held.some(function(h){return h[0]===im}))return;
var w=im.offsetWidth,h=im.offsetHeight;if(w<2||h<2)return;held.push([im,im.style.width,im.style.height]);im.style.width=w+'px';im.style.height=h+'px'})},true);
addEventListener('resize',free)})()</script>`;

const ACT_SCRIPT = `<script id="preserve-acts">(function(){
var D;try{D=JSON.parse(document.getElementById('preserve-acts-data').textContent)}catch(x){return}if(!D||!D.length)return;
function at(id){return document.querySelector('[data-pv-at="'+id+'"]')}
var on=[],ours=function(){};
// Closing undoes only the class names opening really changed: a name the press took away on the live page but the
// saved page never carried (Maiden Home's header lost "scrolled-past-header" when a menu opened, recorded part way
// down the page) was handed to the header when the menu closed, and stayed. Our stylesheet, showing each menu in
// turn, then tied the open menu's look, a page dimmer 99,100 screens tall, to the header NOT carrying that name: true
// for every visitor, so the page came out 891,900 px tall and could not be photographed (Shopify measuring, K17).
// One state closing undoes its changes; states still open then make theirs again (a mega menu's links each have a
// state with the same open menu and page dimmer: leaving one link for the next must not close what the next opened).
// A control the site's own kept code also answers (a menu button an owner's script toggles; that script is kept in
// the copy): our change and theirs undid each other, and the menu opened only on every second press (datagoat.io's
// phone menu, Webflow baseline, 2026-12-21). When the class names a press just set are gone again a moment later,
// the control is theirs from then on: this press's change is made once more, and later presses are left to them.
// Only for a state that is class names and attributes alone.
function theirs(i){var d=D[i],id;if(d.add&&d.add.length)return;for(id in d.ch)if(d.ch[id].s||d.ch[id].m)return;
setTimeout(function(){if(!on[i])return;for(var id in d.ch){var e=at(id),c=d.ch[id].c;if(!e||!c)continue;
if(c[0].some(function(x){return !e.classList.contains(x)})||c[1].some(function(x){return e.classList.contains(x)})){d.own=1;on[i]=false;delete d.did;put(i,1);return}}},0)}
// A level inside an opened menu (menu-levels.mjs, k:'n') hangs from the state it opens inside (in, that state's id):
// it answers only while that one is open, and goes with it, the deepest first.
function under(i){var d=D[i];if(d.id)D.forEach(function(o,j){if(on[j]&&o.k==='n'&&o['in']===d.id)set(j,0)})}
function upOf(d){for(var j=0;j<D.length;j++)if(D[j].id===d['in'])return j;return -1}
// Levels that take each other's place (u.x): the one that stands open goes as the next one comes. window.__pvNoLvTurn: both stay.
function turn(i){var d=D[i];if(d.k==='n'&&d.u&&d.u.x&&!window.__pvNoLvTurn)D.forEach(function(o,j){if(j!==i&&on[j]&&o.k==='n'&&o['in']===d['in']&&o.u&&o.u.x)set(j,0)})}
function set(i,v,fade){var d=D[i];if(!d||!!on[i]===!!v)return;if(v)turn(i);if(!v)under(i);on[i]=!!v;put(i,v,fade,1);if(!v)D.forEach(function(o,j){if(on[j])put(j,1)});ours()}
// A dialog the live page opens as a modal is lifted over the page by the browser; opened by its attribute alone it stays
// where it stands in the page, out of sight (interact.mjs modalDialogs). Its dimmer is put back with it, and Escape or a
// press beside it, which the browser and the site answer on the live page, close the state too.
function modal(e,v){try{if(v){if(!e.open)e.showModal()}else if(e.open)e.close()}catch(x){if(v)e.setAttribute('open','');else e.removeAttribute('open')}}
function shutBy(e){D.forEach(function(d,i){if(on[i]&&d.ch)for(var id in d.ch)if(d.ch[id].a&&d.ch[id].a.open&&at(id)===e){set(i,0);return}})}
(function(){var M=document.querySelectorAll('dialog[data-pv-modal]');if(!M.length)return;var css='';[].forEach.call(M,function(e){var b={};try{b=JSON.parse(e.getAttribute('data-pv-modal'))||{}}catch(x){}if(b.b)css+='[data-pv-at="'+e.getAttribute('data-pv-at')+'"]::backdrop{background:'+b.b+';opacity:'+(b.o==null?1:b.o)+';backdrop-filter:'+(b.f||'none')+'}'});
var s=document.createElement('style');s.textContent=css;document.head.appendChild(s);
document.addEventListener('close',function(ev){if(ev.target&&ev.target.tagName==='DIALOG'&&!ev.target.open)shutBy(ev.target)},true);
document.addEventListener('click',function(ev){var e=ev.target;if(!e||e.tagName!=='DIALOG'||!e.hasAttribute('data-pv-modal')||!e.open)return;var r=e.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)shutBy(e)},true)})();
// A panel the live page opens with the browser's own popover (interact.mjs popovers): opened the same way, over the page.
// It is ours to shut (its own "auto" would shut it as the finger lifts, and the tap would open it again): on Escape, on a
// press beside it, and when a close button of the page's own shuts it.
function pop(e,v){try{if(v){if(!e.matches(':popover-open'))e.showPopover()}else if(e.matches(':popover-open'))e.hidePopover()}catch(x){}}
function popState(e){var r=-1;D.forEach(function(d,i){if(r<0&&on[i]&&d.ch)for(var id in d.ch)if(d.ch[id].a&&d.ch[id].a['preserve-pop']&&d.ch[id].a['preserve-pop'][1]!=null&&at(id)===e)r=i});return r}
(function(){var M=document.querySelectorAll('[data-pv-pop]');if(!M.length)return;var css='';[].forEach.call(M,function(e){var b={};try{b=JSON.parse(e.getAttribute('data-pv-pop'))||{}}catch(x){}e.__pvPopM=b.m;e.setAttribute('popover','manual');
if(b.b)css+='[data-pv-at="'+e.getAttribute('data-pv-at')+'"]::backdrop{background:'+b.b+';opacity:'+(b.o==null?1:b.o)+';backdrop-filter:'+(b.f||'none')+'}'});
var s=document.createElement('style');s.textContent=css;document.head.appendChild(s);
D.forEach(function(d){for(var id in d.ch)if(d.ch[id].a&&d.ch[id].a['preserve-pop'])(d.t||[]).forEach(function(t){var e=at(t);if(e)['popovertarget','commandfor'].forEach(function(n){e.removeAttribute(n)})})});
document.addEventListener('toggle',function(ev){var e=ev.target,i;if(e&&e.hasAttribute&&e.hasAttribute('data-pv-pop')&&ev.newState==='closed'&&(i=popState(e))>=0&&!e.matches(':popover-open'))set(i,0,1)},true);
function shut(e){var i=popState(e);if(i>=0)set(i,0,1)}
document.addEventListener('keydown',function(ev){if(ev.key==='Escape')[].forEach.call(M,function(e){if(!e.__pvPopM)shut(e)})},true);
document.addEventListener('click',function(ev){var P=ev.composedPath?ev.composedPath():[ev.target];if([].some.call(M,function(e){return P.indexOf(e)>=0&&popState(e)>=0}))return;[].forEach.call(M,function(e){if(e.__pvPopM)return;var i=popState(e);if(i<0||(D[i].t||[]).some(function(t){return P.indexOf(at(t))>=0}))return;shut(e)})},true)})();
var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function camel(k){return k.indexOf('--')===0?k:k.replace(/^-/,'').replace(/-([a-z])/g,function(_,c){return c.toUpperCase()})}
// A style change the live page made frame by frame (interact.mjs movement) plays through the same frames.
function glide(e,m){if(e.__pvHa){try{e.__pvHa.cancel()}catch(x){}e.__pvHa=null}if(!m||calm||!e.animate||window.__pvStill)return;
var kf=m.f.map(function(f){var o={offset:Math.min(1,f[0]/m.d),easing:'linear'};m.k.forEach(function(k,j){var w=(f[1][j]||'').replace(/!\\s*important\\s*$/i,'').trim();if(w)o[camel(k)]=w});return o});
try{e.__pvHa=e.animate(kf,{duration:m.d})}catch(x){}}
function fseen(m){var r=m.getBoundingClientRect();if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight)return false;for(var e=m,o=1;e&&e.nodeType===1;e=e.parentElement){var s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none')return false;o*=+s.opacity}return o>=0.5}
function fplay(i,v){var L=[];parts(D[i]).forEach(function(e){var l=e.matches&&e.matches('video[data-pv-fplay]')?[e]:e.querySelectorAll?e.querySelectorAll('video[data-pv-fplay]'):[];[].forEach.call(l,function(m){if(L.indexOf(m)<0)L.push(m)})});if(!L.length)return;
clearTimeout(D[i].__pvFt);if(!v){L.forEach(function(m){if(m.__pvFp){m.__pvFp=0;try{m.pause()}catch(x){}}});return}
if(calm||window.__pvStill)return;D[i].__pvFt=setTimeout(function(){if(!on[i])return;L.forEach(function(m){if(!fseen(m))return;m.__pvFp=1;try{m.currentTime=0}catch(x){}var p=m.play();if(p&&p.catch)p.catch(function(){})})},600)}
// A state that pins the page (d.pin, interact.mjs): held where the visitor stands, and back there as it closes.
// (2: the site pins the box around its whole page instead, which only needs the way back.)
// (The scroll place is read only for such a state: reading it settles the styles half way through a change, and a menu's
// dimmer started its fade over on the way from one header link to the next.)
var pinned=null;function pin0(){return getComputedStyle(document.body).position==='fixed'}
function pin(v,was,y){var b=document.body,now=pin0();if(v&&now&&!was){pinned={y:y,t:b.style.getPropertyValue('top')};b.style.setProperty('top',-y+'px')}
else if(!v&&was&&!now&&pinned){var p=pinned;pinned=null;if(b.style.getPropertyValue('top')===-p.y+'px')b.style.removeProperty('top');window.scrollTo({left:0,top:p.y,behavior:'instant'})}}
function put(i,v,fade,first){var d=D[i],pw=d.pin&&pin0(),py=d.pin?window.scrollY:0;
if(d.re)d.re.forEach(function(m){var e=at(m[0]),p=m[1]===-1?document.body:at(m[1]);if(!e||!p)return;
if(v){if(e.parentNode!==p&&!e.contains(p)){e.__pvHome=[e.parentNode,e.nextSibling];var x=m[2]!=null?at(m[2]):null;p.insertBefore(e,x&&x.parentNode===p?x:null)}}
else if(e.__pvHome){var h=e.__pvHome;e.__pvHome=null;if(h[0]&&h[0].isConnected)h[0].insertBefore(e,h[1]&&h[1].parentNode===h[0]?h[1]:null)}});
for(var id in d.ch){var e=at(id),c=d.ch[id];if(!e)continue;
if(c.c){var did=d.did||(d.did={}),m=did[id];if(v){m=m||(did[id]={a:[],r:[]});c.c[0].forEach(function(x){if(!e.classList.contains(x)){e.classList.add(x);m.a.push(x)}});c.c[1].forEach(function(x){if(e.classList.contains(x)){e.classList.remove(x);m.r.push(x)}})}
else if(m){m.a.forEach(function(x){e.classList.remove(x)});m.r.forEach(function(x){e.classList.add(x)});delete did[id]}}
if(c.s)for(var k in c.s){var w=c.s[k][v?1:0],fk=v&&c.f&&c.f[k],fh=fk&&/^[tl]/.test(fk)?fk.charAt(0):'',fb=fk&&at(fh?fk.slice(1):fk);if(fb){var fy=fb.getBoundingClientRect();if(fy.height)w=Math.round((fh==='t'?Math.max(0,fy.top):fh==='l'?innerHeight-fy.bottom:fy.bottom)*100)/100+'px'}if(w==null)e.style.removeProperty(k);else{var im=/!\\s*important\\s*$/i.test(w);e.style.setProperty(k,w.replace(/!\\s*important\\s*$/i,'').trim(),im?'important':'')}}
if(c.w){var q=c.w[v?1:0];if(q!=null&&e.textContent!==q&&!e.childElementCount)e.textContent=q}
if(c.m&&first)glide(e,c.m[v?1:0]);
if(c.a)for(var n in c.a){var y=c.a[n][v?1:0];if(n==='open'&&e.showModal&&e.hasAttribute('data-pv-modal')){modal(e,y!=null);continue}if(n==='preserve-pop'){pop(e,y!=null);if(y!=null)e.setAttribute(n,'');else e.removeAttribute(n);continue}if(y==null)e.removeAttribute(n);else e.setAttribute(n,y)}
if(c.x)try{e.scrollTo({left:c.xf?c.xf[v?1:0]*(e.scrollWidth-e.clientWidth):c.x[v?2:0],top:c.x[v?3:1],behavior:first&&!calm&&!window.__pvStill?'smooth':'instant'})}catch(x){}}
if(d.pin===2){if(v){if(py>0)d.py=py}else if(d.py){var bk=d.py;d.py=0;window.scrollTo({left:0,top:bk,behavior:'instant'})}}else if(d.pin)pin(v,pw,py);
// A film the press started live in the window it opened (data-pv-fplay, interact.mjs) starts once that window
// shows, from its beginning, and stops when the window closes.
if(d.k==='c')fplay(i,v);
// An added element stays while another open state also adds it (a mega menu's page dimmer, shared by every link's
// state). Closed by a gesture, it first plays out the goodbye the page's own styles give it (the dimmer fades out
// over .3s, then live removes it): hidden once its animations that end have ended, at most a second later.
(d.add||[]).forEach(function(id){var e=at(id);if(!e)return;var h=e.getAttribute('data-pv-hide')||'';clearTimeout(e.__pvBye);
if(v){if(h)e.style.setProperty('display',h.replace('!',''),/!$/.test(h)?'important':'');else e.style.removeProperty('display');film(e,1);return}
if(D.some(function(o,j){return j!==i&&on[j]&&(o.add||[]).indexOf(id)>=0}))return;
film(e,0);
function hide(){clearTimeout(e.__pvBye);if(!D.some(function(o,j){return on[j]&&(o.add||[]).indexOf(id)>=0}))e.style.setProperty('display','none','important')}
var an=fade&&e.getAnimations?e.getAnimations().filter(function(a){var t=a.effect&&a.effect.getComputedTiming&&a.effect.getComputedTiming();return a.playState==='running'&&t&&isFinite(t.endTime)}):[];
if(!an.length)return hide();e.__pvBye=setTimeout(hide,1000);Promise.all(an.map(function(a){return a.finished})).then(hide,hide)})}
// States a timer opens in turn (capture.mjs swaps: a box whose content the site's code trades every few seconds;
// k:'t', g the box, ms how long each stays). The first of each box shows from the start; the next comes in, with
// the fade recorded for it, as the one before goes. Not while the box is off screen, for a visitor who asked for
// less motion, or once a state is set by hand (our stylesheet step and the check show each in turn themselves).
var G={},byHand=false;D.forEach(function(d,i){if(d.k==='t')(G[d.g]=G[d.g]||[]).push(i)});
window.__pvAct=function(i,v){byHand=true;var d=D[i];if(d&&d.k==='t'){var L=G[d.g];L.forEach(function(j){if(j!==i)set(j,0)});if(v)set(i,1);else{set(i,0);set(L[0],1)}return}set(i,v)};window.__pvActN=D.length;
Object.keys(G).forEach(function(g){var L=G[g],k=0,tm=null,vis=true;set(L[0],1);
if(calm||window.__pvStill||L.length<2)return;
function arm(){clearTimeout(tm);tm=setTimeout(function(){tm=null;if(byHand)return;if(!vis)return;var a=L[k];k=(k+1)%L.length;set(L[k],1);set(a,0);arm()},Math.max(600,D[L[k]].ms||4000))}
var box=at(g);if(box&&window.IntersectionObserver)new IntersectionObserver(function(en){vis=en[en.length-1].isIntersecting;if(vis&&!tm)arm()}).observe(box);arm()});
// A box that plays a show by rewriting itself (plays.mjs: k:'P' holds the period T, each part's texts (x) and
// written styles (s) with their times; the k:'p' states of the same box g are on through the stretches iv of the
// period). All on one clock, round and round; what shows at the start is set at once. Not while the box is off
// screen, for a visitor who asked for less motion, or once a state is set by hand.
function ptxt(e,v){var G=typeof v==='string'?[v]:v,gi=0,got=false,k=e.firstChild,nx;
function end(ref){if(!got&&G[gi])e.insertBefore(document.createTextNode(G[gi]),ref);gi++;got=false}
for(;k;k=nx){nx=k.nextSibling;if(k.nodeType===3){var w=got?'':(G[gi]||'');got=true;if(k.data!==w)k.data=w}else if(k.nodeType===1&&!k.hasAttribute('data-pv-hide'))end(k)}end(null)}
// A film that starts by itself when its window opens (a "Watch video" window) starts from its beginning as the
// window is shown, as it does live, and stops when the window closes: hidden, it would play on unseen, with its sound.
function film(e,v){try{var L=e.querySelectorAll?e.querySelectorAll('video[data-pv-auto]'):[];for(var i=0;i<L.length;i++){var m=L[i];if(v){if(calm||window.__pvStill)continue;try{m.currentTime=0}catch(x){}var p=m.play();if(p&&p.catch)p.catch(function(){})}else m.pause()}}catch(x){}}
try{[].forEach.call(document.querySelectorAll('[data-pv-hide] video[autoplay]'),function(m){m.setAttribute('data-pv-auto','');m.removeAttribute('autoplay');m.pause()})}catch(x){}
function psty(e,v){var h=e.hasAttribute('data-pv-hide'),d=h?e.style.getPropertyValue('display'):'',p=h?e.style.getPropertyPriority('display'):'';e.style.cssText=v;if(h){if(d)e.style.setProperty('display',d,p);else e.style.removeProperty('display')}}
function isOn(iv,t){for(var q=0;q<iv.length;q++)if(t>=iv[q][0]&&t<iv[q][1])return true;return false}
var PL={};D.forEach(function(d){if(d.k==='P')PL[d.g]={d:d,a:[]}});D.forEach(function(d,i){if(d.k==='p'&&PL[d.g])PL[d.g].a.push(i)});
Object.keys(PL).forEach(function(g){var o=PL[g],d=o.d,T=d.T,ev=[],id;
function zero(){o.a.forEach(function(i){set(i,isOn(D[i].iv,0)?1:0)})}
zero();if(calm||window.__pvStill||!(T>0))return;
o.a.forEach(function(i){D[i].iv.forEach(function(v){if(v[0]>0)ev.push([v[0],0,i,1]);if(v[1]<T)ev.push([v[1],-1,i,0])})});
for(id in d.x||{})(function(e,q){if(e)q.f.forEach(function(f){ev.push([f[0],1,e,f[1]])})})(at(id),d.x[id]);
for(id in d.s||{})(function(e,q){if(e)q.forEach(function(f){ev.push([f[0],2,e,f[1]])})})(at(id),d.s[id]);
ev.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]});
var k=0,t0=performance.now(),vis=true,raf=0,away=0;
function run(e){if(e[1]<1)set(e[2],e[3]);else if(e[1]===1)ptxt(e[2],e[3]);else psty(e[2],e[3])}
function tick(){raf=0;if(byHand||!vis)return;var t=performance.now()-t0;
if(t>=T){while(k<ev.length)run(ev[k++]);t0+=T*Math.floor(t/T);t=performance.now()-t0;k=0;zero()}
while(k<ev.length&&ev[k][0]<=t)run(ev[k++]);raf=requestAnimationFrame(tick)}
var box=at(g);if(box&&window.IntersectionObserver)new IntersectionObserver(function(en){var v=en[en.length-1].isIntersecting;if(v===vis)return;vis=v;if(!v)away=performance.now();else{t0+=performance.now()-away;if(!raf)raf=requestAnimationFrame(tick)}}).observe(box);
window.__pvPlays=(window.__pvPlays||[]);window.__pvPlays.push({T:T,clock:function(){return(performance.now()-t0)%T}});
raf=requestAnimationFrame(tick)});
var hov=window.matchMedia&&matchMedia('(hover: hover)').matches;
// The same for the pointer. An owner's script kept in the copy lights a card itself, by a class name our record of that
// effect also switches: the record of one card had put out another's words, or its own, on two cards of six (60-site
// test, 2026-12-29). A recorded hover of class names alone, one of them written in such a script, first waits a quarter
// of a second; when anything but us switches one of its names, all such hovers with that name are left to the script.
// window.__pvNoHovTheirs switches it off.
(function(){if(!hov||window.__pvNoHovTheirs||!window.MutationObserver)return;var code='',L=[],E=[];
[].forEach.call(document.querySelectorAll('script[data-pv-owner]'),function(x){code+=x.textContent+'\\n'});if(!code)return;
D.forEach(function(d){if(d.k!=='h'||(d.add&&d.add.length)||d.re)return;var n=[],id;for(id in d.ch){var c=d.ch[id];if(!c.c||c.s||c.m||c.a||c.x||c.w)return;c.c[0].concat(c.c[1]).forEach(function(x){if(n.indexOf(x)<0)n.push(x)})}
n=n.filter(function(x){return code.indexOf(x)>=0});if(!n.length)return;d.ask=1;L.push([d,n]);for(id in d.ch){var e=at(id);if(e&&E.indexOf(e)<0)E.push(e)}});
if(!L.length)return;var ob=new MutationObserver(function(R){var f=[];R.forEach(function(r){var a=(r.oldValue||'').split(/\\s+/);L.forEach(function(q){q[1].forEach(function(x){if(f.indexOf(x)<0&&(a.indexOf(x)>=0)!==r.target.classList.contains(x))f.push(x)})})});
if(f.length)L.forEach(function(q){if(q[0].own||!q[1].some(function(x){return f.indexOf(x)>=0}))return;q[0].own=1;var i=D.indexOf(q[0]);if(on[i]){on[i]=false;delete q[0].did}})});
E.forEach(function(e){ob.observe(e,{attributes:true,attributeFilter:['class'],attributeOldValue:true})});ours=function(){ob.takeRecords()}})();
// (A press that opens more than the hover of the same control does is not over when the pointer leaves: a header button
// with a label under the pointer and a search panel on a press kept its panel open for good, as nothing closed what was
// no longer held open; Rosie Ray, Shopify, 2027-01-02. Only what was recorded off Squarespace, d.np. window.__pvNoPressStays switches it off.)
function more(o,d){var l=Object.keys(d.ch).concat(d.add||[]).map(String);return Object.keys(o.ch).concat(o.add||[]).some(function(x){return l.indexOf(String(x))<0})}
function parts(d){var l=[];d.t.concat(Object.keys(d.ch),d.add||[]).forEach(function(id){var e=at(id);if(e&&l.indexOf(e)<0)l.push(e)});return l}
function cover(e){var r=e.getBoundingClientRect();return r.width>=innerWidth*0.95&&r.height>=innerHeight*0.95}
function inside(d,n){return parts(d).some(function(e){return e!==document.body&&e!==document.documentElement&&e.contains(n)})||(!!d.id&&D.some(function(o,j){return on[j]&&o.k==='n'&&o['in']===d.id&&inside(o,n)}))}
// The pointer going onto another hover link closes the open ones it does not sit inside. A changed part that also
// holds the open state's own link (a menu bar that is restyled while any menu is open) does not count as "inside":
// under the pointer the whole time, it kept every menu open, each one's content laid over the last (ramp.com).
function holds(o,n){return parts(o).some(function(e){return e!==document.body&&e!==document.documentElement&&e.contains(n)&&!o.t.some(function(x){var y=at(x);return y&&e.contains(y)})})}
// A changed part that wraps the state's own link (a menu bar restyled while its menu is open) keeps the menu open
// only while the pointer is not on some other link or button in it: moved on to the next menu link, the live
// menu closes at once, and the copy kept it open until the pointer left the whole bar (spot check 4).
function wraps(d,e){return d.t.some(function(x){var y=at(x);return y&&y!==e&&e.contains(y)})}
function other(d){var h=document.querySelectorAll(':hover'),n=h[h.length-1],l=n&&n.closest&&n.closest('a,button,[role=button]');if(!l)return false;
return !parts(d).some(function(e){return e!==document.body&&e!==document.documentElement&&!wraps(d,e)&&(e.contains(l)||l.contains(e))})}
// (Heard before anything else on the page: a row's own press must not count as one beside the menu, nor its "Back" as a close.)
(function(){var N=D.filter(function(d){return d.k==='n'});if(!N.length)return;
N.forEach(function(d){d.t.concat((d.u||{}).by||[]).forEach(function(id){var t=at(id);if(t){t.setAttribute('data-pv-actc','');t.style.cursor='pointer'}})});
function has(ids,n){return (ids||[]).some(function(id){var e=at(id);return e&&e.contains(n)})}
addEventListener('click',function(e){var n=e.target;if(!n||n.nodeType!==1)return;for(var i=D.length-1;i>=0;i--){var d=D[i],u=d.u||{};if(d.k!=='n')continue;
if(on[i]?(has(u.by,n)||(u.again&&has(d.t,n))):(has(d.t,n)&&on[upOf(d)])){e.preventDefault();e.stopImmediatePropagation();
if(u.tab&&!on[i])D.forEach(function(o,j){if(on[j]&&o.k==='n'&&(o.u||{}).tab&&o['in']===d['in'])set(j,0)});set(i,on[i]?0:1,1);return}}},true)})();
D.forEach(function(d,i){var u=d.u||{};if(d.k==='n')return;d.t.forEach(function(id){var t=at(id);if(!t)return;
if(d.k==='h'){if(!hov)return;var tm;
function enter(){D.forEach(function(o,j){if(j!==i&&on[j]&&o.k==='h'&&((o.u||{}).set!=null?o.u.set===u.set:!holds(o,t)))set(j,0)});set(i,1)}
t.addEventListener('mouseenter',function(){clearTimeout(tm);if(d.own)return;if(!d.ask)return enter();clearTimeout(d.wait);d.wait=setTimeout(function(){if(d.own||!t.matches(':hover'))return;d.ask=0;enter()},250)});
if(u.head)addEventListener('mousemove',function(e){if(!on[i]||e.clientY>t.getBoundingClientRect().bottom||t.contains(e.target))return;if(!parts(d).some(function(p){return !wraps(d,p)&&p.contains(e.target)}))set(i,0,1)},{passive:true});
if(u.leave){var leave=function(){clearTimeout(tm);tm=setTimeout(function(){var over=parts(d).some(function(e){return e!==document.body&&e!==document.documentElement&&!cover(e)&&e.matches(':hover')&&!(wraps(d,e)&&other(d))});if(!over){set(i,0,1);D.forEach(function(o,j){if(on[j]&&o.k==='c'&&o.t.some(function(x){return d.t.indexOf(x)>=0})&&(window.__pvNoPressStays||!o.np||!more(o,d)))on[j]=false})}},120)};
parts(d).forEach(function(e){if(e!==document.body&&e!==document.documentElement)e.addEventListener('mouseleave',leave)})}}
else{t.setAttribute('data-pv-actc','');t.style.cursor='pointer';
t.addEventListener('click',function(e){e.preventDefault();if(d.own)return;if(!on[i]){D.forEach(function(o,j){if(j!==i&&on[j]&&o.k==='c'&&((o.u||{}).again||(u.set!=null&&(o.u||{}).set===u.set)))set(j,0,1)});set(i,1);theirs(i)}else if(u.again)set(i,0,1)})}})});
// Pick one of several (tabs; interact.mjs): a press on the set's resting control puts every state of the set away.
var rests={};D.forEach(function(d){var u=d.u||{};if(u.set!=null&&u.rest!=null)rests[u.rest]=u.set});
Object.keys(rests).forEach(function(id){var r=at(id);if(r&&D.some(function(o){return o.k==='h'&&(o.u||{}).set===rests[id]})){if(hov)r.addEventListener('mouseenter',function(){D.forEach(function(o,j){if(on[j]&&(o.u||{}).set===rests[id])set(j,0)})})}else if(r){r.style.cursor='pointer';r.addEventListener('click',function(e){e.preventDefault();D.forEach(function(o,j){if(on[j]&&(o.u||{}).set===rests[id])set(j,0,1)})})}});
// (What was found to close only by a second press on its control, or in no way, and lies over that control, closes on Escape too:
// nobody can press a control under a window. Tilezone's "Quick look" product window had no way out by the keyboard,
// and the check's next presses landed on the window, 2026-12-24. window.__pvNoEscAgain switches it off.)
function hid(d){var y=at(d.t[0]);if(!y||window.__pvNoEscAgain)return false;var r=y.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return false;var x=document.elementFromPoint(Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),Math.min(innerHeight-1,Math.max(0,r.top+r.height/2)));return !!x&&x!==y&&!y.contains(x)&&!x.contains(y)&&inside(d,x)}
// (A window that a row of an open menu brought up over it goes first, and alone: Aglaiaco's "USD $", 2026-12-30.)
function overMenu(h){var n=0;D.forEach(function(d,i){if(on[i]&&d.k==='n'&&(d.u||{}).esc&&(!h||parts(d).indexOf(h)>=0)){set(i,0,1);n++}});return n}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!overMenu())D.forEach(function(d,i){var u=d.u||{};if(on[i]&&d.k==='c'&&(u.esc||hid(d)))set(i,0,1)})});
// A menu the site shuts as one of its rows leads to a place on the same page (menu-levels.mjs, u.jump).
if(D.some(function(d){return (d.u||{}).jump}))document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a||a.href.split('#')[0]!==location.href.split('#')[0]||(a.hash||'').length<2)return;D.forEach(function(d,i){if(on[i]&&(d.u||{}).jump&&(inside(d,a)||!a.closest('main,#main,#MainContent,[role=main],footer')))set(i,0,1)})},true);
D.forEach(function(d,i){var c=(d.u||{}).close,b=c&&at(c);if(b)b.addEventListener('click',function(e){e.preventDefault();set(i,0,1)})});
// (Also a press on the see-through layer a window lies on, where Escape closes it: the layer is part of what opened,
// so a press on it counted as "inside", and on a phone, with no Escape key, a window could only be closed by its X.)
function veil(d,n){if(!n||n.nodeType!==1||!cover(n)||parts(d).indexOf(n)<0)return false;var s=getComputedStyle(n),m=/rgba?\\(([^)]+)\\)/.exec(s.backgroundColor),a=m?m[1].split(',')[3]:1;return s.backgroundImage==='none'&&(s.backgroundColor==='transparent'||(a!==undefined&&parseFloat(a)<0.95))}
// (The dark layer behind a menu can be an empty link, "#", which the site's own code keeps from leading anywhere: in the copy
// it shut the menu and took the visitor to the top of the page, Yellowbox's phone menu, 2027-01-02.
// window.__pvNoShadeStays before the script leaves the link be. Yellowbox's X is such a link too, a small one: one
// that names itself a close or a toggle counts as well, off Squarespace, 2027-01-02.)
document.addEventListener('click',function(e){var did=0,a=e.target.closest&&e.target.closest('a[href]'),sh=a&&!window.__pvNoShadeStays&&/^#!?$/.test(a.getAttribute('href').trim())&&(cover(a)||D.some(function(d){return d.np})&&/close|dismiss|toggle/i.test((a.getAttribute('aria-label')||'')+' '+(a.getAttribute('class')||'')));D.forEach(function(d,i){var u=d.u||{};if(on[i]&&d.k==='c'&&(u.esc||u.again||u.out)&&(!inside(d,e.target)||(u.esc&&veil(d,e.target)))){set(i,0,1);did=1}});if(did&&sh)e.preventDefault()},true);
// A button inside what a press added that says it closes ("Close", an x) closes it, whichever way capture found to
// close it: ramp.com's video window was found to close on Escape, so its own X was never looked for and did nothing.
// The same for one that was in the page all along, in a part the press changed (a plugin's window frame, filled on
// each press: Capstones, 2026-12-15); never the control that opened it.
function shuts(d,t){var b=null,byName=false;for(var e=t;e&&e.nodeType===1;e=e.parentNode)if(/^(BUTTON|A)$/.test(e.tagName)||e.getAttribute('role')==='button'){b=e;break}
// A plain box the site made its close control, named so in its class and nothing else (Capital Group's film window:
// "close_modal", a div with a drawn x; found to close on Escape, so on a phone it could not be closed at all,
// 2026-12-23): small, inside what the press changed. window.__pvNoShutBox before the script leaves these out.
// (Or in one word: Rawls' X is a span "closeMenu" in a div "closeicon", around a drawn "icon-close"; a finger on the lines
// shut the menu and one just beside them did not, 2026-12-30. window.__pvNoShutOneWord leaves these out.)
// (Or by its label or a mark alone: Homebred's X is <transition-root aria-label="close" data-off-canvas--close> around a drawn
// cross, and its phone menu could not be shut, 2026-12-30. window.__pvNoShutMark leaves these out.)
if(!b&&!window.__pvNoShutBox)for(var e2=t,k=0;e2&&e2.nodeType===1&&k<4;e2=e2.parentNode,k++){var cn=String(e2.className&&e2.className.baseVal!=null?e2.className.baseVal:e2.className||'');if(/(^|[\\s_-])(close|dismiss)([\\s_-]|$)/i.test(cn)||(!window.__pvNoShutOneWord&&/(^|[\\s_-])(close|dismiss)(menu|nav|drawer|modal|popup|panel|icon|btn|button|x)([\\s_-]|$)/i.test(cn))||(!window.__pvNoShutMark&&(/^\\s*close\\s*$/i.test((e2.getAttribute&&e2.getAttribute('aria-label'))||'')||[].some.call(e2.attributes||[],function(a){return /^data-(.*[-_])?close$/.test(a.name)})))){var q=e2.getBoundingClientRect();if(q.width&&q.width<=160&&q.height<=160){b=e2;byName=true;break}}}
// (A small box that takes the press itself and holds one control, which says it closes: Contour & Kin's <drawer-close-button>
// around a button "Close menu" too small to be hit; its phone menu could not be shut, 2026-12-29.)
if(!b&&!window.__pvNoShutWords)for(var e3=t,j=0;e3&&e3.nodeType===1&&j<3&&!b;e3=e3.parentNode,j++){var q3=e3.getBoundingClientRect();if(q3.width>90||q3.height>90)break;var c3=e3.querySelectorAll('button,a,[role="button"]');if(c3.length===1&&!(e3.textContent||'').replace(c3[0].textContent||'','').trim())b=c3[0]}
if(byName)return !d.t.some(function(x){var y=at(x);return y&&(y===b||b.contains(y)||y.contains(b))})&&inside(d,b);
if(!b||d.t.some(function(x){var y=at(x);return y&&(y===b||b.contains(y)||y.contains(b))})||!inside(d,b))return false;
var l=((b.getAttribute('aria-label')||'')+' '+(b.getAttribute('title')||'')+' '+(b.children.length?'':b.textContent)).toLowerCase();if(/(^|[\\s_-])close|^\\s*[×✕✖x]\\s*$|dismiss/.test(l))return true;
// (Or in the page's own language, or by the name of a mark on it: Premiata's X is a "chiudere" with data-off-canvas--close,
// and its phone menu could not be shut on a phone; Workgroup's says "Menu Chiudi cassetto", and Girlfriend's and Spence's
// say it in the class name alone; Shopify working set, 2026-12-29. window.__pvNoShutWords leaves these out.)
return !window.__pvNoShutWords&&([b.getAttribute('aria-label'),b.getAttribute('title'),b.children.length?'':b.textContent].some(function(t){return t&&t.length<40&&/(^|\\s)(chiud(i|ere)|ferme(r|z)|schlie(ß|ss)en|cerrar|cierra|fechar|sluit(en)?|luk|lukk|stäng|sulje|zamknij|zavřít|zatvoriť|bezárás|închide|kapat|закрыть|закрити|κλείσιμο|閉じる|닫기|关闭|關閉|إغلاق|סגור|סגירה)(?![a-zà-ÿ])/i.test(t.trim())})||[].some.call(b.attributes,function(a){return /^data-(.*[-_])?close$/.test(a.name)})||/(^|[\\s_-])close([\\s_-]|$)/i.test(b.getAttribute('class')||''))}
document.addEventListener('click',function(e){D.forEach(function(d,i){if(on[i]&&d.k==='c'&&!(d.u||{}).close&&shuts(d,e.target)){e.preventDefault();set(i,0,1)}})});
// The same in a sealed part (capture.mjs data-pv-shadow): the close button and the dimmer of a theme's drawer live in
// its shadow tree, where a press is reported as one on the drawer itself.
document.addEventListener('click',function(e){var h=e.target;if(!h||!h.shadowRoot||!h.hasAttribute('data-pv-shadow'))return;var n=e.composedPath()[0];if(!n||n===h||n.nodeType!==1)return;
var b=n.closest('button,[role=button],a'),x=b&&/(^|[\\s_-])close|dismiss/i.test([b.getAttribute('part'),b.getAttribute('aria-label'),b.className&&b.className.baseVal==null?b.className:'',b.textContent].join(' '));
if(!x&&!(cover(n)&&!n.querySelector('slot')))return;if(overMenu(h)){e.preventDefault();return}D.forEach(function(d,i){if(on[i]&&d.k==='c'&&parts(d).indexOf(h)>=0){e.preventDefault();set(i,0,1)}})});
})();</script>`;

// Controls whose press takes the visitor to another place on the page (interact.mjs pressScroll, data-pv-goto): the
// top, the end, or an edge of a marked part (data-pv-goto-at) plus what was left over, found again at this window size;
// "a": a press that opens something and moves the page with it does both, until the control stands "v" px down the window;
// "bar" means the edge stops under whatever stays at the top of the window (a header that follows the scroll).
export const GOTO_SCRIPT = `<script id="preserve-goto">(function(){
addEventListener('click',function(ev){var t=ev.target&&ev.target.closest&&ev.target.closest('[data-pv-goto]');if(!t)return;
var c;try{c=JSON.parse(t.getAttribute('data-pv-goto'))}catch(e){return}
if(c.a){var tb=t.getBoundingClientRect(),up=tb.top+tb.height/2-c.v;if(up>2){window.__pvOwnGo=Date.now()+1500;scrollTo({top:scrollY+up,behavior:'smooth'})}return}
var y;if(c.top)y=0;else if(c.end)y=document.documentElement.scrollHeight;
else{var g=document.querySelector('[data-pv-goto-at="'+c.t+'"]');if(!g)return;var r=g.getBoundingClientRect(),bar=0;
if(c.bar)for(var e=document.elementFromPoint(innerWidth/2,2);e&&e!==document.body;e=e.parentElement)if(/fixed|sticky/.test(getComputedStyle(e).position)){var q=e.getBoundingClientRect();if(q.top<=2&&q.height<innerHeight*0.4)bar=Math.max(bar,q.bottom)}
y=(c.e==='b'?r.bottom:r.top)+scrollY+(c.o||0)-bar}
ev.preventDefault();ev.stopPropagation();scrollTo({top:y,behavior:'smooth'})},true);
})();</script>`;

// Pieces that show once the visitor scrolls down, such as "back to top" buttons (capture.mjs scrollShown,
// data-pv-scrollshow: how far down they show, how they display, whether clicking goes back to the top).
const SCROLL_SHOW_SCRIPT = `<script id="preserve-scroll-show">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-scrollshow]'),function(el){
var c;try{c=JSON.parse(el.getAttribute('data-pv-scrollshow'))}catch(e){return}
var y=Math.max(1,c.y||1)*0.75,on=null;
function set(){var v=scrollY>=y;if(v===on)return;on=v;
if(c.s)for(var n in c.s)el.style[n]=c.s[n][v?1:0];
if(v){if(getComputedStyle(el).display==='none')el.style.display=c.d||'block';el.style.visibility='visible';el.style.opacity='1';el.style.pointerEvents='auto'}
else{el.style.opacity='0';el.style.visibility='hidden';el.style.pointerEvents='none'}}
set();addEventListener('scroll',set,{passive:true});
if(c.top){el.style.cursor='pointer';el.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();scrollTo({top:0,behavior:'smooth'})},true)}
});
})();</script>`;

// A header whose look switches by a class name once the page is scrolled a little way (capture.mjs headerScroll; Jon
// Keen's header turns navy and shows its links past 100 px): each marked class is on from its depth down, off above.
// A mark written "@name=value" is a data attribute that takes that value from its depth down and the value the page was
// saved with above it (Horizon's data-sticky-state). A mark written "!name" is a class that goes off from its depth down.
// One written "~property=value" is a look the site's script writes on the part, on from its depth down (Sully's glass header).
// Parts the site draws only for a range of window widths (capture.mjs widthVariants): each shows inside its range and
// nowhere else. data-pv-wband="from,to", "to" empty for no end.
const HEADER_SCROLL_SCRIPT = `<script id="preserve-header-scroll">(function(){
var E=[];[].forEach.call(document.querySelectorAll('[data-pv-hscroll]'),function(e){try{E.push([e,JSON.parse(e.getAttribute('data-pv-hscroll'))])}catch(x){}});
if(!E.length)return;
function f(){var y=scrollY;E.forEach(function(p){p[1].forEach(function(c){var t=c[0];if(t.charAt(0)==='~'){var j=t.indexOf('='),q=t.slice(1,j),v=t.slice(j+1),st=p[0].style;if(c[2]===undefined)c[2]=st.getPropertyValue(q)===v?null:st.getPropertyValue(q);if(y>=c[1])st.setProperty(q,v);else if(st.getPropertyValue(q)===v){if(c[2])st.setProperty(q,c[2]);else st.removeProperty(q)}return}if(t.charAt(0)==='!'){p[0].classList.toggle(t.slice(1),y<c[1]);return}if(t.charAt(0)!=='@'){p[0].classList.toggle(t,y>=c[1]);return}
var k=t.indexOf('='),a=t.slice(1,k),on=t.slice(k+1);if(c[2]===undefined)c[2]=p[0].getAttribute(a)===on?null:p[0].getAttribute(a);
if(y>=c[1])p[0].setAttribute(a,on);else if(p[0].getAttribute(a)===on){if(c[2]===null)p[0].removeAttribute(a);else p[0].setAttribute(a,c[2])}})})}
addEventListener('scroll',f,{passive:true});f()})();</script>`;

// Navigation that follows the scroll (capture.mjs scrollSpy; ilovecreatives' index dots, manual review 2026-12-03):
// each marked element (data-pv-spy) takes the class names it had on the live page at this point of the scroll. Its
// switches are tied to the page's sections (data-pv-spyt, in order): each one so many window heights after a section
// starts, measured in this window, so they stay with their sections at any window size. The root names the whole
// set (data-pv-spys), which our own stylesheet's rules for each point of the scroll are keyed on (own-css.mjs).
// A name written "[attribute=value]" is an attribute the page switched along with its classes (a header that also
// flips data-header-transparent when it sticks): set when on, taken off when off unless another value has taken over.
// A section is found by its own number, not by its place among the marked ones: a carousel that copies a slide to loop
// copies the mark with it, and counting places then put every later switch one section late (a dark section lost its
// backdrop, 2026-12-22). Of two with one number the one not hidden from readers is the page's own.
// A switch the live page reached only after some scrolling (its fourth number, the depth it was seen at, is above 0)
// does not fire with the page at its very top. A store's header was see-through until the page passed its
// announcement bar; with the bar dropped the section started at 0, the switch was "reached" at rest, and the copy
// opened with a solid header (Yellowbox Shoes, 2026-12-23).
const SPY_SCRIPT = `<script id="preserve-spy">(function(){
var T=[];[].forEach.call(document.querySelectorAll('[data-pv-spyt]'),function(t){var k=+t.getAttribute('data-pv-spyt');if(!(k>=0))return;
if(!T[k]||(T[k].closest('[aria-hidden="true"]')&&!t.closest('[aria-hidden="true"]')))T[k]=t});
var E=[];[].forEach.call(document.querySelectorAll('[data-pv-spy]'),function(e){try{E.push([e,JSON.parse(e.getAttribute('data-pv-spy'))])}catch(x){}});
if(!E.length)return;
function set(){var y=scrollY,top=[],key=[];T.forEach(function(t,k){top[k]=t.getBoundingClientRect().top+y});
E.forEach(function(p){var e=p[0],c=p[1],s=c.s0;c.b.forEach(function(b){if(top[b[0]]!=null&&y>=Math.max(b[3]>0?1:0,top[b[0]]+b[1]*innerHeight))s=b[2]});key.push(s.join(' '));
[0,1].forEach(function(w){c.v.forEach(function(x){var on=s.indexOf(x)>=0;if(on!=w)return;var m=/^\\[([\\w-]+)=([\\w-]*)\\]$/.exec(x);if(!m){if(e.classList.contains(x)!==on)e.classList.toggle(x,on)}else if(on){if(e.getAttribute(m[1])!==m[2])e.setAttribute(m[1],m[2])}else if(e.getAttribute(m[1])===m[2])e.removeAttribute(m[1])})})});
document.documentElement.setAttribute('data-pv-spys',key.join('|'))}
var q=0;function tick(){if(q)return;q=requestAnimationFrame(function(){q=0;set()})}
function go(){set();addEventListener('scroll',tick,{passive:true});addEventListener('resize',tick);addEventListener('load',tick)}
if(window.__pvSpyOpen==null||scrollY>0)return go();
E.forEach(function(p){getComputedStyle(p[0]).opacity});requestAnimationFrame(function(){requestAnimationFrame(go)});setTimeout(function(){if(document.documentElement.getAttribute('data-pv-spys')===window.__pvSpyOpen)go()},1500);
})();</script>`;
// Names such a part carries at the top of the page that the page as it was sent does not have: the site's own script
// puts them on as the page opens, so the photos of the first screen slide in, and in the copy they were just there while
// the ones further down slid in (60-site test, 2026-12-29). Noted beside the switches (`o`); own-css.mjs writes the look
// before them and names it on the root in the head, and the stand-in above puts the names on. Only parts found by their
// own id in the page as sent. PRESERVE_OFF=opensWith
export function opensWith($, sent) {
  if (!sent || ruleOff('opensWith')) return 0;
  const S = cheerio.load(sent); let n = 0;
  $('[data-pv-spy][id]').each((_, el) => { try {
    const c = JSON.parse($(el).attr('data-pv-spy')); if (!c.s0?.length) return;
    const was = S('[id]').filter((_, e) => S(e).attr('id') === $(el).attr('id')); if (was.length !== 1) return;
    const o = c.s0.filter((x) => x[0] !== '[' && !was.hasClass(x)); if (!o.length) return;
    c.o = o; $(el).attr('data-pv-spy', JSON.stringify(c)); n++;
  } catch { /* not ours */ } });
  return n;
}

// Films that play only under the pointer (capture.mjs hoverVideos, data-pv-vhov): each plays, silently, while the
// pointer is on it, and stops when it leaves. Not on Squarespace copies (capture marks none there).
export const VHOV_SCRIPT = `<script id="preserve-vhov">(function(){
var v=[].slice.call(document.querySelectorAll('video[data-pv-vhov]'));if(!v.length)return;
v.forEach(function(x){x.muted=true;try{x.pause()}catch(_){}});
var q=0,px=-1,py=-1;
function set(){q=0;v.forEach(function(x){var r=x.getBoundingClientRect(),on=px>=r.left&&px<=r.right&&py>=r.top&&py<=r.bottom&&r.width>0;
try{if(on){if(x.paused){var p=x.play();if(p&&p.catch)p.catch(function(){})}}else if(!x.paused)x.pause()}catch(_){}})}
function at(e){px=e.clientX;py=e.clientY;if(!q)q=requestAnimationFrame(set)}
addEventListener('mousemove',at,{passive:true});addEventListener('mouseover',at,{passive:true});
document.documentElement.addEventListener('mouseleave',function(){px=py=-1;if(!q)q=requestAnimationFrame(set)});
addEventListener('scroll',function(){if(!q)q=requestAnimationFrame(set)},{passive:true});
})();</script>`;

// Films a loader plays only while they are in the window (capture.mjs fillEmptiedVideos, data-pv-vio): each plays,
// silently, once a quarter of it shows, and stops when it leaves. Not on Squarespace copies (capture marks none there).
// "Leaves" is the whole of it: one that plays goes on while any of it shows. A first-screen film (airconhireaus.com.au,
// Webflow clean test, 2026-12-26) stopped in the copy as soon as under a quarter of it was left in the window, while
// the live one's last strip went on playing under the next part, and the copy was held as frozen there.
// window.__pvVioQuarterStop = true: stops under a quarter, as before.
export const VIO_SCRIPT = `<script id="preserve-vio">(function(){
var v=[].slice.call(document.querySelectorAll('video[data-pv-vio]'));if(!v.length||!window.IntersectionObserver)return;
var old=!!window.__pvVioQuarterStop;var io=new IntersectionObserver(function(es){es.forEach(function(e){var x=e.target;try{if(old?e.isIntersecting:e.intersectionRatio>=0.25){x.muted=true;var p=x.play();if(p&&p.catch)p.catch(function(){})}else if(old||!e.isIntersecting)x.pause()}catch(_){}})},{threshold:old?0.25:[0,0.25]});
v.forEach(function(x){x.muted=true;io.observe(x)});
})();</script>`;


// A play button beside one film (capture.mjs markPlayButtons, data-pv-vplay on the button, data-pv-vbtn on the film):
// a press starts the film, the next stops it. A button the site hid once its film loaded (data-pv-vplay="h") hides
// again while the film plays, and a press on the playing film stops it and brings the button back. Not on Squarespace
// copies (capture marks none there).
export const PLAYBTN_SCRIPT = `<script id="preserve-play-buttons">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-vplay]'),function(b){
var h=b,v=null;for(var i=0;i<3&&h.parentElement&&!v;i++){h=h.parentElement;v=h.querySelector('video[data-pv-vbtn]')}
if(!v)return;
var hid=b.getAttribute('data-pv-vplay')==='h';
function tog(){try{if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){});if(hid)b.style.setProperty('display','none')}else{v.pause();if(hid)b.style.removeProperty('display')}}catch(_){}}
b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();tog()},true);
if(hid)v.addEventListener('click',function(){if(!v.paused)tog()});
});
})();</script>`;

// A film a visitor starts by its play button (capture.mjs posterFilms): the part as it stood before the press is
// marked data-pv-film with its button data-pv-film-b; the part as it stood after, film and all, waits hidden beside it
// (data-pv-film-on). A press of the button swaps the two and starts the film. Other platforms (capture marks none on
// Squarespace).
export const FILM_SCRIPT = `<script id="preserve-film">(function(){
document.addEventListener('click',function(ev){var t=ev.target,b=t&&t.closest&&t.closest('[data-pv-film-b]');if(!b)return;
var h=b.closest('[data-pv-film]');if(!h)return;var a=document.querySelector('[data-pv-film-on="'+h.getAttribute('data-pv-film')+'"]');if(!a)return;
ev.preventDefault();ev.stopPropagation();h.style.setProperty('display','none','important');
var d=a.getAttribute('data-pv-film-d');a.style.removeProperty('display');if(d)a.style.setProperty('display',d);
var v=a.querySelectorAll('video[data-pv-film-v]');for(var i=0;i<v.length;i++){try{var p=v[i].play();if(p&&p.catch)p.catch(function(){})}catch(_){}}
},true);
})();</script>`;

// A header the player pins as the page moves is saved unpinned: the capture leaves the page at its top after a step up,
// and a theme that only lets go on the next step down is saved with its "pinned" names still on, so the copy's header
// stood over the page from the first pixel and never left (Mycurestore, 2026-12-28). The names each such part had before
// the page had moved go back on it. Other platforms. PRESERVE_OFF=dirRestLooks
export function dirRestLooks($) {
  let n = 0;
  $('[data-pv-dir]').each((_, e) => {
    let h; try { h = JSON.parse($(e).attr('data-pv-dir')).hold; } catch { return; } if (!h) return;
    const was = $(e).attr('class') || '';
    for (const k of h.on || []) $(e).removeClass(k); for (const k of h.off || []) $(e).addClass(k);
    if (($(e).attr('class') || '') !== was) n++;
  });
  return n;
}

// Parts held by the window that turn with the way the page is moving (capture.mjs scrollDirection, data-pv-dir): a
// header that slides away on the way down and back on the way up. Going down past the noted depth plays the recorded
// "down" movement and holds its end; going up plays the "up" movement and then lets the part be as saved. At rest
// while our checks compare pictures. A part the window only takes hold of further down (c.hold) is pinned from the first
// time it leaves until the page is back at its top, with the class names it had then; one pinned only while the page
// goes up (c.hold.flip) is pinned for that way alone. Visitors who ask for less motion get the two looks without the movement.
// (kept: once back, the part is let go and stands as the page has it there. Where a class name that comes with the
// depth alone puts it away again, it is kept where the step up brought it until the page is at its top or goes down:
// Hadrian's header slid back and jumped away half a second later, on every step up, 2026-12-28. window.__pvNoUpKept)
// (lets, other platforms: a part that has faded away whole, and the holders it fills, let presses through to the page
// under them until it is back, as the site's own script has it: Little Cup's unseen bar went on taking the taps along
// the top of every screen, 2026-12-28. PRESERVE_OFF=dirGoneLets)
// (__pvOwnGo: a menu button low on the first screen opens its menu and moves the page up to it, GOTO_SCRIPT's "a". That
// move is the button's, not the visitor going down the page, and the header holding the open menu stays: Little Amps'
// slid away with the menu's Close row, 2027-01-01)
const DIR_SCRIPT = `<script id="preserve-dir">(function(){
if(window.__pvStill)return;var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var L=[];[].forEach.call(document.querySelectorAll('[data-pv-dir]'),function(e){var c;try{c=JSON.parse(e.getAttribute('data-pv-dir'))}catch(x){return}if(e.animate&&c&&c.dn&&c.up)L.push({e:e,c:c,s:0,a:null})});
if(!L.length)return;var y0=scrollY;
function play(o,m,hold,then){if(o.a){try{o.a.cancel()}catch(x){}}var a=o.a=o.e.animate(m.k,{duration:calm?1:m.d,fill:'both',easing:'linear'});if(!hold)a.onfinish=function(){if(o.a===a){a.cancel();o.a=null;if(then)then();else kept(o,m)}}}
function ty(t){var n=/matrix\\(([^)]*)\\)/.exec(t||'');return n?+n[1].split(',')[5]:0}
function kept(o,m){var t=(m.k[m.k.length-1]||{}).transform;if(t==null||scrollY<=0||window.__pvNoUpKept||Math.abs(ty(getComputedStyle(o.e).transform)-ty(t))<3)return;
var f={transform:ty(t)?t:'none'};o.a=o.e.animate([f,f],{duration:1,fill:'both'});o.r=1}
function hold(o,on){var h=o.c.hold,s=o.e.style,c=o.e.classList;if(!h||!!o.h===!!on)return;o.h=on;
(h.on||[]).forEach(function(k){c[on?'add':'remove'](k)});(h.off||[]).forEach(function(k){c[on?'remove':'add'](k)});
if(on){s.setProperty('position','sticky','important');s.setProperty('top',h.top,'important');if(h.z!=='auto')s.setProperty('z-index',h.z,'important')}else['position','top','z-index'].forEach(function(p){s.removeProperty(p)})}
var G=0;function lets(o,on){if(!G||!!o.g===!!on)return;var k=o.c.dn.k,z=k[k.length-1]||{};if(on&&(z.opacity==null||+z.opacity!==0))return;
if(!on){o.g.forEach(function(p){if(p[1])p[0].style.setProperty('pointer-events',p[1],p[2]);else p[0].style.removeProperty('pointer-events')});o.g=null;return}
o.g=[];for(var h=o.e,i=0,t=o.e.offsetHeight;h&&h!==document.body&&i<5;h=h.parentElement,i++){if(h!==o.e&&h.offsetHeight>t+4)break;o.g.push([h,h.style.getPropertyValue('pointer-events'),h.style.getPropertyPriority('pointer-events')]);h.style.setProperty('pointer-events','none','important')}}
function upd(){var y=scrollY,d=y-y0;if(!d)return;y0=y;if(d>0&&window.__pvOwnGo>Date.now())return;L.forEach(function(o){var f=o.c.hold&&o.c.hold.flip;
if(d>0&&y>o.c.y&&!o.s){o.s=1;if(!f){hold(o,1);play(o,o.c.dn,1)}else if(o.h)play(o,o.c.dn,0,function(){hold(o,0)})}
else if((d<0||y<=0)&&o.s){o.s=0;if(f&&y>0)hold(o,1);play(o,o.c.up,0)}
lets(o,o.s);
if(y<=0){hold(o,0);if(o.r&&o.a&&!o.s){o.a.cancel();o.a=null}}if(d>0)o.r=0})}
var q=0;addEventListener('scroll',function(){if(!q){q=1;requestAnimationFrame(function(){q=0;upd()})}},{passive:true});
})();</script>`;

export const dirScript = () => (otherPlatform() && !ruleOff('dirGoneLets') ? DIR_SCRIPT.replace('var G=0;', 'var G=1;') : DIR_SCRIPT);

// Class names the page's root carries only while the page moves one way (capture.mjs pageDirection, data-pv-pdir): put on
// and taken off as the visitor scrolls, and the way named on the root (data-pv-pd: u or d) for our own stylesheet's
// rules. At the page's very top it is as saved.
export const PDIR_SCRIPT = `<script id="preserve-pdir">(function(){
if(window.__pvStill)return;var E=[],y0=scrollY,w='';[].forEach.call(document.querySelectorAll('html[data-pv-pdir],body[data-pv-pdir]'),function(e){try{var c=JSON.parse(e.getAttribute('data-pv-pdir'));E.push([e,c,c.u.concat(c.d).filter(function(x){return e.classList.contains(x)})])}catch(x){}});
if(!E.length)return;
function set(n){if(n===w)return;w=n;E.forEach(function(p){var on=n==='u'?p[1].u:n==='d'?p[1].d:p[2];p[1].u.concat(p[1].d).forEach(function(x){p[0].classList.toggle(x,on.indexOf(x)>=0)})});
if(n)document.documentElement.setAttribute('data-pv-pd',n);else document.documentElement.removeAttribute('data-pv-pd')}
var q=0;addEventListener('scroll',function(){if(q)return;q=requestAnimationFrame(function(){q=0;var y=scrollY,d=y-y0;y0=y;if(y<=0)set('');else if(d)set(d<0?'u':'d')})},{passive:true});
})();</script>`;

// Links within the page glide to their place, as they did on the live page (capture.mjs scrollSpy notes it on the root,
// data-pv-glide). Not for visitors who ask for less motion; a click another script already handled is left alone.
const GLIDE_SCRIPT = `<script id="preserve-glide">(function(){
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
document.addEventListener('click',function(ev){if(ev.defaultPrevented||ev.button||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return;
var a=ev.target&&ev.target.closest&&ev.target.closest('a[href^="#"]');if(!a)return;var id=a.getAttribute('href').slice(1);if(!id)return;
var t=null;try{t=document.getElementById(decodeURIComponent(id))}catch(x){}if(!t)return;
ev.preventDefault();t.scrollIntoView({behavior:'smooth',block:'start'});try{history.pushState(null,'','#'+id)}catch(x){}});
})();</script>`;

// Pointer followers (hello world studio's 3D cursor, not crispy enough's little pictures over some blocks; 2026-11-13):
// capture finds what moves with the mouse and marks it (capture.mjs pointerFollowers, data-pv-pointer; the block that
// shows it, data-pv-ptrig). Ours moves it with the pointer, shows it only over its block when it has one (over a link
// it takes the size, colour or classes it took live: c.hov), and hides the
// arrow where the site did. Hidden until the pointer moves, and never on touch screens, which have no pointer.
// When the site's own code still runs in the copy and already moves it (Colour Brave's cursor plugin, Dec 5: both moved
// it, so the dot sat off the pointer), ours steps aside: on the first move it checks whether the follower moved by
// itself and, if so, leaves it to the site's code.
// Numbers the site's own code counts up or rewrites when the page opens (capture.mjs noteCountedNumbers). Where the copy
// keeps code of the site's, the number starts as the page was sent, for that code to count again as on the live page.
// Should nothing have touched it four seconds after it came into view, it is given the text the capture saw.
const NUM_SCRIPT = `<script id="preserve-numbers">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-num]'),function(el){
var end=el.getAttribute('data-pv-num'),t0=el.textContent,done=false,timer=null,io;
var mo=new MutationObserver(function(){if(el.textContent!==t0){done=true;mo.disconnect();io&&io.disconnect();clearTimeout(timer)}});
mo.observe(el,{childList:true,characterData:true,subtree:true});
io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&!timer&&!done)timer=setTimeout(function(){io.disconnect();if(!done&&el.textContent===t0){mo.disconnect();el.textContent=end}},4000)})});
io.observe(el)})})()</script>`;
// A number the live page counts up when it comes into view (capture.mjs noteCountUps: data-pv-count holds the text it
// starts from, how long it takes and where it stood at each tenth of the time). Counted again here with our own code,
// written the way the end value is written (decimals, separators, signs around it). Once only, when it comes into view;
// left at its end value for a visitor who asked for less motion, and left alone as soon as other code writes the number.
const COUNT_SCRIPT = `<script id="preserve-count">(function(){
var els=document.querySelectorAll('[data-pv-count]');if(!els.length||!window.IntersectionObserver)return;
if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)return;
function shape(t){var m=t.match(/^([^0-9]*)([0-9][0-9.,\\s\\u00a0'\\u2019]*)([^0-9]*)$/);if(!m)return null;var b=m[2],tail=b.match(/[\\s\\u00a0]*$/)[0];b=b.slice(0,b.length-tail.length);
var last=Math.max(b.lastIndexOf('.'),b.lastIndexOf(',')),dec=0,ds='',ip=b;if(last>=0&&b.length-last-1!==3){dec=b.length-last-1;ds=b.charAt(last);ip=b.slice(0,last)}
var g=ip.match(/[^0-9]/);return{pre:m[1],suf:tail+m[3],dec:dec,ds:ds,gs:g?g[0]:'',v:parseFloat(ip.replace(/[^0-9]/g,'')+(dec?'.'+b.slice(last+1):''))}}
[].forEach.call(els,function(el){
var d;try{d=JSON.parse(el.getAttribute('data-pv-count'))}catch(e){return}
var w=document.createTreeWalker(el,4),n,at=null,many=false;while((n=w.nextNode()))if(/[0-9]/.test(n.nodeValue)){if(at)many=true;at=n}if(!at||many)return;
var end=at.nodeValue,E=shape(end.trim()),F=shape(String(d.f).trim());if(!E||!F||!(d.ms>0)||!isFinite(E.v)||!isFinite(F.v))return;
var lead=end.match(/^\\s*/)[0],trail=end.match(/\\s*$/)[0],P=[0].concat(d.p||[],[1]);
function text(v){var s=Math.abs(v).toFixed(E.dec).split('.'),i=s[0];if(E.gs)i=i.replace(/\\B(?=(\\d{3})+$)/g,E.gs);return lead+E.pre+i+(E.dec?E.ds+s[1]:'')+E.suf+trail}
function pace(f){var x=f*(P.length-1),k=Math.min(P.length-2,Math.floor(x));return P[k]+(P[k+1]-P[k])*(x-k)}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;io.disconnect();
if(!at.isConnected||at.nodeValue!==end)return;var t0=null,mine=text(F.v);at.nodeValue=mine;
(function step(now){if(!at.isConnected||at.nodeValue!==mine)return;if(t0===null)t0=now;var f=Math.min(1,(now-t0)/d.ms);
if(f>=1){at.nodeValue=end;return}mine=text(F.v+(E.v-F.v)*pace(f));at.nodeValue=mine;requestAnimationFrame(step)})(performance.now())})});
io.observe(el)})})()</script>`;
// -> how many numbers the copy will count. Not one the site's own kept code counts again itself (countedNumbers).
export function countUps($) {
  $('[data-pv-scr-n]').removeAttr('data-pv-count');
  let n = 0;
  $('[data-pv-count]').each((_, el) => { const e = $(el); if (e.is('[data-pv-num]') || e.find('[data-pv-num]').length || e.closest('[data-pv-num]').length) { e.removeAttr('data-pv-count'); return; } n++; });
  if (n) $('body').append(COUNT_SCRIPT);
  return n;
}
// -> how many numbers were set back to the page as sent. A figure the capture saw at nought where the page was sent
// with a value had not counted yet: it gets no saved text to fall back on.
export function countedNumbers($) {
  // (Not the number that tells where a sliding row stands: the row's own player writes it, scrollers.mjs.)
  $('[data-pv-scr-n]').removeAttr('data-pv-num0');
  const marked = $('[data-pv-num0]'); if (!marked.length) return 0;
  const runs = $('script').toArray().some((el) => !/^preserve-/.test($(el).attr('id') || '') && /^(|module|text\/javascript|application\/javascript)$/.test(($(el).attr('type') || '').trim().toLowerCase()));
  // Set back only for code that can write it: where every script kept is a small one written in the page itself, and none
  // of them names the number's box or what holds it, nothing will count it. Ivankyo's "8,654 trees funded", which an
  // add-on fetches, read "0" in the copy until it had been in view four seconds, beside five kept scripts about the menu
  // and the back-to-top button (Shopify held-back stores, 2026-12-30). Other platforms. PRESERVE_OFF=numbersNamed
  const kept = $('script').toArray().filter((el) => !/^preserve-/.test($(el).attr('id') || ''));
  const code = otherPlatform() && !ruleOff('numbersNamed') && !kept.some((el) => $(el).attr('src')) ? kept.map((el) => $(el).text()).filter((t) => /textContent|innerText|innerHTML|nodeValue|\.(text|html)\(/.test(t)).join('\n') : null;
  const named = (e) => { if (code == null) return true; let x = e; for (let k = 0; k < 3 && x.length && !x.is('body'); k++, x = x.parent()) { const a = x[0].attribs || {}; if ([a.id, ...(a.class || '').split(/\s+/), ...(k ? [] : Object.keys(a).filter((q) => /^data-(?!pv-)/.test(q)))].some((w) => w && w.length > 2 && code.includes(w))) return true; } return false; };
  const dg = (t) => t.replace(/\D/g, ''); let n = 0;
  marked.each((_, el) => {
    const e = $(el), t0 = e.attr('data-pv-num0'), end = e.text().trim(); e.removeAttr('data-pv-num0');
    if (!runs || !named(e)) return;
    // Written into the innermost box where the number sits in a chain of single boxes, so those keep their looks.
    let at = e; while (at.children().length === 1 && at.text().trim() === at.children().first().text().trim()) at = at.children().first();
    if (at.children().length) return;
    at.text(t0); n++; if (dg(t0) === dg(end) || /[1-9]/.test(end)) e.attr('data-pv-num', end);
  });
  if ($('[data-pv-num]').length) $('body').append(NUM_SCRIPT);
  return n;
}
// Text the site's own code splits into lines when the page opens (capture.mjs noteSplitText). Where the copy keeps code
// of the site's, the text starts as the page was sent, for that code to split once as on the live page. The boxes the
// code then makes get the site's own rules (own-css.mjs, "splitBoxes"). -> how many texts were set back.
// The code kept is not always the code that splits: Fondation Rilke's copy keeps six small scripts of the owner's
// (the year in the footer, opening hours) and not the one that splits its quote into lines, so the quote stood there
// unsplit, without the blue bands behind its lines and without their slide-in (found by the entrance check,
// 2026-12-12). So the split text as saved is carried along, and put back where nothing splits it (own-css.mjs).
export function splitText($) {
  const marked = $('[data-pv-split0]'); if (!marked.length) return 0;
  const runs = $('script').toArray().some((el) => !/^preserve-/.test($(el).attr('id') || '') && /^(|module|text\/javascript|application\/javascript)$/.test(($(el).attr('type') || '').trim().toLowerCase()));
  let n = 0;
  marked.each((_, el) => {
    const e = $(el), sent = e.attr('data-pv-split0'); e.removeAttr('data-pv-split0');
    if (!runs) return;
    // The split text as saved travels along (data-pv-split1): where no code of the site's that the copy keeps splits
    // the text after all, the stylesheet step (own-css.mjs splitBack) puts it back.
    const split = e.html();
    e.html(sent); e.attr('data-pv-split', ''); e.attr('data-pv-split1', split); e.attr('data-pv-splitn', n + ':' + e.find('*').length); n++;
  });
  return n;
}
// A follower the site lets trail the pointer (data-pv-pointer "lag": seconds and easing, from the transition on the
// property the site moves it by) trails it here too, and one that grows by its transform or gains a border over links
// ("hov" sc, bd) does so here: Capital Group's circle stuck to the pointer rigidly and never grew (2026-12-23).
const POINTER_SCRIPT = `<script id="preserve-pointer">(function(){
if(!(window.matchMedia&&matchMedia('(hover: hover) and (pointer: fine)').matches))return;
var css='';
[].forEach.call(document.querySelectorAll('[data-pv-pointer]'),function(el){
var c;try{c=JSON.parse(el.getAttribute('data-pv-pointer'))}catch(e){return}
var trigs=c.on!=null?[].slice.call(document.querySelectorAll('[data-pv-ptrig="'+c.on+'"]')):[],trig=trigs[0]||null;if(c.on!=null&&!trig)return;
if(c.cur==='none'){var t=trig?'[data-pv-ptrig="'+c.on+'"]':'body>:not([id^="preserve"]):not([class*="preserve"])';css+=(trig?'':'html,body,')+t+','+t+' *{cursor:none!important}'}
var tv=el.style.transition,vv=el.style.visibility,base=null,on=false;el.style.transition='none';el.style.visibility='hidden';
var wr=c.wrap?el.parentElement:null,wo=wr&&wr.style.opacity,wt=wr&&wr.style.transform;
function show(){if(on)return;on=true;if(wr){wr.style.transition='none';wr.style.opacity='1';wr.style.transform='none';wr.style.visibility='visible';el.style.position='absolute'}if(getComputedStyle(el).display==='none')el.style.display='block';el.style.visibility='visible';el.style.opacity='1'}
function hide(){on=false;el.style.visibility='hidden';if(wr){wr.style.opacity=wo;wr.style.transform=wt}}
var sx=function(){return c.pg?scrollX:0},sy=function(){return c.pg?scrollY:0},h=c.hov,over=null,lag=c.lag&&c.lag[0]>0?c.lag:null,lagOn=false,corr={},bt=el.style.transform||'';
function look(o){if(!h||o===over)return;over=o;if(h.w!==h.lw||h.h!==h.lh){el.style.width=o?h.lw:h.w;el.style.height=o?h.lh:h.h}if(h.bg!==h.lbg)el.style.backgroundColor=o?h.lbg:h.bg;
(h.add||[]).forEach(function(k){k=k.replace(/^sqsp?-/,'ps-').replace(/^tweak-/,'tw-');el.classList.toggle(k,o)});
if(h.sc)el.style.transform=bt+(o?' scale('+h.sc+')':'');if(h.bd)el.style.border=o?h.bd[1]:h.bd[0]}
function place(e){show();if(!base){el.style.left='0px';el.style.top='0px';el.style.right='auto';el.style.bottom='auto';var r=el.getBoundingClientRect();base={x:r.left+sx(),y:r.top+sy()}}
look(!!(e.target&&e.target.closest&&e.target.closest('a,button,[role="button"]')));el.style.left=((c.ax!=null?c.ax*e.clientX+c.bx:e.clientX+c.dx)+sx()-base.x)+'px';el.style.top=((c.ay!=null?c.ay*e.clientY+c.by:e.clientY+c.dy)+sy()-base.y)+'px';
if(c.cx!=null&&!lag){var q=el.getBoundingClientRect();el.style.left=(parseFloat(el.style.left)+e.clientX+c.cx-(q.left+q.width/2))+'px';el.style.top=(parseFloat(el.style.top)+e.clientY+c.cy-(q.top+q.height/2))+'px'}
if(c.cx!=null&&lag){var ky=over?1:0,k2=corr[ky];if(!k2){var t0=el.style.transition;el.style.transition='none';var q2=el.getBoundingClientRect();k2=corr[ky]=[e.clientX+c.cx-(q2.left+q2.width/2),e.clientY+c.cy-(q2.top+q2.height/2)];el.style.left=(parseFloat(el.style.left)+k2[0])+'px';el.style.top=(parseFloat(el.style.top)+k2[1])+'px';void el.offsetWidth;el.style.transition=t0}
else{el.style.left=(parseFloat(el.style.left)+k2[0])+'px';el.style.top=(parseFloat(el.style.top)+k2[1])+'px'}}
if(lag&&!lagOn){lagOn=true;void el.offsetWidth;var tt=lag[0]+'s '+lag[1];el.style.transition='left '+tt+',top '+tt+',transform '+tt+',border-width '+tt}}
var tgts=trig?trigs:[document],outs=trig?trigs:[document.documentElement];
function first(e){tgts.forEach(function(g){g.removeEventListener('pointermove',first)});var r0=el.getBoundingClientRect(),x=e.clientX,y=e.clientY,t=e.target;
setTimeout(function(){var r1=el.getBoundingClientRect();
if(Math.abs(r1.left-r0.left)>2||Math.abs(r1.top-r0.top)>2){el.style.transition=tv;el.style.visibility=vv;return}
place({clientX:x,clientY:y,target:t});tgts.forEach(function(g){g.addEventListener('pointermove',place)});outs.forEach(function(g){g.addEventListener('pointerleave',hide)});addEventListener('resize',function(){base=null})},0)}
tgts.forEach(function(g){g.addEventListener('pointermove',first)});
});
if(css){var st=document.createElement('style');st.textContent=css;document.head.appendChild(st)}
})();</script>`;

// Squarespace's "film grain" image effect (field theory, 2026-11-10): the picture under a fine noise that flickers. The
// capture keeps the picture with one frame of grain in it (data-pv-fx="film-grain"); ours lays a few frames of our own
// noise over it (made here from a fixed seed, so every visit is the same) and steps through them, so it flickers as
// live. Still for visitors who ask for less motion and while our checks compare pictures.
// On an image block (data-pv-grainmask) the grain is masked to the picture's drawn parts, as live, where it is part of
// the picture: Xanadu's wordmark has no grain on the see-through parts around the letters.
// Strength and grain size are matched to the live effect (2026-11-11: frame-to-frame change ~4.6 levels, grains ~1.5 px);
// the first version drew sub-pixel grains so faint they averaged out and no one could see the flicker.
// Each step picks another frame and shifts it by a random amount, so the grain never repeats: stepping through the six
// frames in turn came back to the same picture every 540 ms, and the motion check's pictures two seconds apart caught
// the same frame twice and called Field Theory's phone hero frozen (58-site run m8, 2026-11-30).
const GRAIN_SCRIPT = `<script id="preserve-grain">(function(){
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,S=160,N=6,seed=7,urls=[];
// A section background: drawn the way the live effect draws it (Field Theory's hero, Jeremy's review 2026-11-30), our own
// code: the clean picture, cover-fitted at its focal point, each pixel times 1+g*0.5*(luma*0.75-1), g fresh 3D simplex
// noise every frame at a random point per pixel; drawn at up to 1.5 pixels per CSS pixel, as live.
// Squarespace's defaults for a section's film grain: intensity 50, shadow 0, speed 30 (time +0.003 a frame).
// A picture in an image block with the effect is drawn the same way, from the block's own settings (data-pv-grain:
// intensity, shadow, speed): live uses one drawing for both, and our laid-over noise was a third as strong there, so
// a template's grainy photographs came out smooth (spot check 4, 2026-12-19). The drawing stands exactly over the
// picture, cover-fitted as the picture is, and keeps the picture's see-through parts see-through. A picture fitted any
// other way keeps the laid-over noise. A background that was photographed twice (the still the site keeps while the
// section is off screen, and the live one beside it) gets one drawing, not two.
var GV='attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
var GF='precision highp float;varying vec2 v;uniform sampler2D T;uniform vec2 R,I,F;uniform float t,amt,dep;'+
'float hh(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}'+
'vec3 gd(vec3 c){float a=hh(c)*6.2831853,z=hh(c+19.19)*2.-1.,r=sqrt(max(0.,1.-z*z));return vec3(r*cos(a),r*sin(a),z);}'+
'float sx(vec3 p){vec3 i=floor(p+dot(p,vec3(1./3.))),x0=p-i+dot(i,vec3(1./6.));vec3 g=step(x0.yzx,x0.xyz),l=1.-g,i1=min(g,l.zxy),i2=max(g,l.zxy);'+
'vec3 x1=x0-i1+1./6.,x2=x0-i2+1./3.,x3=x0-.5;vec4 w=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);w*=w;w*=w;'+
'return 42.*dot(w,vec4(dot(gd(i),x0),dot(gd(i+i1),x1),dot(gd(i+i2),x2),dot(gd(i+1.),x3)));}'+
'float rn(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}'+
'void main(){vec2 w=vec2(v.x,1.-v.y);float ar=R.x/R.y,ri=I.x/I.y;vec2 sc=ri>ar?vec2(ar/ri,1.):vec2(1.,ri/ar);'+
'vec4 c=texture2D(T,clamp(F+(w-F)*sc,0.,1.));vec2 u=w*R;float r=rn(u+t);float g=sx(vec3(u,r)+r);'+
'float l=dot(c.rgb,vec3(.299,.587,.114));gl_FragColor=vec4(c.rgb*(1.+g*amt*(-1.+dep+l*.75)),c.a);}';
function gl2(im){var box=im.parentNode,own=im.hasAttribute('data-pv-grainmask'),sec=!own&&box&&box.closest('.section-background'),src=own?im:sec&&sec.querySelector('img.background-image-fx');if(!src||!box)return false;
if(own&&getComputedStyle(im).objectFit!=='cover')return false;
if(!own&&box.__pvGrain){im.style.visibility='hidden';return true}
var o={};try{o=JSON.parse(im.getAttribute('data-pv-grain')||'{}')||{}}catch(e){}
var amt=isFinite(+o.i)&&o.i!=null?+o.i/100:.5,dep=isFinite(+o.sh)&&o.sh!=null?+o.sh/100:0,step=isFinite(+o.v)&&o.v!=null?+o.v/10000:.003;
var cv=document.createElement('canvas'),gl=null;cv.setAttribute('aria-hidden','true');cv.setAttribute('data-pv-grain2','');
cv.style.cssText=own?'position:absolute;pointer-events:none;display:block;margin:0':'position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;pointer-events:none;display:block';
try{gl=cv.getContext('webgl',{premultipliedAlpha:false})}catch(e){}if(!gl)return false;
function sh(k,x){var o=gl.createShader(k);gl.shaderSource(o,x);gl.compileShader(o);return o}
var pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,GV));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,GF));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return false;gl.useProgram(pr);if(!own)box.__pvGrain=1;
var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);var al=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(al);gl.vertexAttribPointer(al,2,gl.FLOAT,false,0,0);
var U={};['T','R','I','F','t','amt','dep'].forEach(function(k){U[k]=gl.getUniformLocation(pr,k)});gl.uniform1f(U.amt,amt);gl.uniform1f(U.dep,dep);
var tx=gl.createTexture(),ok=false,t=0,raf=0,on=true;gl.bindTexture(gl.TEXTURE_2D,tx);[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(function(k){gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)});gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
var pic=new Image();pic.crossOrigin='anonymous';function fail(){if(ok)return;ok=null;ov(im)}pic.onload=function(){try{gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic)}catch(e){return fail()}if(gl.getError())return fail();ok=true;box.insertBefore(cv,im.nextSibling);size();draw();im.style.visibility='hidden';if(!reduce&&step)loop()};
pic.onerror=fail;pic.src=src.currentSrc||src.src;
function size(){var r=own?{width:im.offsetWidth,height:im.offsetHeight}:box.getBoundingClientRect(),k=Math.min(window.devicePixelRatio||1,1.5);if(!r.width||!r.height)return;
if(own){cv.style.left=im.offsetLeft+'px';cv.style.top=im.offsetTop+'px';cv.style.width=r.width+'px';cv.style.height=r.height+'px';cv.style.borderRadius=getComputedStyle(im).borderRadius}
cv.width=Math.ceil(r.width*k);cv.height=Math.ceil(r.height*k);gl.viewport(0,0,cv.width,cv.height);
var p=getComputedStyle(src).objectPosition.match(/(-?[\\d.]+)%\\s+(-?[\\d.]+)%/);gl.uniform2f(U.R,r.width,r.height);gl.uniform2f(U.I,pic.naturalWidth,pic.naturalHeight);gl.uniform2f(U.F,p?+p[1]/100:.5,p?+p[2]/100:.5)}
function draw(){if(!ok)return;gl.uniform1f(U.t,t);gl.drawArrays(gl.TRIANGLES,0,3)}
function loop(){raf=requestAnimationFrame(loop);if(!on||window.__pvStill||document.hidden)return;t+=step;draw()}
if(window.IntersectionObserver)new IntersectionObserver(function(es){on=es[0].isIntersecting}).observe(box);
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){size();draw()},60)});
cv.addEventListener('webglcontextlost',function(){cancelAnimationFrame(raf);cv.remove();im.style.visibility='';if(ok){ok=null;ov(im)}});
return true}
function rnd(){seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff}
for(var f=0;f<N;f++){var cv=document.createElement('canvas');cv.width=cv.height=S;var x=cv.getContext('2d');if(!x)return;var im=x.createImageData(S,S);
for(var i=0;i<im.data.length;i+=4){var v=rnd()*255|0;im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255}x.putImageData(im,0,0);urls.push(cv.toDataURL())}
var layers=[],ti=0;function ov(im){var d=document.createElement('div');if(im.className)d.className=im.className;
d.setAttribute('style',im.getAttribute('style')||'');d.setAttribute('aria-hidden','true');d.style.pointerEvents='none';d.style.objectFit='';
d.style.backgroundImage='url('+urls[0]+')';d.style.backgroundSize=S*1.25+'px';d.style.mixBlendMode='overlay';d.style.opacity='0.24';
if(im.hasAttribute('data-pv-grainmask')){var cs=getComputedStyle(im),of=cs.objectFit,m='url("'+(im.currentSrc||im.src).replace(/"/g,'%22')+'")',ms=of==='cover'||of==='contain'?of:of==='none'?'auto':'100% 100%';
['maskImage','webkitMaskImage'].forEach(function(k){d.style[k]=m});['maskSize','webkitMaskSize'].forEach(function(k){d.style[k]=ms});['maskPosition','webkitMaskPosition'].forEach(function(k){d.style[k]=cs.objectPosition});['maskRepeat','webkitMaskRepeat'].forEach(function(k){d.style[k]='no-repeat'})}
im.parentNode.insertBefore(d,im.nextSibling);layers.push(d);if(!ti&&!reduce)ti=setInterval(tick,90)}
document.querySelectorAll('img[data-pv-fx="film-grain"]').forEach(function(im){if(gl2(im))return;ov(im)});
var k=0;
function tick(){if(window.__pvStill||document.hidden)return;k=(k+1+(rnd()*(N-1)|0))%N;var pos=(rnd()*S|0)+'px '+(rnd()*S|0)+'px';layers.forEach(function(d){d.style.backgroundImage='url('+urls[k]+')';d.style.backgroundPosition=pos})}
})();</script>`;

// Width and height capture added to images that had none (capture.mjs: so a lazy image has its shape before it loads).
// Once the picture is in, they go again: the site's own rules size it from the picture, as live. Otherwise a rule that
// sets only the width at a narrower window (backbipoc's rotating badge, 170px) met our fixed height and the circle
// became an oval (2026-11-10).
// Freed as soon as the picture is in, even when it reports no pixel size: an SVG drawn from its viewBox alone does,
// and waiting on it kept backbipoc's 12px-high footer wordmark 200px wide, pushing the footer off the side (2026-11-11).
const DIMS_CSS = '<style id="preserve-dims-css">:where(img[data-pv-dims]){height:auto}</style>';
const DIMS_SCRIPT = `<script id="preserve-dims">(function(){
function free(i){i.removeAttribute('width');i.removeAttribute('height');i.removeAttribute('data-pv-dims')}
function each(){document.querySelectorAll('img[data-pv-dims]').forEach(function(i){if(i.complete)free(i);else i.addEventListener('load',function(){free(i)},{once:true})})}
each();addEventListener('DOMContentLoaded',each);
})();</script>`;

// A component that only arranges the page's own content keeps its shadow tree (capture.mjs shadowStills,
// data-pv-shadow): attached again here, so its slots and rules lay the content out as on the live page.
export const SHADOW_SCRIPT = `<script id="preserve-shadow">(function(){[].forEach.call(document.querySelectorAll('[data-pv-shadow]'),function(e){try{if(e.shadowRoot||!e.attachShadow)return;var h=decodeURIComponent(escape(atob(e.getAttribute('data-pv-shadow'))));e.attachShadow({mode:'open'}).innerHTML=h}catch(x){}})})();</script>`;

// The style variables capture marked as measured (capture.mjs markMeasuredVars) are worked out again in the copy: a
// share of the window's height, or the heights of the marked parts added up. So are heights written on a part itself
// from the window's height (data-pv-mh "height:share:less", capture.mjs MEASURE_HEIGHTS). A part the copy dropped (an announcement
// bar) or hides counts for nothing, as on the live site once the bar is closed. Worked out when the page opens, when
// a marked part changes size (a header whose font arrives late was measured 17 px too tall and never again, and our
// stylesheet was written with that number for one of its states) and when the window's width changes. A part that
// changes size while the page is scrolled waits until the page is back at its top: the sites measure when they open,
// and a header that folds to nothing once its menu is pinned would otherwise write 0, pull the page up by its own
// height and leave the scroll switch that folded it on for good, the page 116 px too high back at the top (Diane
// Hill, 2026-12-22). Not when only
// the window's height changes: a
// phone's address bar sliding away would make a hero jump, and a full-page photo resizes the window for a moment, which
// put our stylesheet's before and after pictures 7% apart on Lachenaie's phone page.
export const MEASURED_VARS_SCRIPT = `<script id="preserve-measured-vars">(function(){
var R=document.documentElement,L;try{L=JSON.parse(R.getAttribute('data-pv-mvars'))}catch(e){}L=L||[];var H=[].slice.call(document.querySelectorAll('[data-pv-mh]'));if(!L.length&&!H.length)return;
function part(id){var e=document.querySelector('[data-pv-mv="'+id+'"]');if(!e||getComputedStyle(e).display==='none')return 0;return e.getBoundingClientRect().height}
// Where our stylesheet names one of these heights (own-css-engine.js measuredNames), it holds the number for the width it
// was made at; at any other width it is measured here, once the page has settled and not again as the header changes.
function wide(){var W=+R.getAttribute('data-pv-mw');if(!W)return;L.forEach(function(b){if(b.t!=='e')return;var n='--pvm'+b.n.slice(1);
if(Math.abs(innerWidth-W)<2)R.style.removeProperty(n);else R.style.setProperty(n,(Math.round(b.ids.reduce(function(s,id){return s+part(id)},0)*100)/100)+'px')})}
var due=1;function fit(m){if(m!==true)due=1;if(due||document.readyState!=='complete'){wide();due=0}L.forEach(function(b){var t=b.o==='b'?document.body:R;if(!t||(window.__pvHeldVars||{})[b.n])return;if(b.t==='s'){t.style.setProperty(b.n,b.v);return}
var v=b.t==='w'?innerHeight*b.f:b.ids.reduce(function(s,id){return s+part(id)},0);t.style.setProperty(b.n,(Math.round(v*100)/100)+'px')});
H.forEach(function(e){e.getAttribute('data-pv-mh').split(';').forEach(function(x){var a=x.split(':'),v=innerHeight*a[1]-a[2];if(v>0)e.style.setProperty(a[0],(Math.round(v*100)/100)+'px')})})}
var t,w0=innerWidth;addEventListener('resize',function(){if(innerWidth===w0)return;w0=innerWidth;clearTimeout(t);t=setTimeout(function(){fit()},60)});
var late=0;function top(m){if(m!==true)due=1;if((window.scrollY||0)>2){late=1;return}late=0;fit(m===true)}addEventListener('scroll',function(){if(late&&(window.scrollY||0)<=2)top(true)},{passive:true});
if(window.ResizeObserver){var ro=new ResizeObserver(function(){top(true)});[].forEach.call(document.querySelectorAll('[data-pv-mv]'),function(e){ro.observe(e)})}
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(top);addEventListener('load',top);fit();
})();</script>`;

// Text a site's own code sized in pixels to fill its box, on any platform (capture.mjs markFitText, data-pv-fittext
// "s:<part>" of its own box or "p:<part>" of its parent's): kept filling that part of the box at every width and in
// whatever font the copy draws it with.
export const FITTEXT_SCRIPT = `<script id="preserve-fittext">(function(){
var els=[].slice.call(document.querySelectorAll('[data-pv-fittext]'));if(!els.length)return;
function inner(x){var c=getComputedStyle(x);return x.clientWidth-(parseFloat(c.paddingLeft)||0)-(parseFloat(c.paddingRight)||0)}
function tw(e){var r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect().width}
function fit(){els.forEach(function(e){var v=e.getAttribute('data-pv-fittext').split(':'),k=parseFloat(v[1])||1,box=v[0]==='s'?e:e.parentElement;if(!box)return;
for(var i=0;i<2;i++){var b=inner(box)*k,w=tw(e),f=parseFloat(getComputedStyle(e).fontSize);if(!b||!w||!f||Math.abs(w-b)<=b*0.005)return;e.style.fontSize=(f*b/w)+'px'}})}
var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(fit,60)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);addEventListener('load',fit);fit();
})();</script>`;

// Text Squarespace scales to fill its box ("sqsrte-scaled-text", renamed later by scrub; a heading set to fit the width): its script writes a
// pixel font size for the width it saw. At the capture width that size is kept as is; at any other width the text is
// scaled so it fills its box again (Myrtle Village Green's title, 2026-10-22, found by the size check).
const fitScript = (captureWidth) => `<script id="preserve-fit">(function(){
// Lines stay as the owner broke them (only their own line breaks): a size within a hair of the box edge must never wrap
// the last letter onto a line of its own (backbipoc's footer wordmark, 2026-11-10). At the capture width the size is kept
// while the line fills its box (within 1%: Squarespace's own fills it to within 0.5% on every site measured); otherwise,
// and at other widths, it is scaled so the widest line fills the box. A substitute font is narrower or wider than the
// owner's, so the size written for theirs left Myrtle Green's "Village" well short of its box (58-site run m8, 2026-11-30).
// The box itself claims no width of its own (width 0, at least its parent's): an unbreakable line sized for a wider
// window otherwise propped the whole section open, and backbipoc's footer ran off the right side below 1440 (2026-11-11).
var st=document.createElement('style');st.textContent='[class*="rte-scaled-text"]:not([class*="container"]),[class*="rte-scaled-text"]:not([class*="container"]) *{white-space:nowrap!important}[class*="rte-scaled-text-container"]{width:0!important;min-width:100%}';document.head.appendChild(st);
function fit(){var cw=document.documentElement.clientWidth;document.querySelectorAll('[class*="rte-scaled-text"]').forEach(function(s){if(/scaled-text-container/.test(s.className))return;var box=s.parentElement;if(!box)return;
var f0=+s.dataset.pvF0||parseFloat(s.style.fontSize)||parseFloat(getComputedStyle(s).fontSize);s.dataset.pvF0=f0;s.style.fontSize=f0+'px';
var w=s.scrollWidth||s.offsetWidth,b=box.clientWidth;if(!w||!b)return;
if(Math.abs(cw-${captureWidth})<2&&w<=b+0.5&&w>=b*0.99)return;
s.style.fontSize=(f0*b/w)+'px'})}
var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(fit,60)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);addEventListener('load',fit);fit();
})();</script>`;

// Squarespace pads the first section and the menu overlay by the header's height, written in pixels for the width it
// saw (the header sits over the page). At another width the header is a different height (the menu wraps, the logo
// scales), so the frozen padding left a gap or hid content under the header (Fireside, Luigi's, Frankly, 2026-10-23,
// found by the size check). At the capture width the padding is kept as is; at any other width it is the header's
// height now, plus whatever the padding had beyond the header's height at capture (data-pv-h0, see capture.mjs). The
// header's height now leaves out the announcement bar the copy drops, as the live site does once the bar is gone.
// That holds at the capture width too when the bar made the header taller there: the padding left the bar's height
// as a gap, so the first section came out that much taller than live (Gumtree, Frankly, Not Work Related, 2026-11-16,
// held by the first-screen check on phones).
// When capture read the padding together with the header height (data-pv-p0h, see capture.mjs MARK_HEADER_H0), the
// padding is the header's height now plus that pair's difference, at every width and as the header shrinks or grows.
export const HEADER_PAD_SCRIPT = (captureWidth) => `<script id="preserve-header-pad">(function(){
if(window.__pvNoHeaderPad)return;var h=document.querySelector('[data-pv-h0]')||document.querySelector('header');if(!h)return;
var els=[].slice.call(document.querySelectorAll('[data-pv-hpad]'));if(!els.length)return;
var h0=parseFloat(h.getAttribute('data-pv-h0'));
els.forEach(function(e){e.dataset.pvP0=parseFloat(e.style.paddingTop)||0});
function fit(){var cw=document.documentElement.clientWidth,hh=h.getBoundingClientRect().height;els.forEach(function(e){var p0=+e.dataset.pvP0,ph=e.getAttribute('data-pv-p0h');
if(ph!==null&&h0>0&&hh>0){e.style.paddingTop=(hh+Math.max(0,parseFloat(ph)-h0))+'px';return}
if(!(p0>0)||(Math.abs(cw-${captureWidth})<2&&!(h0-hh>1))){e.style.paddingTop=p0+'px';return}
e.style.paddingTop=(hh+(h0>0?Math.max(0,p0-h0):0))+'px'})}
var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(fit,60)});
if(window.ResizeObserver)new ResizeObserver(function(){fit()}).observe(h);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);addEventListener('load',fit);fit();
})();</script>`;

// Squarespace's image blocks in its grid layout carry their box height as a pixel number in a style variable
// (--image-component-container-height), worked out from the grid cell at the width it saw. At another width the
// cell is a different height, so the image stayed its capture-width size and pushed the rest of the section down
// (Luigi's logo, Fireside's title, 2026-10-23, found by the size check; 27 of the 58 showcase sites have one).
// At any width other than the capture width the number is worked out again the same way: the height the cell takes
// with the image box out of the way. A cell that has no height of its own (sized by its content) keeps the capture
// height scaled by the page width.
// A picture set to fit inside its box is sized by its own shape: its box is as tall as the picture at that width, up to
// the cell's height, as Squarespace does. Filling the whole cell put State of Sage's press logos 11 px higher at 1024 px,
// into the picture above them (58-site run m8, 2026-11-30).
// A picture cut to a shape keeps the shape's proportions at every width, as Squarespace does (data-pv-mask-r, the
// shape's height for its width, from capture.mjs snapshotDom): a circle stays a circle (Developt, Dec 7 audit).
const FLUID_IMAGE_SCRIPT = (captureWidth) => `<script id="preserve-image-boxes">(function(){
var V='--image-component-container-height',WV='--image-component-container-width';
// A box's own size, before anything around it is scaled: a block an add-on shrinks with a transform reports its shrunk
// size, and sizing the picture from that shrank it twice (Obsidian's service icons, gap row 176: 23 px for live's 38).
function L(e){var q=e.getBoundingClientRect(),w=q.width,h=q.height,ow=e.offsetWidth,oh=e.offsetHeight;if(ow>0&&Math.abs(w-ow)>1&&Math.abs(w/ow-1)>.03)w=ow;if(oh>0&&Math.abs(h-oh)>1&&Math.abs(h/oh-1)>.03)h=oh;return{width:w,height:h}}
// A picture fitted inside a cell wider than itself: Squarespace writes the height as 100% and the width in pixels
// (the picture's width at the cell's height). At another width the width is worked out again from the cell.
// A picture cut to a shape works the same way, from the shape's proportions (Fred's Eatery's burger at 1920 px).
var wel=[].filter.call(document.querySelectorAll('.fluid-image-component-root[style*="'+WV+'"]'),function(e){return (/image-component-container-fit/.test(e.className)||e.hasAttribute('data-pv-mask-r'))&&/px/.test(e.style.getPropertyValue(WV))&&!/px/.test(e.style.getPropertyValue(V))&&e.querySelector('.fluid-image-container')});
wel.forEach(function(e){e.dataset.pvIw0=parseFloat(e.style.getPropertyValue(WV))});
// All of them are let go first, then measured, then set: measured one at a time, a cell was still held open by the
// boxes beside it in its row at their old size, and which size each came out at hung on their order (The Cotswilds'
// partner logos at 1024 px: 85 px for two of three in a row, 77 on the live page; gap row 225).
function wfit(){var cw=document.documentElement.clientWidth,go=[];wel.forEach(function(e){var b=e.querySelector('.fluid-image-container'),mr=parseFloat(e.getAttribute('data-pv-mask-r')),r=mr>0?1/mr:parseFloat(e.style.getPropertyValue('--image-component-native-aspect-ratio'));
if(Math.abs(cw-${captureWidth})<2||!(r>0)){e.style.setProperty(WV,e.dataset.pvIw0+'px');b.style.width='';b.style.height='';return}
go.push([e,b,r,0,b.style.width,e.style.getPropertyValue(WV)]);b.style.height='';b.style.width='0px';e.style.setProperty(WV,'0px')});
go.forEach(function(g){g[3]=L(g[0])});
go.forEach(function(g){var e=g[0],b=g[1],r=g[2],q=g[3];if(!(q.width>0&&q.height>0)){b.style.width=g[4];e.style.setProperty(WV,g[5]);return}var w=Math.min(q.width,q.height*r);e.style.setProperty(WV,w+'px');b.style.width=w+'px';b.style.height=(w/r)+'px'})}
if(wel.length){var t0;addEventListener('resize',function(){clearTimeout(t0);t0=setTimeout(wfit,60)});addEventListener('load',wfit);wfit()}
var els=[].filter.call(document.querySelectorAll('[style*="'+V+'"]'),function(e){return /px/.test(e.style.getPropertyValue(V))&&e.closest('.fe-block')});if(!els.length)return;
// The box itself (our stylesheet writes the number in as its height), or the element holding the number.
var box=els.map(function(e){return e.querySelector('.fluid-image-container')||e});
els.forEach(function(e){e.dataset.pvIh0=parseFloat(e.style.getPropertyValue(V))});
var fitR=els.map(function(e){return /image-component-container-fit/.test(e.className)?parseFloat(e.style.getPropertyValue('--image-component-native-aspect-ratio')):0});
var maskR=els.map(function(e){return parseFloat(e.getAttribute('data-pv-mask-r'))||0});
function set(i,h){els[i].style.setProperty(V,h+'px');box[i].style.height=h+'px'}
function fit(){var cw=document.documentElement.clientWidth;
if(Math.abs(cw-${captureWidth})<2){els.forEach(function(e,i){e.style.setProperty(V,e.dataset.pvIh0+'px');box[i].style.height=''});return}
els.forEach(function(e,i){set(i,0)});
var hs=els.map(function(e){return L(e.closest('.fe-block')).height});
var ws=box.map(function(b){return L(b).width});
els.forEach(function(e,i){var h=hs[i];if(!(h>=2))h=e.dataset.pvIh0*cw/${captureWidth};if(fitR[i]>0&&ws[i]>0)h=Math.min(h,ws[i]/fitR[i]);if(maskR[i]>0&&ws[i]>0)h=ws[i]*maskR[i];set(i,h)})}
var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(fit,60)});addEventListener('load',fit);fit();
})();</script>`;

// Rendered copies come in two layouts, captured at phone and desktop width (Squarespace's breakpoint is 768px).
// index.html picks one by the width it is given: the browser window when opened as a link, or the frame's own width
// when embedded in a portfolio page. Each page switches if its width later crosses the breakpoint (rotation, resize).
// The width is the layout viewport's (clientWidth), not innerWidth: on a phone, anything wider than the screen makes
// the browser zoom out and innerWidth grow past the breakpoint, which flipped a phone page to desktop and back
// forever (Dreamsake, Borrachito, 2026-10-22). A switch back within a few seconds of the last one is also refused.
// Inside a frame the page never switches: the embed code picks the layout and scales it (Jeremy, 2026-11-03), and a
// page switching on its own raced it and left the wrong layout showing.
const BREAKPOINT = 768;
const LOADER_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script>location.replace((Math.min(document.documentElement.clientWidth||innerWidth,screen.width||1e9)<${BREAKPOINT}?'mobile':'desktop')+'.html'+location.search+location.hash)</script></head>
<body><noscript><a href="desktop.html">Open the preview</a></noscript></body></html>`;
// The width that picks a layout is never more than the screen's: on a phone, something reaching past the screen's edge
// makes the page wider than the screen (the browser zooms out to fit it), which once flipped Honeybelle's phone copy
// to its computer layout (2026-11-27). A computer's screen is at least as wide as its window, so there nothing changes.
const widthScript = (layout) => `<script id="preserve-width">(function(){if(window.top!==window)return;var m=${layout === 'mobile' ? 'true' : 'false'},t;
function w(){return Math.min(document.documentElement.clientWidth||innerWidth,screen.width||1e9)}
addEventListener('resize',function(){clearTimeout(t);t=setTimeout(function(){if((w()<${BREAKPOINT})===m)return;
var k='pv-switch',last=0;try{last=+sessionStorage.getItem(k)||0;sessionStorage.setItem(k,String(Date.now()))}catch(e){var n=/pv-switch:(\\d+)/.exec(window.name);last=n?+n[1]:0;window.name='pv-switch:'+Date.now()}
if(Date.now()-last<5000)return;location.replace((m?'desktop':'mobile')+'.html'+location.search+location.hash)},250)})})();</script>`;

// Nothing on a phone page reaches past the screen's right edge: the live site clips it (with its own script or
// styles), and a copy that didn't would let the phone zoom out to show it. Phone layout only: on desktop nothing
// zooms out, and clipping there changed how Design Forward's own stylesheet laid out its columns.
// Block hover animations kept by capture (capture.mjs markBlockHovers): the hover's end state, eased in and out. The
// individual rotate/scale/translate properties add to any transform the block already has (entrance animations).
// Added by a script, since the page's own stylesheet is rebuilt from what elements look like at rest.
const HOVER_FX_CSS = `<script id="preserve-hover-fx">(function(){var s=document.createElement('style');s.textContent='[data-pv-rest]{rotate:var(--pv-rr);scale:var(--pv-rs);translate:var(--pv-rtx) var(--pv-rty);opacity:var(--pv-ro)!important;transform-origin:var(--pv-hog,50% 50%)}@media (hover:hover){[data-pv-hover]{transition:rotate var(--pv-hd),scale var(--pv-hd),translate var(--pv-hd),opacity var(--pv-hod,var(--pv-hd));transform-origin:var(--pv-hog,50% 50%)}[data-pv-hover]:hover{rotate:var(--pv-hr);scale:var(--pv-hs);translate:var(--pv-ht);opacity:var(--pv-ho)!important;transition-delay:var(--pv-hdl,0s)}}@media (prefers-reduced-motion:reduce){[data-pv-hover]{transition:none}}';document.head.appendChild(s)})();</script>`;
// Blocks set to follow the pointer (capture.mjs markBlockHovers, data-pv-trail: how far, within what reach, how it
// eases). Reach is counted from the block's middle as Squarespace counts it: the given share of half the diagonal of
// the box the resting block takes up. The shift at the pointer's distance is that distance's share of reach times the
// set shift, each way; past reach it eases back. The shift is kept in registered properties so it can ease while a
// hover's own shift eases at its own pace, and both add up in one translate. Pointer devices only.
const TRAIL_SCRIPT = `<script id="preserve-trail">(function(){
var els=[].slice.call(document.querySelectorAll('[data-pv-trail]'));if(!els.length||!window.CSS||!CSS.registerProperty)return;
if(!(window.matchMedia&&matchMedia('(hover:hover)').matches)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
['--pv-fx','--pv-fy','--pv-tx','--pv-ty'].forEach(function(n){try{CSS.registerProperty({name:n,syntax:'<length-percentage>',inherits:false,initialValue:'0px'})}catch(e){}});
var s=document.createElement('style');s.textContent='[data-pv-trail]{--pv-tx:var(--pv-rtx,0px);--pv-ty:var(--pv-rty,0px);translate:calc(var(--pv-tx) + var(--pv-fx)) calc(var(--pv-ty) + var(--pv-fy))!important;transition:rotate var(--pv-hd,0s),scale var(--pv-hd,0s),opacity var(--pv-hd,0s),--pv-tx var(--pv-hd,0s),--pv-ty var(--pv-hd,0s),--pv-fx var(--pv-fd),--pv-fy var(--pv-fd)!important}[data-pv-trail][data-pv-hover]:hover{--pv-tx:var(--pv-hx,0px);--pv-ty:var(--pv-hy,0px)}';document.head.appendChild(s);
var L=els.map(function(el){var c={};try{c=JSON.parse(el.getAttribute('data-pv-trail'))}catch(e){}el.style.setProperty('--pv-fd',(c.d||0.4)+'s '+(c.e||'ease-out'));
var ht=(el.style.getPropertyValue('--pv-ht')||'').trim().split(/ +/);if(ht[0]){el.style.setProperty('--pv-hx',ht[0]);el.style.setProperty('--pv-hy',ht[1]||ht[0])}return{el:el,c:c}});
function pos(e){var x=0,y=0;while(e){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return[x,y]}
var px=null,py=null,raf=0;
function upd(){raf=0;L.forEach(function(o){var c=o.c,el=o.el,w=el.offsetWidth,h=el.offsetHeight,fx=0,fy=0,keep=false;
if(px!==null&&w&&h){var p=pos(el),a=(c.rr||0)*Math.PI/180,sx=c.sx||1,sy=c.sy||1,W=Math.abs(w*sx*Math.cos(a))+Math.abs(h*sy*Math.sin(a)),H=Math.abs(w*sx*Math.sin(a))+Math.abs(h*sy*Math.cos(a)),R=Math.hypot(W,H)*(c.rad||100)/200;
var dx=px+scrollX-(p[0]+w/2),dy=py+scrollY-(p[1]+h/2),m=Math.hypot(dx,dy);
if(m<R&&R>0){var k=c.inv?(m>0?(1-m/R)/m:0):1/R;fx=dx*k*c.x[0];fy=dy*k*c.y[0]}else if(!c.snap)keep=true}
if(!keep){el.style.setProperty('--pv-fx',fx.toFixed(2)+(c.x[1]||'px'));el.style.setProperty('--pv-fy',fy.toFixed(2)+(c.y[1]||'px'))}})}
function q(){if(!raf)raf=requestAnimationFrame(upd)}
addEventListener('pointermove',function(e){if(e.pointerType==='touch')return;px=e.clientX;py=e.clientY;q()},{passive:true});
addEventListener('scroll',function(){if(px!==null)q()},{passive:true});
document.addEventListener('pointerout',function(e){if(!e.relatedTarget){px=py=null;q()}});
})();</script>`;
// Parts a site keeps unpainted until they come into view, painted in the copy the way they were when in view
// (capture.mjs markShownInView).
export const CV_CSS = '<style id="preserve-cv">[data-pv-cv="visible"]{content-visibility:visible!important}[data-pv-cv="auto"]{content-visibility:auto!important}</style>';
// (Where the page's own scrolling is set on <body> (capture.mjs noteBodyFlow marks the root), the clip goes on <body>
// alone: any clip on the root would stop the body's setting reaching the window, the body would become a scrolling
// box of its own that never scrolls, and a bar that sticks to the top would stick to that box and leave with the
// page. Little Big Bikes, Primitive Skate and Aruwant lost their phone top bars that way, 2026-12-23.)
export const CLIP_CSS = '<style id="preserve-clip">html:not([data-pv-bodyflow]),body{overflow-x:clip}</style>';
// A theme holds the page still behind its open phone menu with "overflow: hidden" on <body>, which the browser hands to
// the window only while the root sets nothing. With the clip on the root it stayed on <body>: the page scrolled behind
// the open menu, and a bar that sticks to the top stuck to <body> and left with it (Murs du Temps' logo row,
// 2026-12-28; most Shopify themes lock this way). While <body> is locked and was not at rest, the root's clip steps
// aside: the window is then locked both ways, as live. Other platforms only. PRESERVE_OFF=bodyLock
export const BODY_LOCK_SCRIPT = `<script id="preserve-body-lock">(function(){
var R=document.documentElement,B=document.body,on=false;
function held(e){return getComputedStyle(e).overflowY==='hidden'}
if(!B||held(B)||held(R))return;
function set(){var h=held(B)&&(on||(!held(R)&&!R.style.overflow));
if(h===on)return;on=h;if(h)R.style.setProperty('overflow','visible','important');else R.style.removeProperty('overflow')}
var o=new MutationObserver(set),w={attributes:true,attributeFilter:['class','style']};o.observe(B,w);o.observe(R,w);
})();</script>`;

// A window that came up by itself on the live site and was shut there before the page was saved (interact.mjs
// shutOwnWindows marks it) opens in the copy from its own button only. A small script of the owner's that the copy
// keeps may be the very one that brought it up: Mackage's sets its sign-up window's style five seconds after load, and
// the shut window stood open over the whole desktop page (2026-12-28). While the window is as it was saved, a change to
// it that no press on its button (or key) came just before is put back. (Not while the styles step sets each state
// itself, __pvReads. The check's own looks are held like a visitor's: they were not at first, and the window stood
// open in its photographs at 1024 and 1728, "64.9% of the first screen differs".) Other platforms only.
// PRESERVE_OFF=ownShutHeld
export const OWN_SHUT_SCRIPT = `<script id="preserve-own-shut">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-ownshut][id]'),function(w){
var N=['style','class','open','hidden','aria-hidden','inert'],at=-1e9,shut=true,id=CSS.escape(w.id);
function look(){return N.map(function(n){return w.getAttribute(n)})}
var rest=look();
function press(e){var t=e.target;if(e.type==='keydown'||(t&&t.closest&&(w.contains(t)||t.closest('[aria-controls~="'+id+'"],a[href="#'+id+'"]'))))at=performance.now()}
addEventListener('click',press,true);addEventListener('keydown',press,true);
new MutationObserver(function(){var now=look(),same=now.every(function(v,i){return v===rest[i]});
if(same){shut=true;return}
if(!shut||window.__pvReads)return;
if(performance.now()-at<1500){shut=false;return}
N.forEach(function(n,i){if(now[i]!==rest[i]){if(rest[i]===null)w.removeAttribute(n);else w.setAttribute(n,rest[i])}});
}).observe(w,{attributes:true,attributeFilter:N});
})})();</script>`;

const OVERLAY_CSS = `<style id="preserve-overlays">${OVERLAY_SELECTORS.join(',')}{display:none!important}</style>`;

// The site owner's own code (code blocks, footer injection): small inline scripts in the page body that only move
// things on the page, such as counters, carousels and scrolling rows. They're kept in script-free copies when they
// make no network calls and don't depend on Squarespace's or jQuery's scripts, which those copies don't load.
function isOwnerScript($, el) { return ownerScriptKind($, el) === 'plain'; }

// Custom code stage two (Jeremy 2026-11-27): owner code written for jQuery (Xanadu's buttons that open sections, Naughty
// Nancy's stacked pictures, Hello World's moved block) runs too, on our own copy of jQuery (harness/vendor, MIT
// licence), never the site's or Squarespace's. It still may make no network calls and may not use Squarespace's own
// scripts (Y, Static, Squarespace), which no copy loads. -> null (not owner code we keep), 'plain' or 'jquery'.
const JQUERY_USE = /(^|[^\w.$])jQuery\s*[.(]|(^|[^\w.])\$\s*[.(]/;
// Addresses the capture saved (manifest.json), for owner code that loads its own files (ownerScriptKind).
let CAPTURED = new Set();
const FILE_HOSTS = /^https:\/\/(esm\.sh|unpkg\.com|cdn\.jsdelivr\.net|cdn\.skypack\.dev|cdnjs\.cloudflare\.com|ga\.jspm\.io)\//;
const FILE_EXT = /\.(m?js|json|glb|gltf|bin|wasm|hdr|ktx2|obj|fbx|usdz|csv|txt)(\?|$)/i;
function filesCaptured(t, captured = CAPTURED) {
  const urls = [...t.matchAll(/(['"`])(https?:\/\/[^'"`\s]+)\1/g)].map((m) => m[2]).filter((u) => FILE_HOSTS.test(u) || FILE_EXT.test(u));
  return urls.length > 0 && urls.every((u) => captured.has(u));
}

// A script that does nothing but add classes to the page root: document.documentElement / document.body
// .classList.add('a'[, 'b']), one or more times.
const ROOT_ADD_ONLY = /^\s*(?:(?:document\.(?:documentElement|body)\.classList\.add\(\s*['"][\w-]+['"](?:\s*,\s*['"][\w-]+['"])*\s*\)\s*;?\s*)+)$/;
// A carousel that plays by itself opens on its first slide in the copy (SLIDER_SCRIPT), wherever it stood when the
// page was saved. The saved page is put in that state here, before the stylesheet step measures it: the mark for the
// slide on show and the dot that is lit go to the first slide. Left where the capture found them, the stylesheet step
// measured each dot's look with the player already on the first slide, while the saved page still named another dot
// as the lit one; the player then took the faint look for "lit" and the bright one for the rest. Capstones' and Eddie
// Rocket's heroes showed four bright dots and a faint one for the slide on show, the reverse of the live page
// (gap row 168, 2026-12-15).
// A looping carousel saved the way Swiper 11 keeps its loop (no copies of slides: the slides themselves moved round,
// so the saved row reads 2, 3, 0, 1) is put back in its own order here, with a copy of the last slide before the first
// and of the first after the last, as earlier Swipers saved their loops. The player (SLIDER_SCRIPT) then plays it
// forward round the loop. Taken as saved, from the slide at the end of the row the next one was back at its start and
// the row slid backwards across every slide (Minnie Bird's Will Myers hero, the third press of "next", 2026-12-21).
// Done before the stylesheet step measures the page, so our stylesheet is written for the row as it will stand: done
// in the browser after it, the slide on show took another slide's look (a tint and square corners).
function loopInOrder($) {
  let n = 0;
  $('[data-pv-swiper]').each((_, sw) => {
    let cfg = {}; try { cfg = JSON.parse($(sw).attr('data-pv-swiper') || '{}'); } catch {}
    if (!cfg.loop || cfg.effect === 'fade' || $(sw).hasClass('swiper-fade') || $(sw).hasClass('swiper-vertical')) return;
    const wr = $(sw).find('.swiper-wrapper, [data-pv-sw-w]').first(); if (!wr.length) return;
    const sl = wr.children('.swiper-slide, [data-pv-sw-s]').toArray(); if (sl.length < 2) return;
    const idx = sl.map((e) => $(e).attr('data-swiper-slide-index'));
    if (sl.some((e) => /swiper-slide-duplicate(\s|$)/.test($(e).attr('class') || '')) || idx.some((v) => v == null || v === '' || isNaN(+v))) return;
    const k = typeof cfg.spv === 'number' && !cfg.bp ? Math.min(sl.length, Math.ceil(cfg.spv)) : sl.length;
    const ord = sl.slice().sort((a, b) => $(a).attr('data-swiper-slide-index') - $(b).attr('data-swiper-slide-index'));
    const twin = (e) => { const c = $(e).clone(); c.addClass('swiper-slide-duplicate').removeClass('swiper-slide-active').removeAttr('id').removeAttr('data-pv-at').attr('aria-hidden', 'true'); c.find('[id]').removeAttr('id'); c.find('[data-pv-at]').removeAttr('data-pv-at'); return c; };
    const head = ord.slice(ord.length - k).map(twin), tail = ord.slice(0, k).map(twin);
    for (const e of ord) wr.append(e);
    for (const c of head.reverse()) wr.prepend(c);
    for (const c of tail) wr.append(c);
    n++;
  });
  return n;
}
function openOnFirst($) {
  $('[data-pv-swiper]').each((_, sw) => {
    let cfg = {}; try { cfg = JSON.parse($(sw).attr('data-pv-swiper') || '{}'); } catch {}
    // An upright one our player plays ("vert") opens on its first slide like the others: the player starts there, and
    // left on the slide it was saved on, the saved looks lit another dot than the player (wepropel.org, Dec 23).
    if (!cfg.autoplay || ($(sw).hasClass('swiper-vertical') && !(cfg.vert && !ruleOff('openUprightFirst'))) || $(sw).attr('data-pv-states') !== undefined) return;
    const wr = $(sw).find('.swiper-wrapper, [data-pv-sw-w]').first(); if (!wr.length) return;
    const sl = wr.children('.swiper-slide, [data-pv-sw-s]').toArray(); if (sl.length < 2) return;
    const ri = (e, i) => { const v = $(e).attr('data-swiper-slide-index'); return v != null && v !== '' ? +v : i; };
    let first = sl.findIndex((e, i) => !/swiper-slide-duplicate(\s|$)/.test($(e).attr('class') || '') && ri(e, i) === 0); if (first < 0) first = 0;
    if (sl.some((e) => $(e).hasClass('swiper-slide-active'))) sl.forEach((e, i) => $(e).toggleClass('swiper-slide-active', i === first));
    // Its own dots: not those of a carousel inside one of its slides.
    const dots = $(sw).find('.swiper-pagination-bullet').filter((_, b) => $(b).closest('[data-pv-swiper]')[0] === sw).toArray();
    if (dots.length < 2 || !dots.some((b) => $(b).hasClass('swiper-pagination-bullet-active'))) return;
    const on = ri(sl[first], first) % dots.length;
    dots.forEach((b, i) => { $(b).toggleClass('swiper-pagination-bullet-active', i === on); if (i === on) $(b).attr('aria-current', 'true'); else $(b).removeAttr('aria-current'); });
  });
}

// A row that does not play by itself, saved standing at the very start of its track, shows its first slide, whatever
// slide still carries the mark. Our player opens on the marked one: Murs du Temps' category row was saved at its start
// with the third slide marked and slid to its far end as the copy opened, although the capture had put the marks right
// more than once (something wrote them back as the page was saved). So the saved page itself decides here. Rows that
// loop, fade or stand centred are left: there a later slide can truly be the one on show at 0. Other platforms only.
// PRESERVE_OFF=swiperSavedAtStart
export function markSavedPlace($) {
  let n = 0;
  $('[data-pv-swiper]').each((_, sw) => {
    let cfg = {}; try { cfg = JSON.parse($(sw).attr('data-pv-swiper') || '{}'); } catch {}
    if (cfg.autoplay || cfg.loop || cfg.cen || $(sw).hasClass('swiper-centered') || /fade|cube|flip|creative|cards/.test(cfg.effect || '')) return;
    const wr = $(sw).find('.swiper-wrapper, [data-pv-sw-w]').first(); if (!wr.length) return;
    const at = /translate(?:3d|X|Y)?\(([^)]*)\)/.exec(wr.attr('style') || ''); if (!at || at[1].split(',').some((v) => Math.abs(parseFloat(v)) > 1)) return;
    const sl = wr.children('.swiper-slide, [data-pv-sw-s]').toArray(), on = sl.findIndex((e) => $(e).hasClass('swiper-slide-active'));
    if (on < 1) return;
    sl.forEach((e, i) => $(e).toggleClass('swiper-slide-active', i === 0).toggleClass('swiper-slide-next', i === 1).removeClass('swiper-slide-prev'));
    n++;
  });
  return n;
}

// SquareKicker's parts, each played or already settled without its code: the section carousel (SLIDER_SCRIPT), the
// sideways section (HTRACK_SCRIPT), scroll effects (SETTINGS_FX_SCRIPT, or the sampled record), the style presets (class
// names the saved page already carries), the top space of side-by-side first sections (in the saved styles; no home
// page of 34 sites used it) and the start-up call of its pop-up window, which only pages with a pop-up link need.
// Not on the list: its mouse cursors, which have no player of ours yet.
const ADDON_CODE = [/\bSK(SectionSlider|HorizontalScroll|ScrollEffects|SplitPadding|Lightbox)\b/, /\bsk_applyPresets\b/];
// Does this code turn a slideshow the capture recorded (data-pv-gal, played by GALLERY_SCRIPT)? It asks for a part that
// the recorded steps change, by a class of the site's own, writes to a style or a class, and has a timer.
function drivesGallery($, t) {
  if (t.length > 8000 || !/set(Interval|Timeout)\(/.test(t) || !/\.style\b|classList|className/.test(t)) return false;
  const asks = (c) => new RegExp(`(querySelector(All)?\\(\\s*['"\`][^'"\`]*\\.|getElementsByClassName\\(\\s*['"\`])${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(t);
  let hit = false;
  $('[data-pv-gal]').each((_, e) => {
    if (hit) return; let g; try { g = JSON.parse($(e).attr('data-pv-gal')); } catch { return; }
    if (!(g.auto > 0) || !Array.isArray(g.steps)) return;
    const n = Math.max(0, ...g.steps.map((x) => (Array.isArray(x) ? x.length : 0)));
    for (let j = 0; j < n && !hit; j++) {
      const at = g.steps.map((x) => x && x[j]).filter(Array.isArray); if (new Set(at.map((x) => x.slice(0, 2).join('|'))).size < 2) continue;
      const every = String(at[0][0] || '').split(/\s+/).filter((c) => c.length > 3 && at.every((x) => String(x[0] || '').split(/\s+/).includes(c)));
      if (every.some(asks)) hit = true;
    }
  });
  return hit;
}
// Does this code drive the round the capture recorded on parts of the page (timed-parts.mjs)? It names something
// that changes in the round (a class name, two of the words, or one of a picture's photos) and one of the parts it
// changes on (by a class the part always carries, its id, or an attribute of the site's own that it carries: AEO
// Conf's code finds its two pictures by "[data-hero-carousel-image]"; left in, it went on changing them under our
// player, and under our stylesheet's reading of each stop).
function drivesTimedParts($, t) {
  if (!$('html[data-pv-tparts]').length) return false;
  const q = (x) => !!x && (t.includes(`'${x}'`) || t.includes(`"${x}"`) || t.includes('`' + x + '`'));
  let hit = false;
  $('[data-pv-tp]').each((_, e) => {
    if (hit) return; let p; try { p = JSON.parse($(e).attr('data-pv-tp')); } catch { return; }
    const photos = Object.keys(e.attribs).filter((a) => /^data-pv-tpsrc-\d+$/.test(a)).map((a) => String(e.attribs[a]).split(/[?#]/)[0].split('/').pop()).filter((f) => f.length > 5);
    if (!(p.v || []).some(q) && (p.t || []).filter(q).length < 2 && !photos.some((f) => t.includes(f))) return;
    const stable = ($(e).attr('class') || '').split(/\s+/).filter((c) => c && !(p.v || []).includes(c)), id = $(e).attr('id');
    const own = Object.keys(e.attribs).filter((a) => /^data-/.test(a) && !/^data-(pv|preserve|pz)(-|$)/.test(a));
    if (stable.some((c) => t.includes('.' + c) || q(c)) || (id && (t.includes('#' + id) || q(id))) || own.some((a) => new RegExp('\\[\\s*' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[\\]=~|^$*]').test(t))) hit = true;
  });
  return hit;
}
// The recorded round made ready for our player: a round that reaches inside something another player of ours moves
// is left to that player, and every part is put on the stop the round's record names as the saved one (the page went on changing
// between the record and the saving, so parts could be caught on different stops: BetterPet's copy showed the word
// of one stop over the picture of another).
// The stop a round opens on: the one that shows the first of its slides. The live page opens there on every visit; the
// capture caught whichever slide was up (a photographer's gallery opened on its fourth photo, 2026-12-30). Only where
// the round is plainly a row in order: as many parts side by side as there are stops, one marked at each stop, each
// the one after the last. Several such rows (slides and their dots) must agree. Null leaves the saved stop.
export function roundStart($, r, g) {
  const rows = new Map();
  $('[data-pv-tp]').each((_, e) => {
    let p = null; try { p = JSON.parse($(e).attr('data-pv-tp')); } catch {}
    if (!p || (p.g | 0) !== g || !Array.isArray(p.v) || !Array.isArray(p.s) || p.s.length !== r.n) return;
    const m = rows.get(e.parent) || rows.set(e.parent, {}).get(e.parent);
    for (const x of p.v) (m[x] ||= []).push(p.s.map((l, i) => (l.includes(x) ? i : -1)).filter((i) => i >= 0));
  });
  const starts = new Set();
  for (const m of rows.values()) for (const x in m) {
    const at = m[x]; if (at.length !== r.n || at.some((l) => l.length !== 1)) continue;
    if (at.every((l, i) => l[0] === (at[0][0] + i) % r.n)) starts.add(at[0][0]);
  }
  return starts.size === 1 ? [...starts][0] : null;
}
function settleTimedParts($) {
  const root = $('html[data-pv-tparts]'); let c = null; try { c = JSON.parse(root.attr('data-pv-tparts') || 'null'); } catch {}
  const drop = () => { root.removeAttr('data-pv-tparts'); $('[data-pv-tp]').each((_, e) => { for (const a of Object.keys(e.attribs)) if (/^data-pv-tpsrc-\d+$/.test(a)) $(e).removeAttr(a); }).removeAttr('data-pv-tp'); $('[data-pv-tpf]').removeAttr('data-pv-tpf'); return 0; };
  if (!c || !(c.n > 1) || !Array.isArray(c.dt) || ruleOff('timedParts')) return drop();
  // (More than one round on the page: c.more, each part saying which with g. One that is not a round is left out.)
  const rounds = [c, ...(Array.isArray(c.more) ? c.more : [])].map((r) => (r && r.n > 1 && Array.isArray(r.dt) ? r : null));
  let n = 0;
  // (One part inside such a player means the round was that player's: its dots or counter elsewhere on the page
  // would be moved by two timers. The whole round is left to it.)
  if ($('[data-pv-tp]').filter((_, e) => $(e).closest('[data-pv-gal], [data-pv-swiper], [data-pv-scr], [data-pv-cycle], [data-pv-tick], [data-pv-lottie], [data-pv-htrack]').length > 0).length) return drop();
  if (!ruleOff('roundFromFirst')) {
    let moved = 0; rounds.forEach((r, g) => { const k = r && roundStart($, r, g); if (k != null && k !== r.cur) { r.cur = k; moved++; } });
    if (moved) root.attr('data-pv-tparts', JSON.stringify(c));
  }
  $('[data-pv-tp]').each((_, e) => {
    let p = null; try { p = JSON.parse($(e).attr('data-pv-tp')); } catch {}
    const r = p && rounds[p.g | 0];
    if (!p || !r || !Array.isArray(p.s) || p.s.length !== r.n) { $(e).removeAttr('data-pv-tp'); return; }
    // A name the round turns over is the round's: the tour of window widths met it on whichever slide was up at the
    // time and took it for that width's doing (a gallery stood on its fourth slide in windows 1716 to 1739 wide).
    if (Array.isArray(p.v) && !ruleOff('roundOwnsName')) dropWidthKeys($, e, (k) => k[0] === '.' && p.v.includes(k.slice(1)));
    const cur = ((r.cur | 0) % r.n + r.n) % r.n;
    // One driver for one part: a picture the round fades in every few seconds was also recorded as coming in when
    // scrolled to (the recorder saw it fade while it scrolled), and that entrance held it hidden at every stop after
    // (three of BetterPet's five pictures on phone).
    $(e).removeAttr('data-pv-reveal').removeAttr('data-pv-appear');
    // (Nor is it tied to the scroll: a turn that came while we scrolled read as a switch at that place, and would have
    // hidden Glacier's line there whatever its round says; 2026-12-29. Other platforms. PRESERVE_OFF=timedNotSpied)
    if (otherPlatform() && !ruleOff('timedNotSpied') && $(e).attr('data-pv-spy')) { let v = null; try { v = JSON.parse($(e).attr('data-pv-spy')).v; } catch {} if (Array.isArray(v) && v.every((x) => /^\[aria-/.test(x) || (p.v || []).includes(x))) $(e).removeAttr('data-pv-spy'); }
    for (const x of p.v || []) $(e).toggleClass(x, p.s[cur].includes(x));
    if (Array.isArray(p.t) && typeof p.t[cur] === 'string' && !$(e).children().length) $(e).text(p.t[cur]);
    // A part shown or hidden by its own style (a slide) is shown as at the saved stop.
    if (Array.isArray(p.d) && typeof p.d[cur] === 'string') { const st = String($(e).attr('style') || '').replace(/(^|;)\s*display\s*:[^;]*/gi, '$1').replace(/^;+|;+$/g, '').trim(); const v = p.d[cur] ? 'display:' + p.d[cur] : ''; const out = [st, v].filter(Boolean).join(';'); if (out) $(e).attr('style', out); else $(e).removeAttr('style'); }
    // A picture gets the saved stop's photo (the capture's note of the photo it happened to show goes: export-static
    // would put that one back).
    if (Array.isArray(p.p)) { const u = $(e).attr('data-pv-tpsrc-' + p.p[cur]); if (u) { $(e).attr('src', u).removeAttr('data-preserve-current'); if (Array.isArray(p.al)) { if (p.al[cur] == null) $(e).removeAttr('alt'); else $(e).attr('alt', p.al[cur]); } } }
    n++;
  });
  return n || drop();
}
const WAITS_FOR_PAGE = /(?:jQuery|\$)\s*\(\s*document\s*\)\s*\.\s*ready\s*\(|(?:jQuery|\$)\s*\(\s*(?:async\s+)?function\b|addEventListener\(\s*['"](?:DOMContentLoaded|load)['"]/;
// A mark the owner's code leaves on a part once it has set the part up, and looks for first so as not to set it up
// twice (data-…-ready="1"). The page was saved after the code had run, mark and all, so in the copy the same code
// found its mark, took the part as set up and left: a carousel that could not be dragged or moved by its arrows
// (first-copy fix, 2026-12-22). The names are read from the kept code itself: a data attribute it both writes and
// looks for, whose name ends in a word for "set up". The saved marks are taken off; the code puts them back.
const GUARD_WORD = /(?:ready|init|inited|initiali[sz]ed|loaded|bound|setup|mounted|enhanced|processed)$/i;
function initGuards(code) {
  const names = new Set(), attr = (d) => 'data-' + d.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  for (const m of code.matchAll(/(?:setAttribute|\.attr)\(\s*['"](data-[\w-]+)['"]\s*,/g)) names.add(m[1]);
  for (const m of code.matchAll(/\.dataset\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)) names.add(attr(m[1]));
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...names].filter((n) => {
    if (!GUARD_WORD.test(n)) return false;
    const camel = n.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    return new RegExp(`(?:getAttribute|hasAttribute)\\(\\s*['"]${esc(n)}['"]\\s*\\)|\\.attr\\(\\s*['"]${esc(n)}['"]\\s*\\)|\\[${esc(n)}[\\]=~^$*|]|\\.dataset\\.${esc(camel)}\\b(?!\\s*=(?!=))`).test(code);
  });
}
function dropInitGuards($, code) {
  if (ruleOff('ownerInitGuards')) return 0;
  let n = 0;
  for (const name of initGuards(code)) $(`[${name}]`).each((_, e) => { $(e).removeAttr(name); n++; });
  return n;
}
function ownerScriptKind($, el, captured = CAPTURED) {
  if ($(el).attr('src')) return null;
  const type = ($(el).attr('type') || '').toLowerCase();
  if (type && !/javascript|module|ecmascript/.test(type)) return null;
  const t = $(el).html() || '';
  // Code in the page's head is the platform's start-up code, font loaders and trackers, with one exception: a site's
  // "header code" box, where owners paste code that waits for the page to be read and then works on it (a headline
  // whose last word changes every four seconds; dropped with the rest of the head, the copy stayed on one word,
  // 2026-12-22). Head code is looked at only when it waits that way; everything below applies to it as to any other.
  if (!$(el).parents('body').length && (ruleOff('headOwnerCode') || !$(el).parents('head').length || !WAITS_FOR_PAGE.test(t))) return null;
  if (!t.trim() || DROP_INLINE.some((r) => r.test(t))) return null;
  if (/XMLHttpRequest|sendBeacon|\$\.ajax|WebSocket|importScripts|document\.write|\.src\s*=\s*['"]https?:/.test(t)) return null;
  // Code that loads its own files (a library from a CDN, a 3D model: Fils de Graphiste's bird, 58-site run m6
  // 2026-11-29) is kept when every file it names was saved at capture: the copy serves those files itself
  // (export-static.mjs ownerFiles), and the owner's fetch reads them without a connection (OWNER_FETCH).
  // One driver for one part: code that defines a custom element the capture recorded as a slideshow (our player
  // replays it, GALLERY_SCRIPT) would run it a second time on its own timer, the two taking turns and our stylesheet
  // measured mid-change (Half Baked Harvest's welcome slideshow, Shopify round 1: stuck on its first slide).
  for (const m of t.matchAll(/customElements\.define\(\s*['"`]([a-z][\w.-]*-[\w.-]*)['"`]/g)) {
    let ours = false; try { $(m[1]).each((_, e) => { if ($(e).is('[data-pv-gal]') || $(e).find('[data-pv-gal]').length || $(e).closest('[data-pv-gal]').length) ours = true; }); } catch {}
    if (ours) return null;
  }
  // Nor code that finds a recorded slideshow's moving parts by their class and moves them on its own timer: Rawls' hero
  // was turned by the theme's five seconds and by our recorded rhythm, the two drifted apart, and after half a minute
  // it stepped on and straight back (Shopify working set, 2026-12-28). Only code small enough to be about that
  // slideshow alone. Other platforms only for now. PRESERVE_OFF=ownerSlides
  if (otherPlatform() && !ruleOff('ownerSlides') && drivesGallery($, t)) return null;
  // The same for a class on the page's root that the code switches on a timer, when the capture recorded the round
  // (classCycles, data-pv-tcyc): our player switches it again (TCYC_SCRIPT) and our stylesheet's rules hang on our
  // player's mark. With the owner's code switching it too, the root carried two of the names at once, then none
  // (a footer that changes colour every six seconds, 2026-12-22).
  try {
    const c = JSON.parse($('html[data-pv-tcyc], body[data-pv-tcyc]').first().attr('data-pv-tcyc') || 'null');
    if (c && Array.isArray(c.v) && c.v.length > 1 && c.v.every((x) => t.includes(`'${x}'`) || t.includes(`"${x}"`))) return null;
  } catch {}
  // And for classes and words the code changes on a timer on parts inside the page, when the capture recorded the
  // round (timed-parts.mjs, data-pv-tp): our player goes round and our stylesheet's rules hang on its mark. The owner's
  // code going round too wrote each word twice and, setting a part's whole class afresh, took our stylesheet's name
  // off it: BetterPet's headline word lost its box while its pictures, styled by rules that no longer had that code's
  // class names, stood still (2026-12-22).
  if (!ruleOff('timedParts') && drivesTimedParts($, t)) return null;
  if (/fetch\(|import\(/.test(t) && !filesCaptured(t, captured)) return null;
  // Code that begins by importing a module under a short name ("import { hydrate } from '@theme/section-hydration'")
  // leans on the page's own table of where such names live, which goes with the page's scripts: kept, it only puts an
  // error on every load of the copy and does nothing (a theme's start-up call for its header, kept as "owner code" on
  // Vino Disco; Shopify round 4, 2026-12-22).
  if (/(^|[;\n])\s*import\s*(?:[\w${}*,\s]+?\bfrom\s*)?['"](?![./]|https?:)[^'"]+['"]/.test(t)) return null;
  // An add-on's own code for a part we play ourselves is not the owner's, and we don't ship it: SquareKicker's section
  // slider was kept as "owner code" together with the carousel library it starts (Beachapalooza, gap row 165). Run
  // again on the saved page, where its sections already sit inside the carousel, it took the first of them for the
  // page's first section and added the header's height above it: our stylesheet, measured with it running, kept those
  // 100 px, and the photo strip sat lower than on the live page. Its sideways section's start-up call was kept without
  // the code it calls, an error on every load of Eddie Rocket's copy. A list of names, each for a part our own scripts play.
  if (ADDON_CODE.some((r) => r.test(t))) return null;
  // Code that sends the visitor to another page skips the "snapshot" notice links get (REPLICA_SCRIPT) and lands on a
  // page the Preserve doesn't have. Scrambled code (_0x names) is a paid plugin's, not the owner's; we don't ship it.
  if (/(^|[^\w$])(window\.|document\.|top\.)?location(\.href)?\s*=[^=]|location\.(assign|replace)\s*\(|\b_0x[0-9a-f]{3,}/.test(t)) return null;
  // jQuery's own ways of asking a server (and of loading another script) are network calls too.
  if (/\$\.(get|post|getJSON|getScript|ajax)\s*\(|jQuery\.(get|post|getJSON|getScript|ajax)\s*\(|\.load\(\s*['"`]/.test(t)) return null;
  // Loaders for outside code (tag managers, referral widgets, ad pixels): they inject a script or image from another
  // host, which a copy blocks, leaving a failed request on every load. Owner code that only moves things has none.
  // Tag-manager-injected tags carry an empty id and a charset attribute.
  if ($(el).attr('id') === '' && $(el).attr('charset') !== undefined) return null;
  if (/createElement\(\s*[\w'"]+\s*\)[\s\S]{0,400}\.(src|async)\s*=|new\s+Image\s*\(|AnalyticsObject/.test(t)) return null;
  if (/(^|[^\w.$])(Y|Static|Squarespace|SQS)\s*\.|window\.Static|fbq|gtag/.test(t)) return null;
  // Squarespace's own start-up code, which some pages carry in the body (One Mag, 58-site run m7 2026-11-30): it lists
  // Squarespace's script files for its loader, and a copy that kept it pointed at them although it never loads them.
  if (/SQUARESPACE_ROLLUPS|SQUARESPACE_CONTEXT|__templateVersion|Squarespace\s*\[/.test(t)) return null;
  // Code that only puts the whole page into a state (a class on <html> or <body>) the live page had already left when
  // it was captured. The other half, the code that took the class off, was another script the copy drops (Adobe's font
  // loader removes "wf-loading" once the fonts are in), so a copy that kept this half stayed in that state for good:
  // Marine Federal's text came in 3 seconds late on every load, and again each time a slide came round (2026-12-04).
  const roots = t.match(ROOT_ADD_ONLY);
  if (roots) {
    const now = new Set([...($('html').attr('class') || '').split(/\s+/), ...($('body').attr('class') || '').split(/\s+/)]);
    const added = [...t.matchAll(/['"]([\w-]+)['"]/g)].map((m) => m[1]);
    if (added.length && added.every((c) => !now.has(c))) return null;
  }
  // Prototype Shopify adapter: theme and app code (anything naming Shopify, its apps' settings) is the platform's, not the owner's.
  if (process.env.PRESERVE_PLATFORM === 'shopify' && /shopify|appstle|_ABConfig|klaviyo|judgeme|yotpo|rebuy|bold_|loox|okendo|stamped|theme\.|window\.theme/i.test(t)) return null;
  return JQUERY_USE.test(t) ? 'jquery' : 'plain';
}

// Pictures owner code asks for by an address it puts together (export-static.mjs ownerPictures, gap row 123) are
// pointed at the copy's files; one the copy already swapped is found by its file name.
export const IMG_MAP = (m, VARIANT = 'frozen-opt') => (`<script id="preserve-imgmap">(function(){var M=${JSON.stringify(m).replace(/</g, '\\u003c')};var d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');if(!d||!d.set)return;Object.defineProperty(HTMLImageElement.prototype,'src',{get:d.get,set:function(v){var k=String(v),a;try{var x=new URL(k,location.href);k=x.pathname+x.search}catch(e){}a=M[k]||(k.indexOf('/${VARIANT}/x/')>=0&&(a=/\\/(a\\/[^/?]+)(\\?.*)?$/.exec(k))?a[1]:null);d.set.call(this,a||v)},configurable:true})})();</script>`);

// Libraries the kept owner code calls (gap row 121). Owner code that ran on a library the page loaded from a public
// code host (Sander Martens' and Strong Sites' card tilt calls VanillaTilt from cdnjs; Naughty Nancy's typed words call
// Typed from unpkg) threw on the copy, which drops
// every script loaded by address: the call found no library. A library is kept, served from the capture's own copy of
// its file, when the capture saved it and it puts on the page a name the kept owner code uses without defining it.
// Plugin code (jsdelivr's /gh/ builds of Squarespace plugins), jQuery (build.mjs brings its own) and plugins we stand
// in for are never kept.
// Webflow serves GSAP and its add-ons itself, from its files host under /gsap/ (10 of 30 sites in Webflow round 0);
// the same library as cdnjs's copy, so the same rule. Nothing else on that host is a library.
const LIB_HOSTS = /^(cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|cdn\.prod\.website-files\.com)$/;
const GSAP_KEYS = [['scrollTrigger', 'ScrollTrigger'], ['scrollTo', 'ScrollToPlugin'], ['motionPath', 'MotionPathPlugin'], ['drawSVG', 'DrawSVGPlugin'], ['morphSVG', 'MorphSVGPlugin'], ['scrambleText', 'ScrambleTextPlugin']];
// A "prove you are human" box on a form (reCAPTCHA) does nothing on a copy, so its frame and its floating badge go.
// But one that stood in the form as a box of its own held room there: taken out whole, the button under it moved up
// and everything below the form with it (wepropel.org's newsletter form, Dec 23: the form came out 78 px shorter,
// and the footer under it sat higher than on the live page). The room stays, as an empty box the size of the one the
// box's own code had drawn (the size it wrote on the box around its frame); one with no such box, or one held off the
// page, goes as before. Switch: PRESERVE_OFF=captchaSpace.
export function keepCaptchaSpace($) {
  // (Shopify's is "Protected by hCaptcha", put in once a form is touched and dressed by a style of its own that isn't kept:
  // it stood as plain words at the foot of Mycurestore's phone copy, 2026-12-27.)
  $('.grecaptcha-badge,#shop-hcaptcha-badge-container').remove();
  $('[class*="recaptcha"]').each((_, el) => {
    const $el = $(el); if (!$el.parent().length || $el.parents('[class*="recaptcha"]').length) return;
    let box = null;
    if (!ruleOff('captchaSpace')) $el.find('div[style]').each((_, d) => {
      if (box) return; const st = $(d).attr('style') || '';
      if (/position\s*:\s*(fixed|absolute)|visibility\s*:\s*hidden|display\s*:\s*none/i.test(st) || !$(d).find('iframe[src*="recaptcha"]').length) return;
      const w = /(?:^|;)\s*width\s*:\s*([\d.]+)px/i.exec(st), h = /(?:^|;)\s*height\s*:\s*([\d.]+)px/i.exec(st);
      if (w && h && +w[1] >= 20 && +h[1] >= 20) box = [Math.round(+w[1]), Math.round(+h[1])];
    });
    if (box && !/position\s*:\s*(fixed|absolute)|display\s*:\s*none/i.test($el.attr('style') || '')) $el.empty().append(`<div data-pv-room="" aria-hidden="true" style="width:${box[0]}px;max-width:100%;height:${box[1]}px"></div>`);
    else $el.remove();
  });
}

const LIB_SKIP = /jquery|adaptive-background|recaptcha|\/gh\//i;
const NOT_LIB = new Set(['if', 'for', 'while', 'switch', 'return', 'typeof', 'function', 'catch', 'new', 'await', 'async', 'case', 'else', 'try', 'void', 'delete', 'this', 'super', 'import', 'export', 'document', 'window', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'cancelAnimationFrame', 'IntersectionObserver', 'ResizeObserver', 'MutationObserver', 'getComputedStyle', 'matchMedia', 'Element', 'HTMLElement', 'Node', 'NodeList', 'Image', 'Audio', 'FormData', 'scrollTo', 'scrollBy', 'innerWidth', 'innerHeight', 'scrollX', 'scrollY', 'pageYOffset', 'alert', 'screen', 'jQuery', 'Squarespace', 'Static', 'SQS']);
// The names a library puts on the page, found by running it against a stand-in page that answers every question
// with nothing (no network, no real page): "var VanillaTilt=", gsap's "(t=t||self).gsap=", a UMD wrapper's "e.Typed=".
// A library's own promise can fail on the stand-in page after its script has returned (a Swiper bundle that asks for
// "URL" inside an async function; Art Explora, Webflow round 0, 2026-12-09): that failure is the stand-in's, never the
// build's, and must not end the build.
process.on('unhandledRejection', (e) => { if (/evalmachine/.test(String(e?.stack))) return; throw e; });
function libNames(text) {
  const deep = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : deep()), apply: () => deep(), construct: () => deep(), has: () => true });
  const noop = () => {};
  // The page's own classes are real ones with a prototype: SplitType reads Element.prototype.append while it loads, an
  // arrow function has no prototype, and the library stopped before putting its name on the page, so it was dropped and
  // the owner's code ended at "SplitType is not defined" (Innovators Uncensored, Webflow round 1, 2026-12-10).
  const klass = () => function () {};
  const ctx = vm.createContext({ document: deep(), navigator: { userAgent: '' }, location: { href: '' }, console: { log: noop, warn: noop, error: noop, info: noop }, setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop, cancelAnimationFrame: noop, addEventListener: noop, removeEventListener: noop, matchMedia: () => ({ matches: false, addListener: noop, addEventListener: noop }), getComputedStyle: () => deep(), HTMLElement: klass(), Element: klass(), Node: klass(), Event: klass(), CustomEvent: klass(), DocumentFragment: klass() });
  vm.runInContext('var window=this,self=this,globalThis=this;', ctx);
  const before = new Set(Object.getOwnPropertyNames(ctx));
  try { vm.runInContext(text, ctx, { timeout: 2000 }); } catch {}
  return Object.getOwnPropertyNames(ctx).filter((n) => !before.has(n));
}
export function ownerLibs($, siteDir) {
  const keep = new Set();
  let manifest; try { manifest = JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8')); } catch { return keep; }
  // Names in strings and comments ('scale(1.1)' in a style) are not calls. Each script's own names count only for it
  // (Strong Sites' "var gsap=window.gsap" in one script, bare gsap calls in the next).
  const used = new Set(), perScript = [], addOns = new Set(GSAP_KEYS.map(([, lib]) => lib));
  for (const el of $('script').toArray()) {
    if (/json|x-preserve-acts/.test($(el).attr('type') || '') || !ownerScriptKind($, el)) continue;
    const mine = new Set(); perScript.push(mine);
    for (const m of ($(el).html() || '').matchAll(/\.registerPlugin\s*\(([^)]*)\)/g)) for (const n of m[1].split(',')) addOns.add(n.trim());
    const code = ($(el).html() || '').replace(/\/\*[\s\S]*?\*\/|(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\/[^\n]*/g, (m) => (m[0] === '/' ? ' ' : '""'));
    const declared = new Set([...code.matchAll(/\b(?:var|let|const|function|class)\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
    for (const m of code.matchAll(/(?<![\w$.])(?:new\s+)?([A-Za-z_][\w$]{2,})\s*[.(]/g)) if (!declared.has(m[1])) (used.add(m[1]), mine.add(m[1]));
    for (const m of code.matchAll(/(?<![\w$.])window\.([A-Za-z_][\w$]{2,})(?!\s*=[^=])/g)) (used.add(m[1]), mine.add(m[1]));
    // A name handed over as it is: gsap.registerPlugin(ScrollTrigger, SplitText). Katapult Ocean's code did only that
    // with ScrollTrigger before its first call, the add-on was dropped, and the code stopped at "ScrollTrigger is not
    // defined" (Webflow round 0, 2026-12-10).
    for (const m of code.matchAll(/[(,]\s*([A-Z][\w$]{2,})\s*(?=[,)])/g)) if (!declared.has(m[1])) (used.add(m[1]), mine.add(m[1]));
    // GSAP add-ons asked for by a setting alone: gsap.from(x, { scrollTrigger: {...} }) never says "ScrollTrigger", the
    // add-on signs itself up when its file loads (Innovators Uncensored: its words light up as the page scrolls).
    for (const [key, lib] of GSAP_KEYS) if (new RegExp('(?<![\\w$.])' + key + '\\s*:').test(code)) (used.add(lib), mine.add(lib));
  }
  for (const n of [...used]) if (NOT_LIB.has(n) || n in globalThis) used.delete(n);
  if (!used.size) return keep;
  const cand = [], away = new Set();
  for (const el of $('script[src]').toArray()) {
    let abs; try { abs = new URL($(el).attr('src'), 'https://x/').href; } catch { continue; }
    const u = new URL(abs);
    if (LIB_SKIP.test(abs)) continue;
    const elsewhere = !LIB_HOSTS.test(u.host) || (u.host === 'cdn.jsdelivr.net' && !u.pathname.startsWith('/npm/')) || (u.host === 'cdn.prod.website-files.com' && !u.pathname.startsWith('/gsap/'));
    if (elsewhere && ruleOff('ownerLibsWhole')) continue;
    const e = manifest[abs];
    if (!e || e.status !== 200 || !e.file) continue;
    let text; try { if (elsewhere && fs.statSync(path.join(siteDir, 'raw', e.file)).size > 200000) continue; text = fs.readFileSync(path.join(siteDir, 'raw', e.file), 'utf8'); } catch { continue; }
    const names = libNames(text);
    // A small library file kept somewhere other than the library hosts (a GSAP add-on on a pen's own file store) is
    // not kept, and the code that needs it stops where it first asks for it. Its names are noted when the name is an
    // add-on to a library (handed to registerPlugin, or one of GSAP's): a platform's own script, which much owner code
    // names in passing ("Webflow.push"), is never a reason to leave a library out. See below.
    if (elsewhere) { if (names.length && names.length <= 3) for (const n of names) if (used.has(n) && addOns.has(n)) away.add(n); continue; }
    cand.push([el, names]);
  }
  for (const [, names] of cand) for (const n of names) away.delete(n);
  // A library is kept for owner code that can run whole. Code that also needs a library we do not keep stops part way,
  // and what it had started runs on with nothing to steer it: a row of photos the site moves sideways as the page
  // scrolls (a GSAP tween handed to ScrollTrigger, which came from another host) slid to its end by itself in three
  // seconds each time the copy opened, over the movement the capture had recorded (Jeremy's review of spot check 4,
  // 2026-12-24, gap row 289). With no library such code stops at its first line that asks for one, and the recorded
  // movement is what the copy shows. PRESERVE_OFF=ownerLibsWhole
  let whole = used;
  if (away.size) { whole = new Set(); for (const mine of perScript) if (![...mine].some((n) => away.has(n))) for (const n of mine) if (used.has(n)) whole.add(n); }
  for (const [el, names] of cand) if (names.some((n) => whole.has(n))) keep.add(el);
  return keep;
}

// Kept owner code runs the same on every load (custom code stage one, Jeremy 2026-10-29): it sees a clock that reads
// the moment of capture (moving on with the page's own timer, so its animations still run) and randomness seeded from
// the page, so a "quote of the day" or a shuffled grid shows what the person reviewed. Only owner code sees these: each
// kept script is wrapped in a block that shadows Date and Math, and our own scripts keep the real ones.
const STEADY_SCRIPT = (t0, seed) => `<script id="preserve-steady">(function(){var D=Date,T0=${t0},P=performance;
function now(){return T0+Math.round(P.now())}
function PvDate(){if(!(this instanceof PvDate))return new D(now()).toString();var a=[].slice.call(arguments);return a.length?new(Function.prototype.bind.apply(D,[null].concat(a))):new D(now())}
PvDate.prototype=D.prototype;PvDate.now=now;PvDate.parse=D.parse;PvDate.UTC=D.UTC;
var s=${seed}>>>0;function rnd(){s=(s+0x6D2B79F5)>>>0;var t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}
var M=Object.create(Math);M.random=rnd;window.__pvDate=PvDate;window.__pvMath=M})();</script>`;
const JQUERY_FILE = path.join(path.dirname(new URL(import.meta.url).pathname), 'vendor', 'jquery-3.7.1.min.js');
// Owner code also reads the page's address as it was at capture (its path and query: Fils de Graphiste's bird shows
// only on the home page, and a copy's own address is /c/<id>/desktop), and code that loads its own files gets a fetch
// that reads them from the copy (OWNER_FETCH). Only when it uses them and doesn't name its own.
// A module's own import lines only parse at the top of the script, so they stay above the wrapper (Girlfriend's theme
// module, Shopify round 1: wrapped whole, it never ran).
const IMPORT_LINE = /^[ \t]*import\s*(?:[\w$*{}\s,]+?\s*from\s*)?(["'])[^"'\n]+\1[ \t]*;?[ \t]*$/gm;
const ownerWrap = (all) => {
  const imports = []; const code = all.replace(IMPORT_LINE, (m) => { imports.push(m.trim().replace(/;?$/, ';')); return ''; });
  const own = (n) => new RegExp(`(var|let|const|function|class)\\s+${n}\\b|[,(]\\s*${n}\\s*[,)=]`).test(code);
  const loc = /(^|[^\w$.])location\.(pathname|search)/.test(code) && !own('location') ? ',location=window.__pvLoc||window.location' : '';
  const get = /(^|[^\w$.])fetch\(/.test(code) && !own('fetch') ? ',fetch=window.__pvFetch||window.fetch' : '';
  // Its timers, asked for by name so the page our stylesheet is measured in can leave the long ones unrun
  // (own-css.mjs, __pvOwnerTimeout): everywhere else these are the browser's own.
  const tm = ruleOff('holdOwnerTimers') ? '' : ['Timeout', 'Interval'].filter((n) => new RegExp(`(^|[^\\w$.])set${n}\\(`).test(code) && !own('set' + n)).map((n) => `,set${n}=window.__pvOwner${n}||window.set${n}.bind(window)`).join('');
  return `${imports.join('')}{const Date=window.__pvDate||window.Date,Math=window.__pvMath||window.Math${loc}${get}${tm};try{${code}\n}catch(e){}}`;
};
// Owner code that has to wait for the page to be read (it uses jQuery, which comes in after) runs from our own
// "page is read" listener. Code that itself waits for that same signal (document.addEventListener('DOMContentLoaded',
// ...), as most hand-written snippets do) would then wait for good: a listener added while the signal is being
// given out is not called. A carousel's own "next slide every seven seconds" never started, and a page-wide colour
// that changes on a timer stood still (first-copy fixes of 2026-12-17, two sites). So while the code runs, such
// listeners are collected, and called once it has run, in the order they were added.
const ownerLate = (code) => `document.addEventListener('DOMContentLoaded',function(){var A=document.addEventListener,Q=[];document.addEventListener=function(t,f){if(t==='DOMContentLoaded'&&f){Q.push(f);return}return A.apply(this,arguments)};try{${ownerWrap(code)}}finally{document.addEventListener=A}Q.forEach(function(f){try{var e=new Event('DOMContentLoaded',{bubbles:true});if(typeof f==='function')f.call(document,e);else f.handleEvent(e)}catch(x){}})});`;
// The page's address as owner code sees it: the copy's own, with the path and query it had at capture.
const OWNER_LOC = (url) => { let p = '/', q = ''; try { const u = new URL(url); p = u.pathname; q = u.search; } catch {} return `<script id="preserve-loc">(function(){var L=location,P=${JSON.stringify(p)},Q=${JSON.stringify(q)};
window.__pvLoc=new Proxy(L,{get:function(t,k){if(k==='pathname')return P;if(k==='search')return Q;var v=L[k];return typeof v==='function'?v.bind(L):v}})})();</script>`; };
// Files owner code loads (export-static.mjs ownerFiles) are read without a connection, which a Preserve never makes: each
// such file also sits beside the page as a script holding its bytes (a/<file>.b64.js), and fetch hands those back. So
// are files the page makes for itself (blob: addresses: the textures inside Fils de Graphiste's bird model, which its
// model loader reads back with fetch). The page's own fetch does this too, so libraries the owner code loads get it.
const OWNER_FETCH = `<script id="preserve-fetch">(function(){var F=window.__pvFiles||{},W={},R=window.fetch,B=new Map(),C=URL.createObjectURL,V=URL.revokeObjectURL;
URL.createObjectURL=function(o){var u=C.call(URL,o);if(o instanceof Blob)B.set(u,o);return u};URL.revokeObjectURL=function(u){B.delete(u);return V.call(URL,u)};
window.__pvFile=function(n,b){(W[n]||[]).forEach(function(f){f(b)})};
window.__pvFetch=function(i,o){var u;try{u=new URL(typeof i==='string'?i:i.url,document.baseURI)}catch(e){return R?R.apply(window,arguments):Promise.reject(e)}
if(u.protocol==='blob:'&&B.has(u.href)){var bl=B.get(u.href);return Promise.resolve(new Response(bl,{status:200,headers:{'content-type':bl.type||'application/octet-stream'}}))}
var n=Object.keys(F).find(function(k){return new URL(k,document.baseURI).href===u.href});if(!n)return R?R.apply(window,arguments):Promise.reject(new TypeError('Failed to fetch'));
return new Promise(function(ok,no){(W[n]=W[n]||[]).push(function(b){var s=atob(b),a=new Uint8Array(s.length);for(var j=0;j<s.length;j++)a[j]=s.charCodeAt(j);ok(new Response(a,{status:200,headers:{'content-type':F[n]}}))});
var e=document.createElement('script');e.src=n+'.b64.js';e.onerror=function(){no(new TypeError('Failed to fetch'))};document.head.appendChild(e)})};window.fetch=window.__pvFetch})();</script>`;

export { RUN_SCRIPT, DISMISS_SCRIPT, settleTimedParts, drivesTimedParts, revealScript, loopInOrder, openOnFirst, DIR_SCRIPT, SCENE_SCRIPT, HEADER_SCRIPT, HEADER_SCROLL_SCRIPT, PARALLAX_SCRIPT, LIGHTBOX_SCRIPT, FLUID_IMAGE_SCRIPT, fitScript, MOTION_SCRIPT, CARD_REVEAL_SCRIPT, MEGAMENU_SCRIPT, SUMMARY_PAGER_SCRIPT, MENU_SCRIPT, SLIDER_SCRIPT, DIMS_CSS, GALLERY_SCRIPT, SHAPES_SCRIPT, FOLLOW_SCRIPT, POINTER_SCRIPT, SCROLL_SHOW_SCRIPT, SPY_SCRIPT, GLIDE_SCRIPT, SCROLL_FX_SCRIPT, SETTINGS_FX_SCRIPT, HTRACK_SCRIPT, VIEW_FX_SCRIPT, NEWSLETTER_FIT_SCRIPT, HOVER_FX_CSS, APPEAR_SCRIPT, REVEAL_SCRIPT, TRAIL_SCRIPT, PARALLAX7_SCRIPT, TICKER_SCRIPT, SFILM_SCRIPT, CYCLE_SCRIPT, TCYC_SCRIPT, ADAPTIVE_BG_SCRIPT, ACT_SCRIPT, fixSharedAdds, GRAIN_SCRIPT, LIQUID_SCRIPT, REFRACT_SCRIPT, FAINT_TAP_SCRIPT, isOwnerScript, ownerScriptKind, initGuards, dropInitGuards, ownerWrap, ownerLate, OWNER_LOC, OWNER_FETCH };

export function buildVariant(siteDir, name, { hosts, siteHost }) {
  if (!VARIANTS[name]) throw new Error('unknown copy kind: ' + name);
  const outDir = path.join(siteDir, 'variants', name);
  fs.mkdirSync(outDir, { recursive: true });
  const pages = { 'desktop.html': 'rendered-desktop.html', 'mobile.html': 'rendered-mobile.html' };
  const report = { scripts: [] };
  try { CAPTURED = new Set(Object.entries(JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8'))).filter(([, e]) => e && e.status === 200).map(([u]) => u)); } catch { CAPTURED = new Set(); }
  // What the page's stylesheet files wait for (dropOverlays): read once for all layouts.
  const WAITED = [];
  try { for (const e of Object.values(JSON.parse(fs.readFileSync(path.join(siteDir, 'manifest.json'), 'utf8')))) if (e && e.status === 200 && /css/.test(e.ct || '') && e.file) { try { const t = fs.readFileSync(path.join(siteDir, 'raw', e.file), 'utf8'); if (t.includes(':has(')) WAITED.push(...waitedFor(t)); } catch {} } } catch {}
  for (const [outName, src] of Object.entries(pages)) {
    let html = fs.readFileSync(path.join(siteDir, src), 'utf8');
    const $ = cheerio.load(html);
    // Marketing overlays.
    const shells = dropOverlays($, OVERLAY_SELECTORS.join(','), WAITED); if (shells) (report.overlayShells ||= {})[outName] = shells;
    const lifted = liftInert($); if (lifted) (report.inertLifted ||= {})[outName] = lifted;
    playingState($);
    $('head').prepend(OVERLAY_CSS);
    if (outName === 'mobile.html') $('head').append(CLIP_CSS);
    if (outName === 'mobile.html' && otherPlatform() && !ruleOff('bodyLock')) $('body').append(BODY_LOCK_SCRIPT);
    if (otherPlatform() && !ruleOff('ownShutHeld') && $('[data-pv-ownshut][id]').length) $('body').append(OWN_SHUT_SCRIPT);
    // A page a smooth-scrolling library held in place, let go in the capture (lib.mjs unholdPage): let go here too.
    if ($('html[data-pv-unheld]').length && $('[data-pv-held]').length) $('head').append(`<style id="pv-unhold">${UNHOLD_CSS}</style>`);
    arrowsAtOpen($);
    // A file's fingerprint (integrity="sha384-...", on every Webflow stylesheet) no longer matches once the addresses
    // inside the file point at the copy, and the browser then refuses the whole file: the copy came out with no
    // styles at all (Kelly Agency, Webflow round 0, 2026-12-09). The copy serves its own files; the fingerprint goes.
    $('link[integrity], script[integrity]').removeAttr('integrity');
    // Spam-protection and tracking frames (reCAPTCHA on forms etc.) do nothing on a copy and throw errors offline.
    keepCaptchaSpace($);
    $('iframe').filter((_, el) => /recaptcha|doubleclick|facebook\.com\/tr|googletagmanager/.test($(el).attr('src') || '')).remove();
    // Plugins we stand in for, noted before the page's scripts are dropped.
    const adaptiveBg = $('script[src*="adaptive-background"]').length ? (($('script:not([src])').map((_, el) => $(el).html()).get().join('\n').match(/adaptiveBackground\s*=\s*(\d+|true)/) || [])[1] || null) : null;
    // Scripts.
    let owners = 0, jq = 0;
    const libs = ownerLibs($, siteDir);
    $('script').each((_, el) => {
      const ok = !/ld\+json|application\/json|application\/x-preserve-acts/.test($(el).attr('type') || '') ? ownerScriptKind($, el) : null;
      if (libs.has(el)) { if (outName !== 'mobile.html') report.scripts.push({ keep: true, kind: 'library the owner code uses', what: ($(el).attr('src') || '').slice(0, 140) }); $(el).attr('data-pv-ownlib', ''); return; }
      const c = (/ld\+json|application\/json|application\/x-preserve-acts/.test($(el).attr('type') || '') ? { keep: true, kind: 'data' } : ok === 'plain' ? { keep: true, kind: 'site owner code (self-contained)', what: ($(el).html() || '').trim().slice(0, 100) } : ok === 'jquery' ? { keep: true, kind: 'site owner code (uses jQuery)', what: ($(el).html() || '').trim().slice(0, 100) } : { keep: false, kind: 'all scripts dropped' });
      if (/^site owner code/.test(c.kind || '')) { const g = dropInitGuards($, $(el).html() || ''); if (g) (report.ownerInitGuards ||= {})[outName] = ((report.ownerInitGuards || {})[outName] || 0) + g; }
      if (c.kind === 'site owner code (self-contained)') { $(el).html(ownerWrap($(el).html())).attr('data-pv-owner', String(owners++)); }
      // jQuery comes in after the page is read (deferred, so it never holds up the first screen), so code written for it
      // waits for that moment; by then the page is all there, as it was when the owner's code ran on the live site.
      if (c.kind === 'site owner code (uses jQuery)') { $(el).html(ownerLate($(el).html())).attr('data-pv-owner', String(owners++)).attr('data-pv-lib', 'jquery'); jq++; }
      if (outName !== 'mobile.html') report.scripts.push({ keep: c.keep, kind: c.kind, what: (c.what || '').slice(0, 140) });
      if (!c.keep) $(el).remove();
    });
    // A summary carousel the owner's kept code moves on by pressing its arrow on a timer opens on its first page
    // (SUMMARY_PAGER_SCRIPT), not where the capture happened to leave it.
    if (owners && $('script[data-pv-owner]').toArray().some((el) => /summary-carousel-pager-next/.test($(el).html() || ''))) $('.summary-block-setting-design-carousel .summary-item-list').attr('data-pv-first', '');
    // The steady clock and randomness come first, so owner code anywhere on the page finds them.
    if (owners) {
      const t0 = Math.round(fs.statSync(path.join(siteDir, src)).mtimeMs);
      const seed = [...(siteHost || name)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
      $('head').prepend(STEADY_SCRIPT(t0, seed));
      if ($('script[data-pv-owner]').toArray().some((x) => /location=window\.__pvLoc/.test($(x).html() || ''))) {
        let at = ''; try { at = JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8')).finalUrl; } catch {}
        $('head').prepend(OWNER_LOC(at));
      }
      if ($('script[data-pv-owner]').toArray().some((x) => /fetch=window\.__pvFetch/.test($(x).html() || ''))) $('head').append(OWNER_FETCH);
    }
    if (jq) {
      fs.mkdirSync(path.join(outDir, 'pv-lib'), { recursive: true });
      fs.copyFileSync(JQUERY_FILE, path.join(outDir, 'pv-lib', path.basename(JQUERY_FILE)));
      $('head').append(`<script id="preserve-lib-jquery" defer src="pv-lib/${path.basename(JQUERY_FILE)}"></script>`);
    }
    {
      $('noscript').remove();
      $('link[rel=preload][as=script],link[rel=modulepreload]').remove();
      $('*').each((_, el) => { for (const a of Object.keys(el.attribs || {})) if (/^on/i.test(a)) $(el).removeAttr(a); });
    }
    // Turn off overlay features in the Squarespace context so its scripts don't create them later.
    $('script').each((_, el) => {
      const t = $(el).html();
      if (t && t.includes('SQUARESPACE_CONTEXT')) {
        $(el).html(t.replace(/"isCookieBannerEnabled":true/g, '"isCookieBannerEnabled":false')
          .replace(/"announcementBarSettings":\{/g, '"announcementBarSettings":{"disabled":true,')
          .replace(/"popupOverlaySettings":\{/g, '"_popupOverlaySettings":{'));
      }
    });
    // Connections to hosts the copy never uses.
    $('link[rel~=preconnect],link[rel~=dns-prefetch]').remove();
    // Prefetch hints are for a later page or script the copy never runs (Shopify themes queue their scripts this way).
    $('link[rel~=prefetch]').remove();
    // Other hints to the browser or to shopping agents about the live site (a page to draw ahead, a file to compress
    // against, the store's commerce manifest): none means anything in a copy, and one that names a stylesheet kept
    // that file beside ours (Contourkin, Shopify round 1).
    $('link[rel~=prerender],link[rel~=compression-dictionary],link[rel~=ucp]').remove();
    // Addresses written relative to the page ("assets/css/style.css", or relative to a <base href="/">) name the live
    // page's folder; the copy's page sits in another folder (/frozen-opt/desktop.html), so they become full addresses on
    // the live site first, which the rest of the build places like any other. Anduril (custom site, 2026-12-23): its
    // only stylesheet was written "assets/css/..." under <base href="/">, the copy asked /frozen-opt/assets/css/..., and
    // the whole page came out unstyled.
    {
      let ci = {}; try { ci = JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8')); } catch {}
      let docBase = null; try { docBase = new URL($('base[href]').first().attr('href') || '', ci.finalUrl || ci.url); } catch {}
      const relative = (v) => v && !/^\s*([a-z][a-z0-9+.-]*:|\/|#|\{|\$)/i.test(v) && v.trim() !== '';
      const full = (v) => { try { return new URL(v.trim(), docBase).href; } catch { return v; } };
      if (docBase && /^https?:$/.test(docBase.protocol)) {
        for (const a of ['href', 'src', 'poster', 'data-src']) {
          $(`[${a}]`).each((_, el) => { if (el.tagName === 'a' && a === 'href') return; const v = $(el).attr(a); if (relative(v)) $(el).attr(a, full(v)); });
        }
        for (const a of ['srcset', 'data-srcset']) {
          $(`[${a}]`).each((_, el) => {
            const v = $(el).attr(a);
            // The list is taken apart as a browser does (srcsetParts), not on "comma, space": Shopify's stock themes write
            // it with no space after the comma, some with a comma in front (",//host/a.jpg?width=165 165w,//host/..."),
            // and the whole list then read as ONE address relative to the page. Kidznbaby's ten brand logos were asked for
            // at "/,/cdn/shop/..." in the copy and came out empty (round 5, 2026-12-25; fine before this step was added).
            // PRESERVE_OFF=srcsetAsBrowser
            if (!ruleOff('srcsetAsBrowser')) { $(el).attr(a, srcsetParts(v).map((part) => { const [u, ...d] = part.split(/\s+/); return [relative(u) ? full(u) : u, ...d].join(' '); }).join(', ')); return; }
            $(el).attr(a, v.split(/,\s+/).map((part) => { const [u, ...d] = part.trim().split(/\s+/); return [relative(u) ? full(u) : u, ...d].join(' '); }).join(', '));
          });
        }
      }
    }
    $('base').remove();
    // Links into this same page (capture.mjs samePageAliases): written with the page's own address or another address of
    // it ("/home#Video" on the home page), they would leave the copy and get the "snapshot" notice. They become "#part",
    // which scrolls the copy there as the live link scrolls the live page.
    {
      let ci = {}; try { ci = JSON.parse(fs.readFileSync(path.join(siteDir, 'capture-info.json'), 'utf8')); } catch {}
      const at = ci.finalUrl || ci.url;
      if (at) {
        const k = (u) => { const x = new URL(u); return x.hostname.replace(/^www\./, '').toLowerCase() + (x.pathname.replace(/\/+$/, '') || '/'); };
        const mine = new Set([k(at), ...(Array.isArray(ci.samePage) ? ci.samePage : []).map((p) => { try { return k(new URL(p, at).href); } catch { return ''; } })]);
        $('a[href*="#"]').each((_, el) => {
          const h = $(el).attr('href');
          if (!h || h[0] === '#') return;
          let u; try { u = new URL(h, at); } catch { return; }
          if (!/^https?:$/.test(u.protocol) || u.hash.length < 2 || !mine.has(k(u.href))) return;
          let id; try { id = decodeURIComponent(u.hash.slice(1)); } catch { return; }
          if (!$('[id]').filter((_, x) => $(x).attr('id') === id).length && !$('[name]').filter((_, x) => $(x).attr('name') === id).length) return;
          $(el).attr('href', u.hash);
        });
      }
    }
    {
      // Below-the-fold images can wait; the first-screen pass (atf.mjs) sets priority on the hero.
      // An image with no width and height attributes may only get a size from its own pixels; lazy, it would never load
      // (capture.mjs adds the attributes wherever it can, so this is the rare leftover).
      // Not the pictures of a strip our ticker moves: saved part-way along, the ones off to the side never came near
      // enough to load, took no room, and the strip's band stood empty and too low (Zalcore's client logos, 2026-12-11).
      // Nor the slides of a row or slideshow that plays by itself: a waiting slide is clipped away, so the browser
      // starts loading its picture only as the slide comes in, and each step of the first round arrives empty. Four
      // small slideshows side by side, a picture every two seconds, showed one picture of four in the phone copy's
      // photo and read as standing still (Tote Label's Instagram tiles, 2026-12-22). The live page loads them all
      // too. Rows a visitor moves by hand keep waiting pictures. Rule eagerAutoSlides.
      imageHints($);
    }
    {
      // Put entrance animations back to their start state; MOTION_SCRIPT plays them.
      $('.preFade,.preSlide,.preScale,.preClip,.preFlex').removeClass('fadeIn slideIn scaleIn clipIn flexIn');
      // A heading Squarespace's word-by-word entrance hides until it splits it into moving words: the capture met it still
      // waiting (Strong Sites' "Get a quote in 1 day." card, built late by the owner's code, waits for the visitor's first
      // scroll; gap row 124). That code is gone, so the copy shows the heading as it rests once revealed.
      $('.animation-segment-parent-hidden').removeClass('animation-segment-parent-hidden');
      // (Custom properties wait under a name of their own: the stylesheet step takes the ones an animation it keeps
      // as written reads, and drops the rest. Rule keyframeVars.)
      $('[data-pv-ws]').each((_, el) => { try { const T = JSON.parse($(el).attr('data-pv-ws')); let cut = 0; const V = {}; for (const k of Object.keys(T)) if (k.startsWith('--')) { V[k] = T[k]; delete T[k]; cut++; } if (cut && !ruleOff('keyframeVars')) $(el).attr('data-pv-wsv', JSON.stringify({ '~': T['~'], ...V })); if (cut) { if (Object.keys(T).some((k) => k !== '~')) $(el).attr('data-pv-ws', JSON.stringify(T)); else $(el).removeAttr('data-pv-ws'); } } catch { $(el).removeAttr('data-pv-ws'); } });
      if ($('[data-pv-ws],[data-pv-wsv]').length) $('body').append(WIDTH_SIZES_SCRIPT);
      if ($('[data-pv-selfh]').length) $('body').append(SELF_HEIGHT_SCRIPT);
      $('body').append(MOTION_SCRIPT);
      if ($('figure.individual-text-animation-slide-up').length) $('body').append(CARD_REVEAL_SCRIPT);
      if ($('.wm-mega-menu .mega-menu-item').length) $('body').append(MEGAMENU_SCRIPT.replace('var CW=1440;', `var CW=${PROFILES[outName === 'mobile.html' ? 'mobile' : 'desktop'].context.viewport.width};`));
      if ($('.summary-block-setting-design-carousel .summary-carousel-pager-next').length) $('body').append(SUMMARY_PAGER_SCRIPT);
      if ($('svg.sqs-shape').filter((_, e) => !!$(e).attr('viewBox')).length) $('body').append(SHAPE_FIT_SCRIPT);
      $('body').append(MENU_SCRIPT);
      if (!ruleOff('loopInOrder')) loopInOrder($);
      openOnFirst($);
      if (otherPlatform() && !ruleOff('swiperSavedAtStart')) markSavedPlace($);
      if (otherPlatform() && !ruleOff('swiperOneSlide')) loneSlides($);
      if (ruleOff('swiperFan')) $('[data-pv-swiper]').attr('data-pv-nofan', '');
      $('body').append(SLIDER_SCRIPT);
      if ($('[data-pv-gal]').length) $('body').append(galleryScript());
      if ($('[data-pv-scr]').length) $('body').append(SCROLLER_SCRIPT);
      if (otherPlatform() && !ruleOff('rowsAhead') && $(ROWS).find('img[loading="lazy"]').length) $('body').append(ROWS_AHEAD_SCRIPT);
      const holdFit = !ruleOff('fitHeldOnDetails') && $('details > summary').length > 0;
      if (holdFit) dropFitActStyles($);
      fitPhotos($, holdFit);
      if (holdFit && $('img[data-pv-fitted]').length) $('body').append(FIT_HOLD_SCRIPT);
      $('[data-pv-fitpc]').each((_, el) => {
        const [l, t, w, h] = $(el).attr('data-pv-fitpc').split(' ');
        const st = ($(el).attr('style') || '').replace(/(^|;)\s*(left|top|width|height)\s*:[^;]*/g, '$1').replace(/;\s*;+/g, ';').replace(/^\s*;/, '').trim();
        $(el).attr('style', `${st}${st && !/;$/.test(st) ? ';' : ''}left:${l}%;top:${t}%;width:${w}%;height:${h}%`).removeAttr('data-pv-fitpc');
      });
      $('[data-pv-ar]').each((_, el) => {
        const [w, h] = $(el).attr('data-pv-ar').split(' ');
        const st = ($(el).attr('style') || '').replace(/(^|;)\s*height\s*:[^;]*/g, '$1').replace(/;\s*;+/g, ';').replace(/^\s*;/, '').trim();
        $(el).attr('style', `${st}${st && !/;$/.test(st) ? ';' : ''}height:auto;aspect-ratio:${w} / ${h}`).removeAttr('data-pv-ar');
      });
      // A box the slideshow player writes the whole style of at each step (a thumbnail in a strip, dimmed or not:
      // data-pv-gal-mark) keeps that addition through the steps. Without it the first step took it off again, and
      // every thumbnail picture filled the whole strip, one over the other, as a smear (Mary Jane's Court, 2026-12-15).
      $('[data-pv-fitbox]').each((_, el) => { const st = ($(el).attr('style') || '').trim(); $(el).attr('style', `${st}${st && !/;$/.test(st) ? ';' : ''}position:relative`).removeAttr('data-pv-fitbox'); if ($(el).attr('data-pv-gal-mark') != null) $(el).attr('data-pv-gal-keep', 'position:relative'); });
      // Each shape's size as captured, written where no later step rewrites it: the stylesheet step saves style
      // attributes back from a browser in which the script below has already moved the shapes, and a shape saved at
      // another line's size was then drawn stretched and out of place (BLS's third underline, gap row 173).
      $('.TextShape-node').each((_, el) => { const st = $(el).attr('style') || '', w = /(?:^|;)\s*width\s*:\s*([\d.]+)px/.exec(st), h = /(?:^|;)\s*height\s*:\s*([\d.]+)px/.exec(st); if (w && h) $(el).attr('data-pv-tsw', w[1]).attr('data-pv-tsh', h[1]); });
      // Shapes are drawn again around their words by the script below at any width: their sizes are its to write, not
      // the width tables' (the two disagreed at 1920 wide on a page with sixteen underlines and circles).
      $('[data-pv-tsw]').each((_, el) => { $(el).removeAttr('data-pv-ws'); $(el).find('[data-pv-ws]').removeAttr('data-pv-ws'); });
      $('body').append(SHAPES_SCRIPT);
      const pxPad = (_, el) => /padding-top:\s*[\d.]+px/.test($(el).attr('style') || '');
      // The page's first section, not one inside the header: Field Theory's mega-menu panels are page sections in the header,
      // so its first real section kept its 1440-wide top space at every width (Jeremy's review 2026-11-30).
      const firstSec = $('section.page-section').filter((_, el) => !$(el).closest('header').length).first();
      const padded = [$('.header-menu').filter(pxPad).first(), firstSec.filter(pxPad)].filter((x) => x.length);
      if (outName !== 'index.html' && padded.length) { padded.forEach((x) => x.attr('data-pv-hpad', '')); $('body').append(HEADER_PAD_SCRIPT(PROFILES[outName === 'mobile.html' ? 'mobile' : 'desktop'].context.viewport.width)); }
      if (outName !== 'index.html' && $('[style*="--image-component-container-height"],[style*="--image-component-container-width"]').length) $('body').append(FLUID_IMAGE_SCRIPT(PROFILES[outName === 'mobile.html' ? 'mobile' : 'desktop'].context.viewport.width));
      // Until then the height we wrote gives way wherever the site's rules set the picture's width alone: the picture
      // keeps its shape at that width, as live. A lazy picture far along a carousel never loads, so it kept our height
      // at the site's width, and one such slide made every card in the row as tall (Linker's press cards, 1,560 px
      // high pictures in 500 px wide cards; Webflow round 1, 2026-12-10). Any height the site sets still wins.
      if ($('img[data-pv-dims]').length) $('head').prepend(DIMS_CSS);
      if ($('[data-pv-cv]').length) $('head').append(CV_CSS);
      // Marks a part carries only while it is in the window (capture.mjs markInViewStates): written in, since the
      // site's code that would put them back as a visitor scrolls is not in the copy.
      // (Not inside a carousel we replay: its slides' marks are the player's to set. Girlfriend Collective's press
      // quotes are mounted only while in the window, and every slide's place in the row came up as such a mark.)
      $('[data-pv-iv]').each((_, el) => { try { const d = $(el).parent().closest('[data-pv-gal],[data-pv-swiper]').length ? {} : JSON.parse($(el).attr('data-pv-iv')); for (const k in d.a || {}) $(el).attr(k, d.a[k]); for (const c of d.c || []) $(el).addClass(c); for (const c of d.x || []) $(el).removeClass(c); for (const k of d.ax || []) $(el).removeAttr(k); } catch {} $(el).removeAttr('data-pv-iv'); });
      if (otherPlatform() && !ruleOff('filmStates')) filmStates($);
      if ($('img[data-pv-dims]').length) $('body').append(DIMS_SCRIPT);
      if ($('canvas[data-preserve-follow], img[data-pv-follow]').length) $('body').append((ruleOff('glowPace') ? '<script>window.__pvGlowOld=1</script>' : '') + FOLLOW_SCRIPT);
      if ($('[data-pv-pointer]').length) $('body').append(POINTER_SCRIPT);
      if ($('#preserve-pf-data').length && $('[data-pv-pf]').length) $('body').append(POINTER_FIELD_SCRIPT);
      countedNumbers($);
      countUps($);
      const splitLate = otherPlatform() && !ruleOff('splitAfterPlayers');
      if (!splitLate) splitText($);
      if ($('[data-pv-scrollshow]').length) $('body').append(SCROLL_SHOW_SCRIPT);
      if ($('[data-pv-goto]').length) $('body').append(GOTO_SCRIPT);
      if ($('[data-pv-spy]').length) {
        const sent = path.join(siteDir, 'server.html'), n = opensWith($, fs.existsSync(sent) ? fs.readFileSync(sent, 'utf8') : ''); if (n) (report.opensWith ||= {})[outName] = n;
        $('body').append(SPY_SCRIPT);
      }
      if ($('[data-pv-hscroll]').length) $('body').append(HEADER_SCROLL_SCRIPT);
      { const css = wbandCss($('[data-pv-wband]').map((_, e) => $(e).attr('data-pv-wband')).get()); if (css) $('head').append(`<style id="preserve-wbands">${css}</style>`); }
      if (otherPlatform() && !ruleOff('dirRestLooks')) dirRestLooks($);
      if ($('[data-pv-dir]').length) $('body').append(dirScript());
      if ($('html[data-pv-pdir],body[data-pv-pdir]').length) $('body').append(PDIR_SCRIPT);
      if ($('video[data-pv-vio]').length) $('body').append(VIO_SCRIPT);
      if ($('[data-pv-hs]').length) $('body').append(HOVER_SCRUB_SCRIPT);
      if ($('[data-pv-cmp]').length) $('body').append(COMPARE_DRAG_SCRIPT);
      if ($('[data-pv-row-at]').length) $('body').append(ROW_PLACES_SCRIPT);
      if ($('[data-pv-rd]').length) $('body').append(ROW_DOTS_SCRIPT);
      if ($('video[data-pv-bar]').length) $('body').append(FILM_BAR_SCRIPT);
      if ($('[data-pv-cc]').length) $('body').append(CARD_COLOURS_SCRIPT);
      if ($('[data-pv-vplay]').length && $('video[data-pv-vbtn]').length) $('body').append(PLAYBTN_SCRIPT);
      if ($('[data-pv-film]').length && $('[data-pv-film-on]').length) $('body').append(FILM_SCRIPT);
      if ($('video[data-pv-vhov]').length) $('body').append(VHOV_SCRIPT);
      if ($('html[data-pv-glide]').length) $('body').append(GLIDE_SCRIPT);
      if ($('[data-parallax-item][data-parallax-id]').length) { parallax7Entrances($); $('body').append(PARALLAX7_SCRIPT); }
      // A piece whose effect is rebuilt from its settings drops the sampled record of the same effect.
      if ($('[data-pv-sfx]').length) { $('[data-pv-sfx]').removeAttr('data-pv-scroll data-pv-scroll-s data-pv-scroll-w data-pv-scroll-h data-pv-scroll-hu'); $('body').append(SETTINGS_FX_SCRIPT); }
      { const n = revealOverStep($); if (n) (report.revealOverStep ||= {})[outName] = n; }
      if (!ruleOff('pinnedJumps')) pinnedJumps($, PROFILES[outName === 'mobile.html' ? 'mobile' : 'desktop'].context.viewport.height);
      if ($('[data-pv-scroll]').length) $('body').append(SCROLL_FX_SCRIPT);
      if ($('.sqs-block .newsletter-form').length) $('body').append(NEWSLETTER_FIT_SCRIPT);
      if ($('[data-pv-htrack]').length) $('body').append(HTRACK_SCRIPT);
      if ($('[data-pv-view]').length) $('body').append(VIEW_FX_SCRIPT);
      // Added here, after the page's scripts were sorted: added before, these two were taken for the owner's code, which
      // the own-stylesheet step leaves out of its before and after photos, so a block hidden at rest showed in one
      // photo and not the other (Air Skydiving Club, 2026-12-03).
      if ($('[data-pv-hover], [data-pv-rest]').length) $('body').append(HOVER_FX_CSS);
      if ($('[data-pv-trail]').length) $('body').append(TRAIL_SCRIPT);
      // Their recorded entrance was a stretch of the same animation: the animation itself now plays.
      if ($('[data-pv-run]').length) { if (ruleOff('scriptRunAnims')) $('[data-pv-run]').removeAttr('data-pv-run'); else { $('[data-pv-run]').removeAttr('data-pv-reveal'); $('body').append(RUN_SCRIPT); } }
      if ($('img[data-pv-parallax]').length) $('body').append((ruleOff('parallaxOwnBox') ? '<script>window.__pvPxBox0=1</script>' : '') + PARALLAX_SCRIPT);
      // Image blocks set to open in a lightbox: marked with our own name (the site's own names don't survive the clean-up).
      const lbs = $('[data-sqsp-image-block-lightbox-button]');
      if (lbs.length) { lbs.each((_, el) => $(el).attr('data-pv-lightbox-btn', $(el).attr('data-lightbox-theme') === 'light' ? 'light' : 'dark')); $('body').append(LIGHTBOX_SCRIPT); }
      if ($('img[data-pv-liquid]').length) $('body').append(LIQUID_SCRIPT);
      if ($('img[data-pv-refract]').length) $('body').append(REFRACT_SCRIPT);
      if ($('[data-pv-dismiss]').length && $('[data-pv-dismissed]').length) $('body').append(DISMISS_SCRIPT);
      if ($('[data-pv-more-btn]').length && $('[data-pv-more]').length) $('body').append(MORE_SCRIPT);
      if ($('[data-pv-bgvideo]').length) $('body').append(BGVIDEO_SCRIPT);
      $('.sqs-video-wrapper[data-html], .ps-video-wrapper[data-html]').each((_, el) => {
        const v = embedVideoId($(el).attr('data-html'));
        const t = (/\stitle=["']([^"']*)/i.exec($(el).attr('data-html')) || [])[1];
        if (v) $(el).attr('data-pv-embed', JSON.stringify({ ...v, ...(t ? { t: t.slice(0, 120) } : {}) }));
        else otherPlayer($, el);
      });
      if ($('[data-pv-embed-none]').length) $('body').append(NO_PLAYER_SCRIPT);
      if (!ruleOff('openedFilms')) openedFilms($);
      if (!ruleOff('embedFilms')) embedFilms($, { settings: (u) => wistiaSettings(siteDir, u) });
      wistiaFilms($);
      embedCovers($);
      if (filmToggles($)) $('body').append(FTOG_SCRIPT);
      if ($('[data-pv-embed]').length) $('body').append(EMBED_SCRIPT);
      if ($('[data-pv-appear]').length) $('body').append(APPEAR_SCRIPT);
      if ($('[data-pv-reveal]').length) $('body').append(revealScript());
      if ($('[data-pv-tick]').length) $('body').append(TICKER_SCRIPT);
      if ($('[data-preserve-sfilm], [data-pv-sfilm]').length) $('body').append(SFILM_SCRIPT);
      if (!ruleOff('drawnAnimations') && $('[data-pv-lottie]').length) $('body').append(LOTTIE_SCRIPT);
      if ($('[data-pv-cycle]').length) $('body').append(CYCLE_SCRIPT);
      if ($('[data-pv-tcyc]').length) $('body').append(TCYC_SCRIPT);
      if ($('html[data-pv-tparts]').length && settleTimedParts($)) $('body').append((ruleOff('tpartsPress') ? '<script>window.__pvNoTpPress=1</script>' : '') + TPARTS_SCRIPT);
      if ($('#preserve-scenes-data').length) $('body').append(SCENE_SCRIPT);
      if (adaptiveBg) { $('.page-section .section-border[data-pv-scrollshow]').removeAttr('data-pv-scrollshow'); $('body').append(ADAPTIVE_BG_SCRIPT(/^\d+$/.test(adaptiveBg) ? +adaptiveBg : 200)); }
      quietStateLocks($);
      if ($('#preserve-acts-data').length) {
        dropCarouselArrowActs($);
        if (otherPlatform() && !ruleOff('actsWindowTall') && outName !== 'index.html') actsWindowTall($, PROFILES[outName === 'mobile.html' ? 'mobile' : 'desktop'].context.viewport.height);
        fixSharedAdds($);
        $('body').append((ruleOff('hoverTheirs') ? '<script>window.__pvNoHovTheirs=1</script>' : '') + ACT_SCRIPT);
        if (otherPlatform() && !ruleOff('faintTapPass')) $('body').append(FAINT_TAP_SCRIPT);
        if ($('[data-pv-slide]').length && !ruleOff('tabSlides')) $('body').append(TAB_SLIDE_SCRIPT);
      }
      if ($('canvas[data-preserve-fx="film-grain"], img[data-pv-fx="film-grain"]').length) $('body').append(GRAIN_SCRIPT);
      if ($('.portfolio-hover .portfolio-hover-item').length) $('body').append(HOVER_SCRIPT);
      if ($('[data-pv-fittext]').length) $('body').append(FITTEXT_SCRIPT);
      if ($('[data-pv-shadow]').length) $('body').append(SHADOW_SCRIPT);
      if ($('[data-pv-mvars],[data-pv-mh]').length) $('body').append(MEASURED_VARS_SCRIPT);
      if (outName !== 'index.html' && $('[class*="rte-scaled-text"]').length) $('body').append(fitScript(PROFILES[outName === 'mobile.html' ? 'mobile' : 'desktop'].context.viewport.width));
      // Text set back to how it was sent for the site's kept code to split again (splitText) goes back only now, once
      // every player of ours has been chosen by the marks on the page: its split form, carried along and put back by
      // the stylesheet step where nothing splits it, holds marks of its own (the scroll-linked fade of each letter of
      // Tarakshlaw's headline, Webflow), and with the text set back first no player for them was added, so the letters
      // came back marked and stood still. PRESERVE_OFF=splitAfterPlayers
      if (splitLate) splitText($);
    }
    $('body').append(REPLICA_SCRIPT);
    if (outName !== 'index.html') $('body').append(widthScript(outName.replace('.html', '')));
    html = rewriteUrls($.html(), name, hosts, siteHost);
    fs.writeFileSync(path.join(outDir, outName), html);
  }
  fs.writeFileSync(path.join(outDir, 'index.html'), LOADER_HTML);
  fs.writeFileSync(path.join(outDir, 'build-report.json'), JSON.stringify(report, null, 1));
  return report;
}
