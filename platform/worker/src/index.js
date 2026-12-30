// Serves every copy from R2. One Worker for all studios; nothing here knows about accounts or billing beyond a
// small lookup record per copy and per friendly name, which the app writes to KV whenever something changes.
//
//   /c/<copyId>/                 the copy, phone or desktop layout picked from the request (shared links)
//   /c/<copyId>/desktop|mobile   one layout (embed snippets point here; the page switches if its width disagrees)
//   /c/<copyId>/a/<file>         the copy's files (content-hashed names, cached for a year)
//   /c/<copyId>/<path>/...       another page of the copy, same rules (copies in the page layout only)
//   /<studio>/<name>/...         the same, by friendly name; an old name redirects to the current one
//
// Lookup records (written by the copy runner, see platform/README.md):
//   copy:<copyId>           {"v": 3, "status": "live" | "review" | "paused" | "deleted", "studio": "acme", "name": "minaab",
//                            "fmt": 2, "pages": {"": "<pageId>", "about": "<pageId>"}}   (fmt and pages: page layout only)
//   name:<studio>/<name>    {"id": "k7f2qx9m", "current": "minaab"}   (current != name means a renamed copy)
// R2 layouts:
//   original (no fmt):   copies/<copyId>/v<version>/{desktop.html, mobile.html, a/<file>}
//   page layout (fmt 2): copies/<copyId>/a/<file>, shared by every page and version,
//                        copies/<copyId>/v<version>/p/<pageId>/{desktop,mobile}.html
//   In the page layout any request ending in /a/<file> is a shared file, whatever page path comes before it, so pages
//   keep their relative a/... references at any depth.
//
// Copies are previews, never stand-ins for the real sites: every response says "don't index".

const ROBOTS = 'noindex, nofollow, noarchive, nosnippet, noimageindex';
const ID = /^[a-z0-9]{8}$/;
const SLUG = /^[a-z0-9](?:-?[a-z0-9])*$/;
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', woff: 'font/woff', txt: 'text/plain; charset=utf-8', ttf: 'font/ttf', otf: 'font/otf' };
const AI_BOTS = ['GPTBot', 'ChatGPT-User', 'CCBot', 'ClaudeBot', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'PerplexityBot', 'Bytespider', 'Amazonbot', 'meta-externalagent', 'cohere-ai', 'Diffbot', 'ia_archiver', 'archive.org_bot'];

// Every Preserve page is served with these rules: no network, and sealed off from other Preserves (custom code stage
// one). Same text as harness/policy.mjs, which the quality check serves copies with (harness/test-policy.mjs checks).
// Every word we lay over an owner's page, in one place. Served when the page is viewed, so a change here reaches every
// Preserve, accepted ones included, on the next viewer deploy. This is the one exception to "accepted Preserves never
// change", and it covers only our own wording (Jeremy, 2026-11-19). The Tour and Talent panel's words are in
// platform/tour/tour.js, which is served the same way.
const WORDING = {
  // One note for every press that goes nowhere (Jeremy, 2026-12-15): with inner pages, some links work and some don't.
  linkNote: 'You’re viewing an interactive replica of a real website: The original website’s look and feel has been preserved, but some links and functionality have been disabled.',
  formNote: 'You’re viewing an interactive replica of a real website: The original website’s look and feel has been preserved, but some links and functionality have been disabled.',
  removed: ['Preserve removed', 'This Preserve has been removed.'],
  paused: ['Preserve paused', 'This Preserve is paused for now.'],
  notFound: ['Not found', 'There’s no Preserve at this address.'],
  reviewExpired: ['Review link expired', 'This review link has expired. Go back to your dashboard and choose Manage on this Preserve to review it.'],
};
// Our type (Plum style, 2026-11-20): our own copies of Inter and Newsreader, under names no site uses, served from
// /_p/fonts/ on the Preserve's own address (the page's rules allow fonts only from there). Browsers fetch a font only
// when text on screen uses it.
const UI_FONTS = '@font-face{font-family:"Preserve Inter";src:url(/_p/fonts/inter.woff2) format("woff2");font-weight:100 900;font-display:swap}@font-face{font-family:"Preserve Newsreader";src:url(/_p/fonts/newsreader.woff2) format("woff2");font-weight:500;font-display:swap}';
const UI_SANS = '"Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif';
// A string as a JavaScript literal that is safe inside an inline script.
const js = (s) => JSON.stringify(s).replace(/[\u0080-\uffff<>]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
// The "this is a snapshot" note for clicks on links, forms and checkout. Every Preserve page carries the copy of this
// script from when it was made (harness/build.mjs REPLICA_SCRIPT), with that day's wording. The viewer swaps it for
// this one, so all Preserves show today's wording. Keep the behaviour in step with build.mjs: everything from the
// click listener on is the same text there and here, and harness/test-replica-in-step.mjs fails when it is not. Copies name Squarespace's
// classes ps- where the live page says sqs- (the copy's own stylesheet), and that rename reaches the copy's own script
// but not this one, so both names are listed: with only .sqs-add-to-cart-button, Add to cart did nothing in every
// Preserve (BLS Child Development Center, Jeremy's spot check 2026-12-11; gap row 174), while the check, which served
// the copy's own script, saw the note.
const REPLICA_SCRIPT = `<script id="preserve-replica">(function(){
var SELF='[data-pv-gal],[data-pv-swiper],[data-pv-scr],[data-pv-tick],[data-pv-reveal],.slick-slider,.swiper,.flickity-enabled,.splide,.glide,.keen-slider';var t,LINK=${js(WORDING.linkNote)},FORM=${js(WORDING.formNote)};function toast(msg){if(!t){var f=document.createElement('style');f.textContent=${js(UI_FONTS)};document.head.appendChild(f);t=document.createElement('div');t.setAttribute('role','status');t.className='preserve-note';t.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);opacity:0;transition:all .25s;z-index:2147483647;background:#1d1a24;color:#fff;font:500 14px/1.4 ${UI_SANS.replace(/"/g, '\\"')};padding:12px 18px;border-radius:14px;box-shadow:0 6px 24px rgba(29,26,36,.25);pointer-events:none;max-width:90vw;text-align:center';document.body.appendChild(t)}t.textContent=msg||FORM;try{if(t.showPopover&&document.querySelector('dialog:modal')){t.setAttribute('popover','manual');t.style.inset='auto auto 24px 50%';t.style.margin='0';t.style.border='0';if(t.matches(':popover-open'))t.hidePopover();t.showPopover()}}catch(x){}var bg=document.elementFromPoint(innerWidth/2,innerHeight-40),c='';for(;bg&&bg.nodeType===1;bg=bg.parentElement){c=getComputedStyle(bg).backgroundColor;if(c&&!/rgba\\(.*,\\s*0\\)|transparent/.test(c))break;c=''}var m=(c||'rgb(255,255,255)').match(/\\d+/g)||[255,255,255],dark=(+m[0]*299+ +m[1]*587+ +m[2]*114)/1000<128;t.style.background=dark?'#fff':'#1d1a24';t.style.color=dark?'#1d1a24':'#fff';var v=window.visualViewport,wide=v&&v.scale<1.02&&innerWidth>v.width+20;t.style.left=wide?v.offsetLeft+v.width/2+'px':'50%';t.style.bottom=wide?innerHeight-v.offsetTop-v.height+24+'px':'24px';t.style.maxWidth=wide?v.width*.9+'px':'90vw';requestAnimationFrame(function(){t.style.opacity=1;t.style.transform='translateX(-50%)'});clearTimeout(t._h);t._h=setTimeout(function(){t.style.opacity=0;t.style.transform='translateX(-50%) translateY(20px)'},2600)}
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
export const currentReplica = (html) => html.replace(/<script id="preserve-replica">[\s\S]*?<\/script>/, () => REPLICA_SCRIPT);

// The studio's brand (lookup brand:<studio>, schema-brand.sql), when it has turned it on: colors and button shape for
// what we lay over the page (the Tour button, panel, cards and stop markers, and the "snapshot" note). One record per
// studio, read on every visit, so a change shows on all its Preserves, accepted ones included. Added after the Tour's
// own styles, so these win; the note's colors are set inline, so they carry !important. The page itself is untouched.
// Values are checked here too, since they go into a stylesheet.
const HEX = /^#[0-9a-f]{6}$/i;
const RADIUS = { square: ['0', '0'], rounded: ['8px', '12px'], pill: ['999px', '12px'] };  // [buttons, panel and cards]
export function brandCss(b) {
  if (!b || ![b.panel, b.ink, b.accent, b.onAccent].every((c) => HEX.test(c || '')) || !RADIUS[b.shape]) return '';
  const { panel: P, ink: T, accent: A, onAccent: O } = b, [btn, box] = RADIUS[b.shape];
  const muted = `color-mix(in srgb,${T} 62%,${P})`, line = `color-mix(in srgb,${T} 14%,${P})`, hover = `color-mix(in srgb,${T} 7%,${P})`;
  return `<style id="preserve-brand">${[
    `.pt-card,.pt-panel,.pt-panel.pt-sheet{background:${P};color:${T};border-radius:${box}}`,
    `.pt-stops button,.pt-credits a,.pt-group,.pt-tab[aria-selected=true]{color:${T}}`,
    `.pt-tab[aria-selected=true]{border-bottom-color:${T}}`,
    `.pt-step,.pt-page,.pt-tab,.pt-credits dt,.pt-x,.pt-lead{color:${muted}}`,
    `.pt-tabs,.pt-intro,.pt-credits div{border-color:${line}}`,
    `.pt-stops button:hover,.pt-x:hover{background:${hover};color:${T}}`,
    `.pt-btn{background:${P};color:${T};border-color:${line};border-radius:${btn}}`,
    `.pt-btn.pt-primary,.pt-cta{background:${A};border-color:${A};color:${O};border-radius:${btn}}`,
    `.pt-pill{background:${A};color:${O};border-radius:${btn}}`,
    `.pt-pill i{background:${O};box-shadow:0 0 0 3px color-mix(in srgb,${O} 30%,transparent)}`,
    `.pt-num,.pt-dot,.pt-dot.pt-light.pt-on{background:${A};color:${O}}`,
    `.pt-dot::after{border-color:${A}}`,
    `.pt-dot.pt-on,.pt-dot.pt-light{background:${O};color:${A};border-color:${A}}`,
    `.preserve-note{background:${A}!important;color:${O}!important;border-radius:${btn === '999px' ? '14px' : btn}!important}`,
    brandIconCss(b.icon, O),
    brandFontCss(b.fonts),
  ].join('')}</style>`;
}

// The studio's icon in place of the pill's dot (schema-brand-icon.sql), on a small round plate so a dark or light icon
// reads on any brand color (the favicon contact sheet, 2026-12-15).
const BI_FILE = /^[0-9a-f]{12}\.(png|jpg|gif|webp|ico|svg)$/;
const BI_TYPE = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', svg: 'image/svg+xml' };
export const brandIconCss = (icon, plate) => (BI_FILE.test(icon || '') ? `.pt-pill i{width:22px;height:22px;background:#fff url(/_p/bi/${icon}) center/16px 16px no-repeat;box-shadow:0 0 0 2px color-mix(in srgb,${plate} 30%,transparent)}.pt-pill-big i{width:24px;height:24px;background-size:18px 18px}` : '');

// Brand fonts (Jeremy 2026-12-15): a heading font for the Tour's titles and the Team names, a body font for the rest
// and the snapshot note. Each is a file we serve from /_p/bf/ (a free font, or one the studio vouched for), or an Adobe
// font from the studio's own kit (brandKit). Ours stay behind them, so the Tour reads well while a font loads.
const BF_FILE = /^[0-9a-f]{12}\.(woff2|woff|ttf|otf)$/, BF_FAMILY = /^[\w .-]{1,80}$/, BF_FMT = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' };
const BF_ROLES = { heading: ['.pt-title,.pt-credits dd', '"Preserve Newsreader",Georgia,serif'], body: ['.pt-layer,.pt-dot,.pt-btn,.pt-cta,.pt-pill,.pt-tab,.pt-num,.preserve-note', '"Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif'] };
export function brandFontCss(fonts) {
  if (!fonts || typeof fonts !== 'object') return '';
  let out = '';
  for (const [role, [sel, after]] of Object.entries(BF_ROLES)) {
    const f = fonts[role];
    if (!f || !BF_FAMILY.test(f.family || '')) continue;
    for (const x of (Array.isArray(f.faces) ? f.faces : []).slice(0, 12)) {
      if (!BF_FILE.test(x.file || '') || !/^(\d{3}( \d{3})?|normal|bold)$/.test(x.weight || '') || !/^(normal|italic|oblique)$/.test(x.style || '')) continue;
      out += `@font-face{font-family:"${f.family}";src:url(/_p/bf/${x.file}) format("${BF_FMT[x.file.split('.').pop()]}");font-weight:${x.weight};font-style:${x.style};font-display:swap}`;
    }
    out += `${sel}{font-family:"${f.family}",${after}!important}`;
  }
  return out;
}
// The studio's Adobe kit, when a brand font comes from it.
export const brandKit = (b) => (b?.fonts && typeof b.fonts.kit === 'string' && /^[a-z0-9]{4,20}$/.test(b.fonts.kit) ? b.fonts.kit : null);

const PRESERVE_CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; frame-src 'self' https://player.vimeo.com https://www.youtube-nocookie.com https://fast.wistia.net https://iframe.mediadelivery.net; connect-src 'none'; worker-src 'none'; object-src 'none'; manifest-src 'none'; form-action 'none'; base-uri 'none'; sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation";

// Pages with an Adobe Fonts kit may load its stylesheet and fonts from Adobe (and Adobe's page-view counter).
const withAdobe = (csp) => csp.replace("style-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://use.typekit.net https://p.typekit.net")
  .replace("font-src 'self' data:", "font-src 'self' data: https://use.typekit.net");

const url = (req) => new URL(req.url);

// Small lookup records (copy:<id>, name:<studio>/<name>, tour:<id>) live in R2 at lookup/<kind>/<key>.json.
// They moved out of KV on 2026-10-16: KV's free tier allows only 1,000 writes a day, which normal use can exceed.
async function lookup(env, key) {
  const obj = await env.COPIES.get(`lookup/${key.replace(':', '/')}.json`);
  return obj ? obj.json() : null;
}

// Talks to the app that frames the copy (review, Tour and Talent editing, problem reports). In pin mode a clear layer
// covers the page, so a tap never presses a button or follows a link; it reports the Squarespace block under it and
// where inside the block (0-1), which is the same in the phone and desktop layouts. The block under the pointer is
// outlined while choosing. Pins sent by the app are drawn inside their blocks, so they scroll with the page.
// An id Squarespace makes up as the page loads (yui_<time>_<n>, without block- in front) differs between the phone and
// desktop copies, so a pin is anchored by the block or section id instead (Coulson PC Tour stop 2, 2026-11-30).
// Selecting what a Tour stop is about (Jeremy, 2026-12-15/18), in the app's review frame. The app turns it on with
// {type:'preserve-area-mode', on, sels}; while on, the page's parts light up under the pointer. A click picks one part,
// shift-click (or Cmd/Ctrl) adds or takes one away, and dragging a box picks every part mostly inside it (shift-drag
// adds). Each change is sent back as {type:'preserve-area', sels, blockId, x, y, layout, label}: selectors the
// visitors' tour script looks up (tour.js areaOf), plus the block and point of the first part, as a stop's pin has
// always been stored, so older readers still find it.
// Written as a plain function and sent as its own source, so nothing in it is escaped by hand.
function areaBridge() {
  var P = window.parent, on = false, layer = null, hover = null, band = null, marks = [], picked = [], drag = null;
  var PARTS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,a,button,img,video,iframe,picture,figure,svg,canvas,form,input,textarea,select';
  function layout() { return innerWidth < 768 ? 'mobile' : 'desktop'; }
  function seen(e) { if (!e || e === document.body) return false; var r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width >= 8 && r.height >= 8 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity !== 0; }
  // Anything covering most of the window (the page's main wrapper, a whole section) is never picked by a click or a
  // drag: picking it selected the whole page (Jeremy, 2026-12-18). Pictures are the exception.
  function area(e) { var r = e.getBoundingClientRect(); return r.width * r.height; }
  function big(e) { return !/^(IMG|VIDEO|PICTURE|CANVAS|svg)$/i.test(e.tagName) && area(e) > 0.6 * innerWidth * innerHeight; }
  // Text the element holds itself (not only inside its children): a number in a stats row, a label in a div.
  function ownText(e) { for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) return true; return false; }
  function isPart(e) { return e.matches(PARTS) || ownText(e); }
  // The part under a point: the outermost of the page's own pieces (a heading, a paragraph, a picture, a button, any
  // text) that holds it; else the small box it sits in. Empty background picks nothing.
  function partAt(x, y) {
    layer.style.pointerEvents = 'none';
    var e = document.elementFromPoint(x, y);
    layer.style.pointerEvents = 'auto';
    if (!e || e === document.documentElement || e === document.body) return null;
    var best = null;
    for (var a = e; a && a !== document.body; a = a.parentElement) if (isPart(a) && seen(a) && !big(a)) best = a;
    if (best) return frameOf(best) || best;
    var pic = pictureAt(x, y); if (pic) return frameOf(pic) || pic;
    if (big(e) || !seen(e)) return null;
    for (var c = e; c.parentElement && c.parentElement !== document.body && seen(c.parentElement) && !big(c.parentElement) && area(c.parentElement) <= 2.2 * area(c); c = c.parentElement) {}
    return frameOf(c) || c;
  }
  // The picture under a point when what the pointer hits is a see-through layer laid over it (an image block's link
  // overlay, a hero's text layer, a picture the site set to ignore the pointer): the smallest picture that holds the
  // point. Pictures couldn't be clicked on such sites (Jeremy, 2026-12-23: a hero and large images; a footer's badges).
  function pictureAt(x, y) {
    var best = null, ba = Infinity;
    document.querySelectorAll('img,picture,video,canvas,svg').forEach(function (m) {
      if (layer.contains(m) || m.ownerSVGElement) return;
      var r = m.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || !seen(m) || r.width * r.height >= ba) return;
      best = m; ba = r.width * r.height;
    });
    return best;
  }
  // A part inside a sliding strip (a carousel's track behind its window) is replaced by that window, which stays
  // put while the cards slide (Jeremy, 2026-12-18). The window is the nearest box that clips its contents and holds
  // much more than it shows.
  function frameOf(e) {
    for (var a = e.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      var s = getComputedStyle(a);
      if (/hidden|clip|auto|scroll/.test(s.overflowX) && a.scrollWidth > a.clientWidth * 1.3 + 40 && seen(a) && !big(a)) return a;
      if (/hidden|clip|auto|scroll/.test(s.overflowY) && a.scrollHeight > a.clientHeight * 1.3 + 40 && a.clientHeight > 40 && seen(a) && !big(a)) return a;
    }
    return null;
  }
  function framed(list) {
    var out = [];
    list.forEach(function (e) { var f = frameOf(e) || e; if (out.indexOf(f) < 0) out.push(f); });
    return out.filter(function (e) { return !out.some(function (o) { return o !== e && o.contains(e); }); });
  }
  function stableId(e) { return e.id && !/^yui_/.test(e.id) ? e.id : ''; }
  // A selector that finds the part again in the served page: from the nearest block, section or element with an id
  // of its own, then child by child.
  function selOf(e) {
    var steps = [];
    for (var a = e; a && a !== document.documentElement; a = a.parentElement) {
      if (a === document.body) { steps.unshift('body'); break; }
      var id = stableId(a);
      if (id) { steps.unshift('[id="' + id.replace(/"/g, '\\"') + '"]'); break; }
      var bid = a.getAttribute('data-block-id'); if (bid) { steps.unshift('[data-block-id="' + bid.replace(/"/g, '\\"') + '"]'); break; }
      var sid = a.getAttribute('data-section-id'); if (sid) { steps.unshift('section[data-section-id="' + sid.replace(/"/g, '\\"') + '"]'); break; }
      var i = 1, s = a; while ((s = s.previousElementSibling)) if (s.tagName === a.tagName) i++;
      steps.unshift(a.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
    }
    return steps.join(' > ');
  }
  function blockOf(e) {
    var b = e.closest('[id^="block-"],.sqs-block,[data-block-id],section[data-section-id]') || e.closest('header,footer') || document.body;
    if (b === document.body) return { b: b, id: 'el:body' };
    if (/^(HEADER|FOOTER)$/.test(b.tagName) && !b.id) return { b: b, id: 'el:' + b.tagName.toLowerCase() };
    return { b: b, id: stableId(b) || b.getAttribute('data-block-id') || (b.getAttribute('data-section-id') ? 'section:' + b.getAttribute('data-section-id') : b.id) };
  }
  function box(cls) { var d = document.createElement('div'); d.className = cls; layer.appendChild(d); return d; }
  function put(d, r) { d.style.left = r.left + 'px'; d.style.top = r.top + 'px'; d.style.width = r.width + 'px'; d.style.height = r.height + 'px'; d.style.display = 'block'; }
  function draw() {
    marks.forEach(function (m) { m.remove(); }); marks = [];
    picked.forEach(function (e) { var m = box('pa-pick'); pick(m, e.getBoundingClientRect()); marks.push(m); });
  }
  // A picked part's frame sits just outside it, so a part that fills the window (a full-bleed hero) had its frame off
  // screen, and only a faint tint showed it was picked (Jeremy, 2026-12-29). A part that reaches the window's edge is
  // framed just inside that edge instead; a side that runs on past the window (the hero's bottom, below the fold) gets
  // no line, so the frame never shows an edge the part doesn't have there.
  function pick(d, r) {
    var W = document.documentElement.clientWidth, H = innerHeight, g = 4;
    if (r.left >= g && r.top >= g && r.right <= W - g && r.bottom <= H - g) { d.className = 'pa-pick'; return put(d, r); }
    var l = Math.max(r.left, 0), t = Math.max(r.top, 0), rr = Math.min(r.right, W), b = Math.min(r.bottom, H);
    if (rr <= l || b <= t) { d.style.display = 'none'; return; }
    d.className = 'pa-pick pa-edge';
    // A side within a few px of the window's edge is the part's real edge; one further out runs on past the window.
    d.style.borderLeftWidth = r.left >= -2 ? '3px' : '0'; d.style.borderTopWidth = r.top >= -2 ? '3px' : '0';
    d.style.borderRightWidth = r.right <= W + 2 ? '3px' : '0'; d.style.borderBottomWidth = r.bottom <= H + 2 ? '3px' : '0';
    put(d, { left: l, top: t, width: rr - l, height: b - t });
  }
  // done: the owner let go without Shift, so the app goes straight on to the note (Jeremy, 2026-12-18: no Done step).
  function send(done) {
    draw();
    var first = picked[0], msg = { type: 'preserve-area', sels: picked.map(selOf), layout: layout(), page: location.pathname, done: !!done };
    if (first) {
      var k = blockOf(first), br = k.b.getBoundingClientRect(), r = first.getBoundingClientRect();
      if (k.id === 'el:body' || r.top < br.top - 1 || r.bottom > br.bottom + 1) {
        msg.blockId = 'el:' + selOf(first); msg.x = 0; msg.y = 0;
      } else {
        msg.blockId = k.id;
        msg.x = +Math.min(1, Math.max(0, (r.left - br.left) / (br.width || 1))).toFixed(3);
        msg.y = +Math.min(1, Math.max(0, (r.top - br.top) / (br.height || 1))).toFixed(3);
      }
      msg.label = (first.innerText || first.getAttribute('alt') || first.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    }
    P.postMessage(msg, '*');
  }
  // Parts a dragged box takes in: their middle is inside the box and so is at least half of them. The outermost ones
  // only, so a heading is picked rather than each of its words.
  function within(r) {
    var out = [];
    document.querySelectorAll('body *').forEach(function (e) {
      if (layer.contains(e) || !isPart(e) || !seen(e) || big(e)) return;
      var q = e.getBoundingClientRect(), cx = (q.left + q.right) / 2, cy = (q.top + q.bottom) / 2;
      if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return;
      var ix = Math.min(q.right, r.right) - Math.max(q.left, r.left), iy = Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top);
      if (ix > 0 && iy > 0 && ix * iy >= 0.5 * q.width * q.height) out.push(e);
    });
    return framed(out.filter(function (e) { return !out.some(function (o) { return o !== e && o.contains(e); }); }));
  }
  function setup() {
    layer = document.createElement('div'); layer.id = 'preserve-area-layer';
    layer.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:crosshair;touch-action:pan-y;user-select:none';
    var st = document.createElement('style');
    st.textContent = '#preserve-area-layer div{position:fixed;pointer-events:none;box-sizing:border-box;display:none}' +
      '#preserve-area-layer .pa-hover{outline:2px dashed #2f6fed;outline-offset:2px;background:rgba(47,111,237,.07)}' +
      '#preserve-area-layer .pa-pick{outline:2px solid #2f6fed;outline-offset:2px;box-shadow:0 0 0 5px rgba(255,255,255,.75);background:rgba(47,111,237,.1)}' +
      '#preserve-area-layer .pa-edge{outline:0;box-shadow:none;border:0 solid #2f6fed;background:rgba(47,111,237,.1)}' +
      '#preserve-area-layer .pa-band{border:1.5px dashed #2f6fed;background:rgba(47,111,237,.06)}';
    layer.appendChild(st);
    hover = box('pa-hover'); band = box('pa-band');
    layer.addEventListener('mousedown', function (e) { if (e.button) return; e.preventDefault(); drag = { x: e.clientX, y: e.clientY, add: e.shiftKey || e.metaKey || e.ctrlKey, moved: false }; });
    layer.addEventListener('mousemove', function (e) {
      if (drag) {
        if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
        drag.moved = true; hover.style.display = 'none';
        var r = { left: Math.min(e.clientX, drag.x), top: Math.min(e.clientY, drag.y), right: Math.max(e.clientX, drag.x), bottom: Math.max(e.clientY, drag.y) };
        r.width = r.right - r.left; r.height = r.bottom - r.top; put(band, r); drag.r = r;
        if (e.clientY > innerHeight - 24) scrollBy(0, 12); else if (e.clientY < 24) scrollBy(0, -12);
        return;
      }
      var p = partAt(e.clientX, e.clientY); if (p) put(hover, p.getBoundingClientRect()); else hover.style.display = 'none';
    });
    layer.addEventListener('mouseleave', function () { hover.style.display = 'none'; });
    addEventListener('mouseup', function (e) {
      if (!drag || !on) return; var d = drag; drag = null; band.style.display = 'none';
      if (d.moved && d.r) {
        var got = within(d.r);
        picked = d.add ? picked.concat(got.filter(function (g) { return picked.indexOf(g) < 0; })) : got;
      } else {
        var p = partAt(e.clientX, e.clientY); if (!p) return;
        var at = picked.indexOf(p);
        if (d.add) { if (at >= 0) picked.splice(at, 1); else picked.push(p); }
        else picked = picked.length === 1 && at === 0 ? [] : [p];
      }
      send(!d.add && picked.length > 0);
    });
    addEventListener('scroll', function () { if (on) { draw(); hover.style.display = 'none'; } }, { passive: true });
    addEventListener('resize', function () { if (on) draw(); });
    document.body.appendChild(layer);
  }
  addEventListener('message', function (m) {
    var d = m.data || {}; if (m.source !== P || d.type !== 'preserve-area-mode') return;
    on = !!d.on;
    if (on && !layer) setup();
    if (!layer) return;
    layer.style.display = on ? 'block' : 'none';
    if (on) {
      picked = (d.sels || []).map(function (s) { try { return document.querySelector(s); } catch (e) { return null; } }).filter(Boolean);
      if (picked.length) send(); else draw();
      if (picked[0]) picked[0].scrollIntoView({ block: 'center' });
    } else { picked = []; draw(); }
  });
}
const AREA_BRIDGE = `<script id="preserve-area">(function(){var __name=function(f){return f};(${areaBridge.toString()})()})()</script>`;
// Wrangler's bundler adds __name(fn, "name") calls inside functions; the page has no __name, so AREA_BRIDGE gives it one
// (without it the script stopped at its first call in production, 2026-12-18); tests slice the source between 'function areaBridge()' and
// 'const AREA_BRIDGE', so keep comments out of that gap.

// The review panel's Brand step (Jeremy, 2026-12-26): on a review link shown as visitors see it, the app may send the
// brand colors being picked, and they are tried on the Tour here, after the applied brand. Only the parent page may
// send them; they are a style sheet and nothing else. "open" opens the Tour once, so its panel is there to see.
const BRAND_PREVIEW = `<script id="preserve-brand-preview">(function(){if(window.top===window)return;var s=null,tries=0;function open(){var p=document.querySelector('.pt-pill');if(p){if(!document.querySelector('.pt-panel'))p.click()}else if(tries++<20)setTimeout(open,150)}addEventListener('message',function(e){var m=e.data;if(e.source!==parent||!m||m.type!=='preserve-brand-preview')return;if(!s){s=document.createElement('style');s.id='preserve-brand-try'}document.body.appendChild(s);s.textContent=typeof m.css==='string'?m.css.slice(0,20000):'';if(m.open)open()})})()</script>`;
const REVIEW_BRIDGE = `<script id="preserve-review">(function(){var on=false,P=window.parent,layer=null,box=null,COL={issue:'#e5484d',tour:'#111',credit:'#b07d10',finding:'#6e56cf','finding-done':'#8b8d98','tour-draft':'#8b8d98'};function lum(r,g,b){return(r*299+g*587+b*114)/1000}var cv=null;function dark(dot){var r=dot.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,st=document.elementsFromPoint(x,y);for(var i=0;i<st.length;i++){var e=st[i];if(e.className==='preserve-pin'||e===layer||(layer&&layer.contains(e)))continue;if(e.tagName==='IMG'||e.tagName==='VIDEO'){var w=e.naturalWidth||e.videoWidth,h=e.naturalHeight||e.videoHeight;if(w&&h){try{var q=e.getBoundingClientRect();cv=cv||document.createElement('canvas');cv.width=cv.height=1;var cx=cv.getContext('2d');cx.drawImage(e,Math.max(0,Math.min(w-1,(x-q.left)/q.width*w)),Math.max(0,Math.min(h-1,(y-q.top)/q.height*h)),1,1,0,0,1,1);var px=cx.getImageData(0,0,1,1).data;if(px[3]>128)return lum(px[0],px[1],px[2])<110}catch(err){}}}for(var a=e;a&&a!==document.documentElement;a=a.parentElement){var c=getComputedStyle(a).backgroundColor,m=c&&c.match(/[0-9.]+/g);if(m&&(m.length<4||+m[3]>.5))return lum(+m[0],+m[1],+m[2])<110}return false}return false}
function blk(e){return e&&e.closest&&(e.closest('[id^="block-"],.sqs-block,[data-block-id],section[data-section-id]')||e.closest('header,footer')||document.body)}
function idOf(b){if(b===document.body)return 'el:body';if(/^(HEADER|FOOTER)$/.test(b.tagName)&&!b.id)return 'el:'+b.tagName.toLowerCase();var own=/^yui_/.test(b.id||'')?'':b.id;return own||b.getAttribute('data-block-id')||(b.getAttribute('data-section-id')?'section:'+b.getAttribute('data-section-id'):b.id)}
function find(id){if(id.indexOf('el:')===0)return document.querySelector(id.slice(3));if(id.indexOf('section:')===0)return document.querySelector('section[data-section-id="'+id.slice(8)+'"]');return document.getElementById(id)||document.querySelector('[data-block-id="'+id+'"]')}
function under(x,y){layer.style.pointerEvents='none';box.style.display='none';var e=document.elementFromPoint(x,y);layer.style.pointerEvents='auto';return blk(e)}
function mode(v){on=v;if(on&&!layer){layer=document.createElement('div');layer.style.cssText='position:fixed;inset:0;z-index:2147483647;cursor:crosshair;background:transparent;touch-action:pan-y';
box=document.createElement('div');box.style.cssText='position:fixed;z-index:2147483646;pointer-events:none;outline:2px dashed #e5484d;outline-offset:2px;background:rgba(229,72,77,.06);display:none;border-radius:4px';
layer.addEventListener('mousemove',function(e){var b=under(e.clientX,e.clientY);if(!b)return;var r=b.getBoundingClientRect();box.style.cssText+=';display:block;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px'});
layer.addEventListener('mouseleave',function(){box.style.display='none'});
layer.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();var b=under(e.clientX,e.clientY);if(!b)return;var r=b.getBoundingClientRect();
P.postMessage({type:'preserve-pin',blockId:idOf(b),x:+Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)).toFixed(3),y:+Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)).toFixed(3),layout:innerWidth<768?'mobile':'desktop',page:location.pathname,label:(b.innerText||b.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,80)},'*')});
document.body.appendChild(box);document.body.appendChild(layer)}
if(layer){layer.style.display=on?'block':'none';if(!on)box.style.display='none'}}
addEventListener('message',function(m){var d=m.data||{};if(d.type==='preserve-pin-mode')mode(!!d.on);
if(d.type==='preserve-pins'){document.querySelectorAll('.preserve-pin').forEach(function(x){x.remove()});var miss=[],at={};(d.pins||[]).forEach(function(p,i){if(p.wide){var c=COL[p.kind]||COL.issue,band=document.createElement('div'),tag=document.createElement('div');band.className='preserve-pin';band.setAttribute('data-n',p.n||i+1);band.title=p.body||'';band.style.cssText='position:absolute;z-index:2147483639;left:0;right:0;top:'+(+p.top||0)+'px;height:'+(+p.top?160:innerHeight)+'px;border:3px solid '+c+';background:'+c+'14;box-sizing:border-box;pointer-events:none';tag.textContent=p.n||i+1;tag.style.cssText='position:absolute;left:12px;top:12px;min-width:26px;height:26px;padding:0 6px;box-sizing:border-box;border-radius:13px;background:'+c+';color:#fff;font:600 13px/26px system-ui,sans-serif;text-align:center;box-shadow:0 0 0 3px rgba(255,255,255,.9),0 2px 8px rgba(0,0,0,.3)';band.appendChild(tag);document.documentElement.appendChild(band);return}var b=p.blockId&&find(p.blockId);if(!b){if(p.blockId)miss.push(p.blockId);return}if(p.id!=null){var br=b.getBoundingClientRect();at[p.id]=[Math.round(br.top+scrollY+p.y*br.height),Math.round(br.left+scrollX+p.x*br.width)]}if(getComputedStyle(b).position==='static')b.style.position='relative';var dot=document.createElement('div');dot.className='preserve-pin';dot.setAttribute('data-n',p.n||i+1);dot.textContent=p.n||i+1;dot.title=p.body||'';dot.style.cssText='position:absolute;z-index:2147483640;left:'+(p.x*100)+'%;top:'+(p.y*100)+'%;transform:translate(-50%,-50%);width:26px;height:26px;border-radius:50%;background:'+(COL[p.kind]||COL.issue)+';color:#fff;font:600 13px/26px system-ui,sans-serif;text-align:center;box-shadow:0 0 0 3px rgba(255,255,255,.9),0 2px 8px rgba(0,0,0,.3);pointer-events:none';b.appendChild(dot);if(p.kind==='tour'&&dark(dot)){dot.style.background='#fff';dot.style.color='#111';dot.style.boxShadow='0 0 0 3px rgba(17,17,17,.9),0 2px 8px rgba(0,0,0,.3)'}});var ds=[].slice.call(document.querySelectorAll('.preserve-pin')).filter(function(d){return d.offsetWidth<60}).map(function(d,i){var r=d.getBoundingClientRect(),cx=r.left+r.width/2,dx=Math.max(0,18-cx)-Math.max(0,cx-(document.documentElement.clientWidth-18));return{d:d,i:i,x:cx+dx,y:r.top+scrollY+r.height/2,o:0,dx:dx}});ds.forEach(function(m,i){for(var k=0;k<40;k++){var hit=false;for(var j=0;j<i;j++){var q=ds[j];if(Math.abs(q.x-m.x)<30&&Math.abs(q.y+q.o-(m.y+m.o))<30){hit=true;break}}if(!hit)break;m.o+=30}if(m.o||m.dx)m.d.style.transform='translate(calc(-50% + '+m.dx+'px),calc(-50% + '+m.o+'px))'});P.postMessage({type:'preserve-missing',blockIds:miss,places:at,layout:innerWidth<768?'mobile':'desktop'},'*')}
if(d.type==='preserve-fonts'){var fs=document.getElementById('preserve-fonts');if(!fs){fs=document.createElement('style');fs.id='preserve-fonts';document.body.appendChild(fs)}fs.textContent=d.css||'';var al=document.getElementById('preserve-adobe-live');if(al)al.media=d.adobeLive===false?'not all':'all'}
if(d.type==='preserve-scroll-to'){var mk=d.n&&[].filter.call(document.querySelectorAll('.preserve-pin'),function(x){return x.getAttribute('data-n')===String(d.n)})[0],b=mk||find(d.blockId);if(b)b.scrollIntoView({behavior:'smooth',block:'center'})}
if(d.type==='preserve-show-font'){var q=function(x){return String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'')},want=q(d.name).slice(0,6),hit=[];document.querySelectorAll('.preserve-font-hit').forEach(function(x){x.classList.remove('preserve-font-hit')});if(want){document.querySelectorAll('body *').forEach(function(el){if(!el.childNodes.length||![].some.call(el.childNodes,function(n){return n.nodeType===3&&n.textContent.trim()}))return;if(q(getComputedStyle(el).fontFamily.split(',')[0]).indexOf(want)===0){el.classList.add('preserve-font-hit');hit.push(el)}});if(!document.getElementById('preserve-font-css')){var st=document.createElement('style');st.id='preserve-font-css';st.textContent='.preserve-font-hit{outline:2px solid #e8a33d!important;outline-offset:2px}';document.head.appendChild(st)}if(hit[0])hit[0].scrollIntoView({behavior:'smooth',block:'center'})}}});
P.postMessage({type:'preserve-ready',layout:innerWidth<768?'mobile':'desktop',page:location.pathname},'*')})();</script>`;

// Visitors' Tour and Talent (stored under the older key `credits`): the copy's notes (KV tour:<id>, written by the runner from the app's database) plus the
// small tour script (R2 platform/tour.js). Not added in the app's frame, which draws its own pins.
// Embeds shrink a Preserve to fit (a desktop layout on a phone is about a quarter size). The embed code tells the page
// its scale ({type:'preserve-scale',scale}); this grows our own small UI back to normal size: the "snapshot" toast
// (baked into each page by harness/build.mjs, found by its role and z-index) and the tour's pill, panel and cards
// (tour.js grows its pins back the same way). On a phone layout the panel and cards span the frame, so their width is
// set in the page's own units and they never run past its edges. Uses
// the separate `scale` property so the toast's own transforms still work. Visitor pages only; the captured page is untouched.
// Grown back to at least 80% of their normal size, not all the way: full size covered too much of a small embed, and
// shrunk with the page the text was unreadable (Jeremy, 2026-12-30).
// Links between the pages of one Preserve (harness/link-pages.mjs marks them data-pv-internal, relative to the page).
// A link keeps what the visitor came with: the layout when they are on one (…/mobile goes on to the next page's
// mobile, as in a Phone embed) and the address's ?… part (the owner's review link, a full-size view), which a relative
// link would otherwise drop. Set just before the browser follows it, so the page itself is never changed.
// here: the path of the page being served; paths: the pages this Preserve serves. A link to a page that isn't served
// (left out by the owner before Accept) loses its mark, so the replica note answers it like any other link. The listener
// is on window, so it runs before the replica note's (on document).
const PAGE_LINKS = (here, paths) => `<script id="preserve-page-links">(function(){var here=${JSON.stringify(here).replace(/</g, '\\u003c')},paths=${JSON.stringify(paths).replace(/</g, '\\u003c')};function to(h){var s=here?here.split('/'):[];h.split('#')[0].split('?')[0].split('/').forEach(function(x){if(x==='..')s.pop();else if(x&&x!=='.')s.push(x)});return s.join('/')}addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-pv-internal]');if(!a)return;var h=a.getAttribute('href')||'';if(h&&h[0]!=='#'&&paths.indexOf(to(h))<0){a.removeAttribute('data-pv-internal');return}var u=new URL(h,location.href),m=/\\/(desktop|mobile)$/.exec(location.pathname);if(m&&/\\/$/.test(u.pathname))u.pathname+=m[1];if(location.search&&!u.search)u.search=location.search;if(u.href!==a.href)a.href=u.href},true)})()</script>`;
const FRAME_SCALE = `<style id="preserve-frame-scale-css">.preserve-scaled .preserve-toast{scale:var(--preserve-k);transform-origin:0 100%;box-sizing:border-box;bottom:calc(24px * var(--preserve-k))!important;max-width:calc(90vw / var(--preserve-k))!important}.preserve-scaled .pt-pill{scale:var(--preserve-k);transform-origin:0 100%}.preserve-scaled .pt-panel{scale:var(--preserve-k);transform-origin:0 100%;bottom:calc(12px + 50px * var(--preserve-k));max-height:calc((100vh - 24px) / var(--preserve-k) - 62px)}.preserve-scaled .pt-card{scale:var(--preserve-k);transform-origin:0 0;max-width:calc((100vw - 24px) / var(--preserve-k))}.preserve-scaled .pt-panel.pt-sheet,.preserve-scaled .pt-card.pt-sheet{right:auto;width:calc((100vw - 16px) / var(--preserve-k));max-width:none}.preserve-scaled .pt-panel.pt-sheet{max-height:calc(70vh / var(--preserve-k))}.preserve-scaled .pt-card.pt-sheet{transform-origin:0 100%}</style><script id="preserve-frame-scale">(function(){if(window.top===window)return;var d=document.documentElement;function mark(n){if(n.nodeType===1&&n.getAttribute('role')==='status'&&n.style.zIndex==='2147483647')n.classList.add('preserve-toast')}addEventListener('message',function(e){var m=e.data;if(e.source!==parent||!m||m.type!=='preserve-scale')return;var k=Math.max(1,.8/Math.min(1,Math.max(.1,+m.scale||1)));d.style.setProperty('--preserve-k',k);d.classList.toggle('preserve-scaled',k>1.01)});[].forEach.call(document.body.children,mark);new MutationObserver(function(r){r.forEach(function(x){[].forEach.call(x.addedNodes,mark)})}).observe(document.body,{childList:true})})()</script>`;
// For tests (a Worker's named exports must be functions).
export const frameScale = () => FRAME_SCALE;
const tourTags = (data) => `<script id="preserve-tour-data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script src="/_p/tour.js" defer></script>`;

// Font choices from review (KV fonts:<id>, written by the runner, schema-fonts.sql): the lookalike or the person's
// licensed file in place of a font on the page. Added last, so these @font-face rules win over the page's own of the
// same name; the files sit beside the copy's other files (a/...).
const css = (s) => String(s).replace(/[\\"<>\n]/g, '');
const fontTags = (list) => `<style id="preserve-fonts">${list.map((f) => `@font-face{font-family:"${css(f.family)}";font-weight:${css(f.weight)};font-style:${css(f.style)};font-display:swap;src:url(a/${css(f.src)})}`).join('')}</style>`;

// Before the studio connects Adobe (runner.mjs adobeLive; Jeremy, 2026-12-01): the review frame, and only the review
// frame, shows the page's Adobe fonts from where the live site loads them, over the substitutes the page carries.
// Visitors never get these. The app turns them off at once when the person says they have no Adobe account.
const LIVE_ADOBE = /^https:\/\/use\.typekit\.net\/af\/[\w/]+\/[lda]\?[\w=&.%-]*$/;
const FORMAT = { l: 'woff2', d: 'woff', a: 'opentype' };
export const adobeLiveTags = (list) => {
  const ok = (list || []).filter((f) => LIVE_ADOBE.test(String(f.src || '')));
  return ok.length ? `<style id="preserve-adobe-live">${ok.map((f) => `@font-face{font-family:"${css(f.family)}";font-weight:${css(f.weight)};font-style:${css(f.style)};font-display:swap;src:url(${f.src}) format("${FORMAT[/\/([lda])\?/.exec(f.src)[1]]}")}`).join('')}</style>` : '';
};

// Adobe names fonts in the studio's kit differently from the page (acumin-pro-1 for acumin-pro), so each font-family
// rule on the page that names an Adobe font gets the kit's name put in front: Adobe's font when it loads, the page's
// own (the lookalike underneath) when it doesn't. The saved page itself is never changed; this is done as it's served.
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function adobeNames(html, names) {
  const pairs = Object.entries(names || {}).filter(([n, c]) => /^[\w-]{1,80}$/.test(n) && /^[\w-]{1,80}$/.test(c || ''));
  if (!pairs.length) return html;
  const Q = `(?:"|'|&quot;|&#34;|&#39;)?`;
  return html.replace(/(font-family\s*:\s*)((?:&#?\w+;|[^;}<>])+)/gi, (all, head, value) => {
    let v = value;
    for (const [n, c] of pairs) {
      v = v.replace(new RegExp(`(^|,)(\\s*)(${Q})${reEsc(n)}(${Q})(?=\\s*(?:,|!|$))`, 'gi'), (m, lead, sp, q1, q2) => `${lead}${sp}${q1}${c}${q2},${q1}${n}${q2}`);  // same quoting as the page: safe inside a style attribute too
    }
    return head + v;
  });
}

// Our scripts go just before the page's own closing body tag: the LAST one, since a saved widget frame (srcdoc) can carry
// its own </body> earlier in the file. No closing tag: the page is served as it is.
const beforeBodyEnd = (html, add) => {
  const i = html.toLowerCase().lastIndexOf('</body>');
  return i < 0 ? html : html.slice(0, i) + add + html.slice(i);
};
const page = (status, title, text) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="${ROBOTS}"><title>${title}</title><style>${UI_FONTS}html,body{height:100%;margin:0}body{display:grid;place-items:center;font:16px/1.5 ${UI_SANS};color:#6c6878;background:#f7f7f9;text-align:center;padding:0 24px;-webkit-font-smoothing:antialiased}p{max-width:28em}</style></head><body><p>${text}</p></body></html>`, { status, headers: { 'content-type': TYPES.html, 'cache-control': 'no-store', 'x-robots-tag': ROBOTS } });
const notFound = () => page(404, ...WORDING.notFound);

function isPhone(req) {
  return req.headers.get('sec-ch-ua-mobile') === '?1' || /iPhone|iPod|Android.*Mobile|Mobile.*Firefox|Windows Phone|Mobi/i.test(req.headers.get('user-agent') || '');
}

// Review links. A token is "<expiry in seconds>.<signature>", the signature being HMAC-SHA256 of "<copyId>.<expiry>"
// in hex. The app gets one from the database (review_link, schema-review-links.sql); the runner and the team make
// their own with the same secret (platform/review-token.mjs). A token opens one Preserve until it expires.
export async function reviewTokenOk(secret, id, token, now = Date.now()) {
  const m = /^(\d{9,11})\.([0-9a-f]{64})$/.exec(token || '');
  if (!m || Number(m[1]) * 1000 < now) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(m[2].match(/../g), (b) => parseInt(b, 16)), enc.encode(`${id}.${m[1]}`));
}

async function serveCopy(req, env, ctx, id, rest) {
  const rec = await lookup(env, `copy:${id}`);
  if (!rec || rec.status === 'deleted') return rec ? page(410, ...WORDING.removed) : notFound();
  // A copy waiting for its owner's approval is shown only in the app's review frame (and its files, by hashed name).
  const sharedFile = rec.fmt === 2 ? /(?:^|\/)a\/([\w.-]+)$/.exec(rest) : null;
  const asset = rec.fmt === 2 ? !!sharedFile : rest.startsWith('a/');
  // With REVIEW_SECRET set, the page itself needs a signed, time-limited link (reviewTokenOk below); knowing the
  // address is not enough. Without the secret (before it is switched on) the bare parameter still works.
  const asked = url(req).searchParams.get('review');
  const signed = asked !== null && (!env.REVIEW_SECRET || await reviewTokenOk(env.REVIEW_SECRET, id, asked));
  if (rec.status === 'review' && !asset && asked !== null && !signed) {
    return page(403, ...WORDING.reviewExpired);
  }
  const inReview = rec.status === 'review' && (asset || signed);

  // The desktop still (desktop-still.mjs, made by the runner in review and again when a Preserve goes live): what the
  // Desktop embed shows on phones and tablets, which can't run a live 1440-wide page in a frame, and the app
  // dashboard's thumbnail. Anyone may see a Live one's; otherwise it takes the owner's signed link, as the page does.
  if (rest === 'desktop-still.webp') {
    if (rec.status !== 'live' && !signed) return new Response(null, { status: 404 });
    const sk = rec.fmt === 2 ? `copies/${id}/v${rec.v}/p/${(rec.pages || {})['']}/desktop-still.webp` : `copies/${id}/v${rec.v}/desktop-still.webp`;
    const so = await env.COPIES.get(sk);
    if (!so) return new Response(null, { status: 404 });
    return new Response(so.body, { headers: { 'content-type': 'image/webp', 'cache-control': rec.status === 'live' ? 'public, max-age=3600' : 'private, max-age=3600', 'x-robots-tag': ROBOTS, 'access-control-allow-origin': '*' } });
  }
  // The "Your site" and "Preserve" pictures beside each suspected issue in review (finding-crops.mjs, kept by the
  // runner with the version that found it). Only on the owner's signed link: they show the live site.
  const crop = /^findings\/v(\d+)\/(\d+)-(site|preserve)\.webp$/.exec(rest);
  if (crop) {
    if (!signed || rec.fmt !== 2) return new Response(null, { status: 404 });
    const co = await env.COPIES.get(`copies/${id}/v${crop[1]}/p/${(rec.pages || {})['']}/findings/${crop[2]}-${crop[3]}.webp`);
    if (!co) return new Response(null, { status: 404 });
    return new Response(co.body, { headers: { 'content-type': 'image/webp', 'cache-control': 'private, max-age=86400', 'x-robots-tag': ROBOTS } });
  }
  if (rec.status !== 'live' && !inReview) return asset ? new Response(null, { status: 404 }) : page(200, ...WORDING.paused);
  let key, vary = false, pageId = null, pagePath = '';
  if (rec.fmt === 2) {
    if (sharedFile) key = `copies/${id}/a/${sharedFile[1]}`;
    else {
      // <path>/ is a page (layout picked from the request); <path>/desktop or <path>/mobile is one layout of it.
      const m = /^(?:(.*)\/)?(desktop|mobile)$/.exec(rest);
      pagePath = m ? m[1] || '' : rest.replace(/\/$/, '');
      pageId = Object.hasOwn(rec.pages || {}, pagePath) ? rec.pages[pagePath] : null;
      if (!pageId) return notFound();
      if (!m && rest !== '' && !rest.endsWith('/')) { const u = url(req); u.pathname += '/'; return Response.redirect(u.href, 301); }
      vary = !m;
      key = `copies/${id}/v${rec.v}/p/${pageId}/${m ? m[2] : isPhone(req) ? 'mobile' : 'desktop'}.html`;
    }
  } else {
    let file = rest;
    if (rest === '') { file = isPhone(req) ? 'mobile' : 'desktop'; vary = true; }
    if (file === 'desktop' || file === 'mobile') file += '.html';
    else if (!/^a\/[\w.-]+$/.test(file)) return notFound();
    key = `copies/${id}/v${rec.v}/${file}`;
  }
  const file = key;
  // Assets never change under a given key (content-hashed names inside a numbered version), so the edge cache can
  // keep them; pages are re-read so a new version or a pause shows within a minute.
  const cache = caches.default;
  // v2: files gained a CORS header (2026-10-29); older cached copies lack it.
  const cacheKey = new Request(new URL(`/__r2v2/${key}`, req.url));
  if (asset) { const hit = await cache.match(cacheKey); if (hit) return withRange(req, hit); }
  const obj = await env.COPIES.get(key);
  if (!obj) return notFound();
  const h = new Headers({ 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'x-robots-tag': ROBOTS, 'etag': obj.httpEtag, 'accept-ranges': 'bytes' });
  h.set('cache-control', asset ? 'public, max-age=31536000, immutable' : 'public, max-age=60');
  if (vary) h.set('vary', 'User-Agent, Sec-CH-UA-Mobile');
  // The page's rules (review and visitors alike); a sealed page asks for its own files from no origin, so they allow
  // any (fonts and images marked crossorigin load only that way).
  // Pages made before stage one (no preserve-steady script) point at SVG icon files, which a sealed page can't use:
  // they keep the no-network rules without the seal, so they look exactly as they did when accepted.
  let text = asset ? null : currentReplica(await obj.text());
  // Sealed (sandboxed) when it runs the owner's kept code, except where a background video or a video block plays through
  // Vimeo's or YouTube's player, which can't start in a sealed page (Jeremy 2026-11-17). The rest of the policy still applies.
  if (file.endsWith('.html')) h.set('content-security-policy', text.includes('id="preserve-steady"') && !text.includes('data-pv-bgvideo=') && !text.includes('data-pv-embed=') ? PRESERVE_CSP : PRESERVE_CSP.replace(/; sandbox .*$/, ''));
  else h.set('access-control-allow-origin', '*');
  // Review mode (the app's review and pin editor): add the small bridge that lets the app place pins on blocks.
  const fonts = asset ? null : await lookup(env, `fonts:${id}`);
  // The studio's Adobe Fonts kit (schema-adobe.sql), when its connection is working: loaded last, from Adobe (no
  // self-hosting allowed), over the lookalikes the page already carries. If Adobe stops serving it, the lookalikes show.
  const adobeKv = asset || !file.endsWith('.html') ? null : await lookup(env, `adobe:${id}`);
  const kitId = adobeKv?.kit;
  const kit = typeof kitId === 'string' && /^[a-z0-9]{4,20}$/.test(kitId) ? kitId : null;
  if (kit && text) text = adobeNames(text, adobeKv.names);
  const fontCss = (fonts?.length ? fontTags(fonts) : '') + (kit ? `<link rel="stylesheet" href="https://use.typekit.net/${kit}.css">` : '');
  const brandRec = asset || !file.endsWith('.html') || typeof rec.studio !== 'string' ? null : await lookup(env, `brand:${rec.studio}`);
  const bkit = brandKit(brandRec) && brandKit(brandRec) !== kit ? brandKit(brandRec) : null;
  const brand = brandRec ? brandCss(brandRec) + (bkit ? `<link rel="stylesheet" href="https://use.typekit.net/${bkit}.css">` : '') : '';
  if ((kit || bkit) && h.has('content-security-policy')) h.set('content-security-policy', withAdobe(h.get('content-security-policy')));
  // ?review&visitor is the app's "View full size" in review: the owner's signed link, drawn as visitors will see it once
  // Live (Tour & Talent included, no pin bridge), so the Tour can be checked before Accept (Jeremy, 2026-12-05).
  const reviewLink = !asset && url(req).searchParams.has('review');
  const pageLinks = !asset && file.endsWith('.html') && rec.fmt === 2 && text.includes('data-pv-internal') ? PAGE_LINKS(pagePath, Object.keys(rec.pages || {})) : '';
  const asVisitor = reviewLink && url(req).searchParams.has('visitor');
  let reviewFonts = '';
  if (reviewLink) {
    h.set('cache-control', 'no-store');
    const live = !kit && inReview && file.endsWith('.html') ? adobeLiveTags(adobeKv?.live) : '';
    if (live && h.has('content-security-policy')) h.set('content-security-policy', h.get('content-security-policy').replace("font-src 'self' data:", "font-src 'self' data: https://use.typekit.net"));
    if (!asVisitor) return new Response(beforeBodyEnd(text, live + fontCss + REVIEW_BRIDGE + AREA_BRIDGE + pageLinks), { headers: h });
    reviewFonts = live;
  }
  // ?full=1 on a desktop page (opened from the Desktop embed on a phone): lay it out 1440 wide whatever the screen, so
  // a phone shows the real desktop layout shrunk to fit. Only the viewport tag changes; the page stays as captured.
  let body = text;
  // The tab title's tag, served here so every Preserve follows the current wording: captures end their title with
  // " · Preview copy" (harness/scrub.py); visitors read " · Preserved version" (Jeremy, 2026-12-09).
  if (!asset && file.endsWith('.html')) body = body.replace(/(<title[^>]*>[^<]*?)(\s*·\s*|\s*)Preview copy\s*(<\/title>)/i, (m, a, sep, end) => `${a}${sep.includes('·') ? ' · ' : ''}Preserved version${end}`);
  if (!asset && /\/desktop\.html$/.test(key) && url(req).searchParams.get('full') === '1') {
    const vp = '<meta name="viewport" content="width=1440">';
    body = /<meta[^>]+name=["']?viewport["']?[^>]*>/i.test(body) ? body.replace(/<meta[^>]+name=["']?viewport["']?[^>]*>/i, vp) : body.replace(/<head[^>]*>/i, (m) => m + vp);
  }
  if (!asset) {
    const tour = await lookup(env, `tour:${id}`);
    // Tour stops belong to a page (credits are for the whole copy). With one page, only its stops. With inner pages it
    // is one Tour across them (Jeremy, 2026-12-07): every served page's stops, in the owner's order, and the page this
    // is (here), so tour.js draws this page's dots and leads to the others.
    if (tour && pageId) {
      const served = Object.entries(rec.pages || {});
      if (served.length > 1) {
        const ids = new Set(served.map(([, pid]) => pid));
        tour.spots = (tour.spots || []).filter((p) => !p.page || ids.has(p.page));
        tour.here = pageId; tour.pages = served.map(([pth, pid]) => ({ id: pid, path: pth }));
      } else tour.spots = (tour.spots || []).filter((p) => !p.page || p.page === pageId);
    }
    const hasTour = tour && ((tour.spots || []).length || (tour.credits || []).length);
    if (file.endsWith('.html') || hasTour || fontCss) {
      const html = beforeBodyEnd(body, reviewFonts + fontCss + (hasTour ? tourTags(tour) : '') + brand + (file.endsWith('.html') ? FRAME_SCALE : '') + (reviewLink && file.endsWith('.html') ? BRAND_PREVIEW : '') + pageLinks);
      return new Response(html, { headers: h });
    }
  }
  const res = new Response(asset ? obj.body : body, { headers: h });
  if (asset) { ctx.waitUntil(cache.put(cacheKey, res.clone())); }
  return withRange(req, res);
}

// Safari plays video only from servers that answer byte-range requests.
async function withRange(req, res) {
  const range = req.headers.get('range');
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!m || res.status !== 200) return res;
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start = m[1] === '' ? size - +m[2] : +m[1];
  let end = m[1] !== '' && m[2] !== '' ? Math.min(+m[2], size - 1) : size - 1;
  if (m[1] === '') end = size - 1;
  if (start < 0) start = 0;
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  const h = new Headers(res.headers);
  h.set('content-range', `bytes ${start}-${end}/${size}`);
  h.set('content-length', String(end - start + 1));
  return new Response(buf.slice(start, end + 1), { status: 206, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    const url = new URL(req.url);
    const parts = url.pathname.split('/').slice(1);

    const font = /^\/_p\/fonts\/(inter|newsreader)\.woff2$/.exec(url.pathname);
    if (font) {
      const obj = await env.COPIES.get(`platform/fonts/${font[1]}.woff2`);
      if (!obj) return new Response(null, { status: 404 });
      return new Response(obj.body, { headers: { 'content-type': 'font/woff2', 'cache-control': 'public, max-age=31536000, immutable', 'x-robots-tag': ROBOTS } });
    }
    // Brand font files (runner.mjs brandFonts): named by their content, so they never change.
    const bf = /^\/_p\/bf\/([0-9a-f]{12})\.(woff2|woff|ttf|otf)$/.exec(url.pathname);
    if (bf) {
      const obj = await env.COPIES.get(`platform/bf/${bf[1]}.${bf[2]}`);
      if (!obj) return new Response(null, { status: 404 });
      return new Response(obj.body, { headers: { 'content-type': `font/${bf[2]}`, 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*', 'x-robots-tag': ROBOTS } });
    }
    // The studio's icon for the Tour pill (runner.mjs brandIcons): named by its content. An SVG opened on its own runs
    // nothing: the sandbox and the empty policy keep its scripts from this site.
    const bi = /^\/_p\/bi\/([0-9a-f]{12})\.(png|jpg|gif|webp|ico|svg)$/.exec(url.pathname);
    if (bi) {
      const obj = await env.COPIES.get(`platform/bi/${bi[1]}.${bi[2]}`);
      if (!obj) return new Response(null, { status: 404 });
      return new Response(obj.body, { headers: { 'content-type': BI_TYPE[bi[2]], 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable', 'x-robots-tag': ROBOTS } });
    }
    // Portfolio Audit pictures for the report page (runner.mjs portfolioAudits): the launch view and the live view of
    // each project, under the audit's random id, which only its report page names. Never indexed.
    const ap = /^\/_p\/audit\/([0-9a-f-]{36})\/((?:launch|live)-\d{1,2})\.jpg$/.exec(url.pathname);
    if (ap) {
      const obj = await env.COPIES.get(`audits/${ap[1]}/${ap[2]}.jpg`);
      if (!obj) return new Response(null, { status: 404 });
      return new Response(obj.body, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400', 'x-robots-tag': ROBOTS, 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/_p/tour.js') {
      const obj = await env.COPIES.get('platform/tour.js');
      if (!obj) return new Response(null, { status: 404 });
      return new Response(obj.body, { headers: { 'content-type': TYPES.js, 'cache-control': 'public, max-age=300', 'x-robots-tag': ROBOTS } });
    }
    // The lightbox script designers paste once on their own site (Share tab, help /open-in-a-lightbox/): links to a
    // Preserve then open over their page. One copy for every site, so fixes reach them all; preserve.studio uses it too.
    if (url.pathname === '/_p/lightbox.js') {
      const obj = await env.COPIES.get('platform/lightbox.js');
      if (!obj) return new Response(null, { status: 404 });
      return new Response(obj.body, { headers: { 'content-type': TYPES.js, 'cache-control': 'public, max-age=300', 'x-robots-tag': ROBOTS, 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/robots.txt') {
      // Search engines may crawl (that's how they read "don't index"); AI-training crawlers and archives stay out.
      return new Response(AI_BOTS.map((b) => `User-agent: ${b}\nDisallow: /\n`).join('\n') + '\nUser-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain', 'x-robots-tag': ROBOTS } });
    }

    // Permanent address: /c/<id>/...
    if (parts[0] === 'c' && ID.test(parts[1] || '')) {
      if (parts.length === 2) return Response.redirect(`${url.origin}/c/${parts[1]}/${url.search}`, 301);
      return serveCopy(req, env, ctx, parts[1], parts.slice(2).join('/'));
    }

    // Friendly address: /<studio>/<name>/...
    if (SLUG.test(parts[0] || '') && SLUG.test(parts[1] || '')) {
      const rec = await lookup(env, `name:${parts[0]}/${parts[1]}`);
      if (!rec) return notFound();
      if (rec.current && rec.current !== parts[1]) {
        // Renamed: send old links to the current name, keeping the rest of the path.
        return Response.redirect(`${url.origin}/${parts[0]}/${rec.current}/${parts.slice(2).join('/')}${url.search}`, 301);
      }
      if (parts.length === 2) return Response.redirect(`${url.origin}/${parts[0]}/${parts[1]}/${url.search}`, 301);
      return serveCopy(req, env, ctx, rec.id, parts.slice(2).join('/'));
    }
    return notFound();
  },
};
