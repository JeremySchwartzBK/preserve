/* Preserve page tour, as served with copies (copied from product/tour/demo/tour.js with the editor switched off). Hotspots the designer pins to parts of the copy; viewers tap them to read notes.
   Data: <script id="preserve-tour-data" type="application/json">{"site":"..","spots":[{id,sel,x,y,title,body}]}</script>
   Each spot is pinned to a Squarespace block (shared by the desktop and phone layouts) plus a point inside it,
   given as fractions of the block's width and height, so one tour works in both layouts.
   ?edit opens the editor. Drafts live in this browser only (localStorage) until the designer copies them out. */
(function () {
  var dataEl = document.getElementById('preserve-tour-data');
  if (!dataEl) return;
  var base = JSON.parse(dataEl.textContent);
  var KEY = 'preserve-tour:' + base.site;
  var params = new URLSearchParams(location.search);
  var editing = false;  // served copies: visitor view only; editing happens in the app
  var store = null;
  try { store = window.localStorage; store.getItem(KEY); } catch (e) { store = null; }
  function loadDraft() { try { var d = store && store.getItem(KEY); return d ? JSON.parse(d) : null; } catch (e) { return null; } }
  var tour = base;
  var phone = function () { return innerWidth < 768; };
  // One Tour across the pages of a Preserve with inner pages (Jeremy, 2026-12-07): stops are in the owner's order, in
  // any order across pages, and numbered that way. tour.here is this page's id; tour.pages lists [{id, path}] ('' is
  // home). Only this page's stops have dots; going to a stop on another page is a choice the visitor makes ("Next:
  // About page"), and the Tour ends back on the home page (Jeremy, 2026-12-08).
  var pagesById = {}, homeId = null;
  (base.pages || []).forEach(function (g) { pagesById[g.id] = g; if (!g.path) homeId = g.id; });
  var multi = !!base.here && (base.pages || []).length > 1;
  function pageOf(s) { return s.page || homeId; }
  function onHere(s) { return !multi || pageOf(s) === base.here; }
  function pageName(id) {
    var g = pagesById[id]; if (!g || !g.path) return 'Home';
    var w = g.path.split('/').pop().replace(/-/g, ' '); return w.charAt(0).toUpperCase() + w.slice(1);
  }
  // The address of another page of this Preserve, in the same layout and with the same ?… (an owner's review link).
  function pageUrl(id, mark) {
    var p = location.pathname, m = /\/(desktop|mobile)$/.exec(p), g = pagesById[id], h = pagesById[base.here];
    if (m) p = p.slice(0, -m[0].length);
    p = p.replace(/\/$/, '');
    if (h && h.path && p.slice(-h.path.length - 1) === '/' + h.path) p = p.slice(0, -h.path.length - 1);
    return p + '/' + (g && g.path ? g.path + '/' : '') + (m ? m[1] : '') + location.search + (mark ? '#' + mark : '');
  }
  function goTo(id, mark) { location.href = pageUrl(id, mark); }
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var css = document.createElement('style');
  css.textContent = [
    // Plum style (2026-11-20): our own copies of Inter and Newsreader, under names no site uses, served by the viewer.
    '@font-face{font-family:"Preserve Inter";src:url(/_p/fonts/inter.woff2) format("woff2");font-weight:100 900;font-display:swap}',
    '@font-face{font-family:"Preserve Newsreader";src:url(/_p/fonts/newsreader.woff2) format("woff2");font-weight:500;font-display:swap}',
    '.pt-dim{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;opacity:0;transition:opacity .45s ease}',
    '.pt-layer{position:fixed;inset:0;pointer-events:none;z-index:2147483600;font:400 15px/1.45 "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif}',
    '.pt-dot{position:absolute;left:0;top:0;width:39px;height:39px;margin:-19.5px 0 0 -19.5px;border-radius:50%;border:3px solid #fff;background:#1d1a24;color:#fff;font:600 18px/33px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;cursor:pointer;pointer-events:auto;box-shadow:0 2px 10px rgba(0,0,0,.35);padding:0;transition:opacity .2s}',
    // Phones keep the smaller pin (Jeremy, 2026-12-25); computers have the 50% bigger one.
    '@media (max-width:767px){.pt-dot{width:26px;height:26px;margin:-13px 0 0 -13px;border-width:2px;font-size:12px;line-height:22px}.pt-dot::after{inset:-2px;border-width:2px}}',
    '.pt-dot::after{content:"";position:absolute;inset:-3px;border-radius:50%;border:3px solid #1d1a24;animation:pt-pulse 2s ease-out infinite;pointer-events:none}',
    // On a dark part of the page the dot turns white (user testing, 2026-11-12), and dark again when open.
    '.pt-dot.pt-light{background:#fff;color:#1d1a24;border-color:#1d1a24}',
    '.pt-dot.pt-light::after{border-color:#fff}',
    // The open stop's pin looks like the others: the lit part of the page already shows what the stop is about, so the
    // pins don't change as the visitor moves through (Jeremy, 2026-12-29). They pulse only until the first note opens.
    '.pt-dot.pt-on::after,.pt-quiet .pt-dot::after{animation:none;opacity:0}',
    '@keyframes pt-pulse{0%{transform:scale(1);opacity:.7}80%,100%{transform:scale(2.2);opacity:0}}',
    '@media (prefers-reduced-motion:reduce){.pt-dot::after{animation:none;opacity:0}}',
    '.pt-hidden .pt-dot{opacity:0;pointer-events:none}',
    '.pt-small .pt-dot,.pt-small .pt-pill,.pt-small .pt-card{display:none!important}',
    '.pt-menu .pt-dot,.pt-menu .pt-pill,.pt-menu .pt-card,.pt-menu .pt-panel{visibility:hidden!important}',
    '.pt-card{position:absolute;left:0;top:0;z-index:4;width:290px;max-width:calc(100vw - 24px);box-sizing:border-box;background:#fff;color:#1d1a24;border-radius:12px;box-shadow:0 1px 2px rgba(29,26,36,.06),0 12px 36px rgba(29,26,36,.18);padding:16px 16px 12px;pointer-events:auto;opacity:0;transform:translateY(6px);transition:opacity .18s,transform .18s}',
    '.pt-card.pt-show{opacity:1;transform:none}',
    '.pt-endlist{max-height:calc(100vh / var(--preserve-k, 1) - 300px);min-height:120px;overflow:auto;margin:0 -4px 12px;padding:0 4px;overscroll-behavior:contain}',
    '.pt-sheet .pt-endlist{max-height:calc(70vh / var(--preserve-k, 1) - 140px)}',
    '.pt-end .pt-group:first-child{margin-top:4px}',
    '.pt-end .pt-title{margin-right:24px}',
    // On a computer a stop's note has one home, joined to the Tour controls at the bottom left (Jeremy, 2026-12-24).
    '.pt-cbar{display:flex;align-items:center;gap:2px;margin:12px -8px -4px;padding-top:6px;border-top:1px solid rgba(127,127,127,.25);font-size:12.5px;font-weight:500}',
    '.pt-cbar .pt-count{flex:1;text-align:center;opacity:.75}',
    '.pt-cbar .pt-cb{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;font:500 16px/1 "Preserve Inter",system-ui,sans-serif;color:inherit}',
    '.pt-cbar .pt-cb.pt-cb-wide{width:auto;padding:0 10px;border-radius:15px;font-size:12.5px}',
    '.pt-cbar .pt-cb:hover,.pt-cbar .pt-cb:focus-visible{background:rgba(127,127,127,.16)}',
    '.pt-cbar .pt-cb[disabled]{opacity:.3;cursor:default;background:none}',
    '.pt-cbar .pt-cx{font-size:13px;margin-left:2px}',
    '.pt-card.pt-dock{position:fixed;left:12px!important;top:auto!important;transform-origin:left bottom}',
    '.pt-card.pt-sheet{left:8px!important;right:8px;top:auto!important;bottom:8px;width:auto;max-width:none;position:fixed}',
    // A Tour stop's note (Jeremy, 2026-12-15/18): a quiet callout that sits beside what it describes, joined to it by a
    // fine line from the numbered pin. Two lines of text and "Read more"; Back and Next are text links. It takes the
    // studio's colours (the border and line follow the text colour), so a brand needs no rules of its own here.
    '.pt-card.pt-stop{width:300px;padding:12px 16px 11px;border:1px solid currentColor;border-radius:3px;box-shadow:0 1px 2px rgba(29,26,36,.08),0 4px 16px rgba(29,26,36,.08);font-size:13.5px;line-height:1.45}',
    '.pt-card.pt-stop.pt-sheet{width:auto}',
    '.pt-stop .pt-title{font:600 15px/1.3 "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:0;margin:0 0 3px}',
    '.pt-stop .pt-body{margin:0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}',
    '.pt-stop.pt-full .pt-body{display:block;overflow:visible;max-height:calc(60vh / var(--preserve-k, 1));overflow-y:auto}',
    '.pt-stop .pt-cta{margin:10px 0 2px}',
    '.pt-foot{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:8px;font-size:12.5px;font-weight:500}',
    '.pt-link{border:0;background:none;padding:2px 0;margin:0;font:inherit;color:inherit;cursor:pointer;white-space:nowrap}',
    '.pt-link:hover{text-decoration:underline;text-underline-offset:2px}',
    '.pt-more{text-decoration:underline;text-underline-offset:2px}',
    '.pt-full .pt-more,.pt-fits .pt-more{visibility:hidden}',
    '.pt-more-solo{display:block;margin:6px 0 0;padding:0;font-size:12.5px;font-weight:500}.pt-nav{margin-left:auto}.pt-full .pt-more-solo,.pt-fits .pt-more-solo{display:none}',
    '.pt-nav{display:flex;gap:12px;align-items:baseline;white-space:nowrap}',
    '.pt-count{opacity:.62;font-weight:400}',
    '.pt-wire{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}',
    '.pt-step{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#6c6878;margin:0 0 4px}',
    '.pt-title{font:500 18px/1.25 "Preserve Newsreader",Georgia,serif;letter-spacing:-.005em;margin:0 0 6px}',
    '.pt-body{margin:0 0 12px;white-space:pre-wrap}',
    '.pt-row{display:flex;gap:8px;align-items:center}',
    '.pt-row .pt-grow{flex:1}',
    '.pt-btn{font:500 14px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;border:1px solid #d9d6e0;background:#fff;color:#1d1a24;border-radius:999px;padding:6px 14px;cursor:pointer}',
    '.pt-btn.pt-primary{background:#1d1a24;border-color:#1d1a24;color:#fff}',
    // The designer's link keeps its dark pill, with an arrow that says it opens their site (Jeremy, 2026-12-07).
    '.pt-cta{display:flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;box-sizing:border-box;margin:0 0 10px;padding:9px 14px;border-radius:999px;background:#1d1a24;color:#fff;font:600 14px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif}',
    '.pt-cta svg{flex:none;width:14px;height:14px}',
    '.pt-x{position:absolute;top:8px;right:8px;border:0;background:none;line-height:0;color:#6c6878;cursor:pointer;padding:6px;border-radius:999px}',
    '.pt-x:hover{background:#f2f1f5;color:#1d1a24}',
    // The pill, and the controls that take its place during a Tour, sit above the pins: a pin scrolling past passes
    // behind it (Jeremy, 2026-12-23). Notes and the panel stay above the pill, as before.
    '.pt-pill{position:fixed;left:12px;bottom:12px;z-index:3;pointer-events:auto;display:flex;align-items:center;gap:8px;background:#1d1a24;color:#fff;border:0;border-radius:999px;padding:9px 16px 9px 12px;font:500 14px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);cursor:pointer}',
    // Option A (Jeremy, 2026-12-05): the button says what it is, a little larger on a computer.
    '.pt-pill-big{font-size:15px;padding:11px 18px 11px 14px;gap:10px}',
    '.pt-pill .pt-meta{opacity:.7;font-weight:400}',
    '.pt-pill i{width:10px;height:10px;border-radius:50%;background:#fff;display:inline-block;box-shadow:0 0 0 3px rgba(255,255,255,.3)}',
    '.pt-pill-off{opacity:.75}',
    // User test (Jeremy, 2026-12-07): the dark button vanished on a black picture. A thin light outline keeps it visible
    // on any background, and a soft glow ripples out from it a few times on every load, then stops.
    '.pt-pill{box-shadow:0 0 0 1.5px rgba(255,255,255,.6),0 6px 24px rgba(0,0,0,.25)}',
    '.pt-pill::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0}',
    '.pt-pill-glow::after{animation:pt-glow 1.8s ease-out .8s 3}',
    '@keyframes pt-glow{0%{opacity:1;box-shadow:0 0 0 0 rgba(255,255,255,.75),0 0 0 0 rgba(29,26,36,.35)}100%{opacity:1;box-shadow:0 0 0 14px rgba(255,255,255,0),0 0 0 22px rgba(29,26,36,0)}}',
    '@media (prefers-reduced-motion:reduce){.pt-pill-glow::after{animation:none}}',
    // While a stop is open on a computer, the pill becomes the Tour's controls (Jeremy, 2026-12-22): Back, the stop's
    // title and place, Next, and an end button. A visitor's eyes stay on the pill after starting there.
    '.pt-ctl{cursor:default;padding:5px 6px;gap:4px}',
    '.pt-ctl .pt-cb{all:unset;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;font:500 17px/1 "Preserve Inter",system-ui,sans-serif;color:inherit}',
    '.pt-ctl .pt-cb:hover,.pt-ctl .pt-cb:focus-visible{background:rgba(255,255,255,.14)}',
    '.pt-ctl .pt-cb[disabled]{opacity:.35;cursor:default;background:none}',
    '.pt-ctl .pt-ct{padding:0 6px;max-width:340px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.pt-ctl .pt-cx{font-size:14px}',
    '.pt-ctl .pt-csep{width:1px;align-self:stretch;margin:4px 2px;background:rgba(255,255,255,.22)}',
    // A note opened from the pill, the stop list or a pin pulses briefly so it is seen (Jeremy, 2026-12-22); one opened
    // from the note's own Back or Next doesn't, since the visitor is already looking at it.
    '.pt-panel{position:fixed;left:12px;bottom:62px;z-index:4;width:320px;max-width:calc(100vw - 24px);max-height:calc(100vh - 86px);overflow:auto;box-sizing:border-box;background:#fff;color:#1d1a24;border-radius:12px;box-shadow:0 1px 2px rgba(29,26,36,.06),0 12px 36px rgba(29,26,36,.18);padding:6px 16px 14px;pointer-events:auto;opacity:0;transform:translateY(8px);transition:opacity .18s,transform .18s}',
    '.pt-panel.pt-show{opacity:1;transform:none}',
    '.pt-panel.pt-sheet{left:8px;right:8px;bottom:8px;width:auto;max-width:none;max-height:70vh;border-radius:14px}',
    '.pt-small .pt-panel{display:none!important}',
    '.pt-tabs{display:flex;gap:4px;border-bottom:1px solid #e7e5ec;margin:0 -16px 10px;padding:0 44px 0 12px}',
    '.pt-tab{flex:0 0 auto;border:0;background:none;font:500 14px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;color:#6c6878;padding:12px 8px 10px;border-bottom:2px solid transparent;cursor:pointer;margin-bottom:-1px}',
    '.pt-tab[aria-selected=true]{color:#1d1a24;border-bottom-color:#1d1a24}',
    '.pt-intro{margin:0 0 10px;padding:0 4px 12px;border-bottom:1px solid #ecebf0}.pt-intro .pt-title{margin-right:0}.pt-intro .pt-body{margin:0;max-height:40vh;overflow:auto}.pt-intro-only{border-bottom:0;padding-bottom:4px}',
    '.pt-stops{list-style:none;margin:0 0 12px;padding:0}',
    '.pt-stops button{display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;background:none;font:inherit;color:#1d1a24;padding:8px 4px;border-radius:8px;cursor:pointer}',
    '.pt-stops button:hover{background:#f2f1f5}',
    '.pt-ttl-n{display:flex;align-items:flex-start;gap:8px}.pt-ttl-n .pt-num{flex:0 0 22px;margin-top:-1px}',
    '.pt-num{flex:0 0 22px;height:22px;border-radius:50%;background:#1d1a24;color:#fff;font:600 12px/22px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center}',
    '.pt-lead{margin:2px 0 12px;color:#4a4655}',
    '.pt-credits{margin:0;padding:0}',
    '.pt-group{margin:14px 0 2px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:#1d1a24}',
    '.pt-credits div{padding:9px 0;border-top:1px solid #efedf2}',
    '.pt-credits div:first-child{border-top:0}',
    '.pt-credits dt{font-size:13px;text-transform:capitalize;color:#6c6878;margin:0 0 2px}',
    '.pt-credits dd{margin:0;font:500 17px/1.3 "Preserve Newsreader",Georgia,serif}',
    '.pt-credits a{color:#1d1a24;text-decoration:underline;text-underline-offset:3px}',
    '.pt-crow{display:grid;grid-template-columns:1fr 1fr 1fr 28px;gap:6px;margin:0 0 6px}',
    '.pt-crow input{margin:0!important;padding:6px!important;font-size:13px!important}',
    '.pt-crow button{border:0;background:none;font-size:18px;color:#9a96a5;cursor:pointer}',
    '.pt-card input,.pt-card textarea{width:100%;box-sizing:border-box;font:inherit;border:1px solid #d9d6e0;border-radius:8px;padding:8px;margin:0 0 8px}',
    '.pt-card textarea{min-height:90px;resize:vertical}',
    '.pt-bar{position:fixed;top:12px;left:50%;transform:translateX(-50%);pointer-events:auto;display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#1d1a24;color:#fff;border-radius:14px;padding:8px 10px;box-shadow:0 6px 24px rgba(0,0,0,.3);max-width:calc(100vw - 24px)}',
    '.pt-bar b{font-weight:600;margin:0 6px}',
    '.pt-bar .pt-btn{background:#222;color:#fff;border-color:#4a4655;padding:5px 12px}',
    '.pt-bar .pt-btn.pt-act{background:#fff;color:#1d1a24}',
    '.pt-hint{position:fixed;top:64px;left:50%;transform:translateX(-50%);background:rgba(29,26,36,.88);color:#fff;border-radius:999px;padding:6px 14px;font-size:13px;pointer-events:none}',
    '.pt-adding,.pt-adding *{cursor:crosshair!important}',
    '.pt-phone{position:fixed;right:12px;bottom:12px;width:390px;height:min(760px,calc(100vh - 90px));border:10px solid #1d1a24;border-radius:34px;background:#fff;box-shadow:0 12px 40px rgba(0,0,0,.35);pointer-events:auto;overflow:hidden}',
    '.pt-phone iframe{width:100%;height:100%;border:0}',
    '.pt-missing{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:#b3261e;color:#fff;border-radius:10px;padding:6px 12px;font-size:13px;pointer-events:none}'
  ].join('\n');
  document.head.appendChild(css);

  var layer = document.createElement('div');
  layer.className = 'pt-layer';
  document.body.appendChild(layer);
  var dots = [], card = null, openIdx = -1, hidden = false;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function xBtn(fn) { var b = btn('', 'pt-x', fn); b.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>'; b.setAttribute('aria-label', 'Close'); return b; }
  function btn(text, cls, fn) { var b = el('button', 'pt-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.onclick = function (e) { e.stopPropagation(); fn(e); }; return b; }

  // Our clicks must never reach the copy's own handlers (or the replica notice).
  layer.addEventListener('click', function (e) { e.stopPropagation(); });

  // A stop moved on one layout keeps its own spot there (at.mobile / at.desktop); otherwise both use the first spot.
  function spot(s) { return (s.at && s.at[phone() ? 'mobile' : 'desktop']) || s; }
  function target(s) { try { return document.querySelector(spot(s).sel); } catch (e) { return null; } }
  function pinPoint(s) {
    var t = target(s); if (!t) return null;
    var r = t.getBoundingClientRect(); if (!r.width && !r.height) return null;
    var a = spot(s), v = inView(t, r);
    // Kept inside what can be seen of its block, so a pin on a carousel card that has slid away stays on the carousel.
    return { x: Math.min(Math.max(r.left + a.x * r.width, v.left), v.right), y: Math.min(Math.max(r.top + a.y * r.height, v.top), v.bottom) };
  }
  // What a stop is about (Jeremy, 2026-12-15): the parts of the page the owner selected for it on this layout
  // (spot.area, a list of selectors), as one box in window coordinates. Parts hidden on this layout drop out. A stop
  // with no selection is about the point its pin marks, so it gets a box with no size there.
  // A text part's box is the text itself, not the full width its element stretches to: a short heading in a wide
  // column takes up only its words.
  var TEXTY = /^(H[1-6]|P|LI|BLOCKQUOTE|A|BUTTON|LABEL|SPAN)$/;
  function tight(e) {
    var x = e.getBoundingClientRect();
    if (!TEXTY.test(e.tagName) || !x.width || e.querySelector('img,video,svg,picture,canvas,iframe')) return x;
    try { var rg = document.createRange(); rg.selectNodeContents(e); var y = rg.getBoundingClientRect(); if (y.width > 0 && y.height > 0) return y; } catch (err) {}
    return x;
  }
  // What of a part can be seen: a box that clips its contents (a carousel's window, a scrolling strip) cuts it. A
  // part slid wholly out of its window is replaced by that window, so a pin and note never land on whatever happens to
  // sit where the hidden part went (Jeremy, 2026-12-18: a Lantern card's pin ended up over the heading beside it).
  function inView(e, x) {
    var l = x.left, t = x.top, r = x.right, b = x.bottom;
    for (var a = e.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      var s = getComputedStyle(a); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      var c = a.getBoundingClientRect();
      if (s.overflowX !== 'visible') { l = Math.max(l, c.left); r = Math.min(r, c.right); }
      if (s.overflowY !== 'visible') { t = Math.max(t, c.top); b = Math.min(b, c.bottom); }
      if (r <= l || b <= t) return c;
    }
    return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
  }
  function isMedia(e) { return /^(IMG|VIDEO|PICTURE|CANVAS|FIGURE|svg)$/i.test(e.tagName) || e.getAttribute('role') === 'img'; }
  function areaOf(s) {
    var sels = spot(s).area;
    if (sels && sels.length) {
      var l = 1e9, t = 1e9, r = -1e9, b = -1e9, parts = [], big = innerWidth * innerHeight * 0.45;
      sels.forEach(function (q) {
        var e = null; try { e = document.querySelector(q); } catch (err) {}
        var x = e && tight(e); if (!x || (!x.width && !x.height)) return; x = inView(e, x);
        parts.push({ l: x.left, t: x.top, r: x.right, b: x.bottom, w: x.width, h: x.height, media: isMedia(e), big: x.width * x.height > big });
        l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom);
      });
      // The note and pin go by the first part the owner picked that isn't a whole backdrop (a section, a full-width
      // photo); the rest of the selection is kept clear like any other part of the page (Jeremy, 2026-12-18: notes
      // landed far from the pin when the selection spanned a heading and a large picture).
      var an = parts.filter(function (x) { return !x.big; })[0];
      if (r > l) return { l: l, t: t, r: r, b: b, w: r - l, h: b - t, sel: true, parts: parts, anchor: an || null };
    }
    var p = pinPoint(s); if (!p) return null;
    return { l: p.x, t: p.y, r: p.x, b: p.y, w: 0, h: 0 };
  }
  // The numbered pin sits just outside a selected area, so it never covers what the stop is about: to its left, or
  // above it where the page leaves no room on the left. Without a selection it stays where the owner put it.
  function point(s) {
    var A = areaOf(s); if (!A) return null;
    if (!A.sel) return { x: A.l, y: A.t };
    if (A.anchor) A = A.anchor;
    var k = scaleK();
    var g = phone() ? 17 : 25, e = phone() ? 14 : 21; // pin 39 px on computers (Jeremy, 2026-12-24), 26 px on phones (2026-12-25)
    return A.l > 2 * g * k ? { x: A.l - g * k, y: A.t + Math.min(A.h / 2, e * k) } : { x: A.l + e * k, y: A.t - g * k };
  }

  // Stops are numbered by where they sit on this layout: top to bottom, and left to right for stops level with each
  // other (Jeremy, 2026-11-30; the app's list does the same, app.js byPlace). Stops not on this layout go last. Checked
  // again once the page has loaded and settled, but never while a stop or the panel is open, so numbers don't shift
  // under the visitor.
  var ROW = 24;
  function order() {
    if (card || panel || multi) return false;
    var before = tour.spots.map(function (s) { return s.id; }).join('|');
    tour.spots = tour.spots.map(function (s, i) { var p = point(s); return { s: s, i: i, a: p && [p.y + scrollY, p.x + scrollX] }; })
      .sort(function (m, n) {
        if (!m.a || !n.a) return (!m.a - !n.a) || m.i - n.i;
        return Math.abs(m.a[0] - n.a[0]) < ROW ? (m.a[1] - n.a[1]) || m.i - n.i : m.a[0] - n.a[0];
      }).map(function (m) { return m.s; });
    return tour.spots.map(function (s) { return s.id; }).join('|') !== before;
  }
  function reorder() { if (order()) render(); }

  function render() {
    dots.forEach(function (d) { d.remove(); }); dots = [];
    tour.spots.forEach(function (s, i) {
      if (!onHere(s)) return;
      var d = el('button', 'pt-dot', String(i + 1)); d.type = 'button';
      d.setAttribute('aria-label', 'Tour stop ' + (i + 1) + ': ' + s.title);
      d.onclick = function (e) { e.stopPropagation(); if (d._dragged) return; editing ? editSpot(i) : open(i, true); };
      if (editing) dragable(d, i);
      layer.appendChild(d); dots[i] = d;
    });
    if (pill) pill.update();
    place();
  }

  var missing = null;
  // A dot hides when something fixed on the page (an open menu, a sticky header) sits on top of its spot.
  function covered(s, p) {
    var t = target(s); if (!t || p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) return false;
    var stack = document.elementsFromPoint(p.x, p.y);
    for (var i = 0; i < stack.length; i++) {
      var e = stack[i];
      if (layer.contains(e)) continue;
      if (t.contains(e) || e.contains(t)) return false;
      for (var a = e; a && a !== document.body; a = a.parentElement) {
        var pos = getComputedStyle(a).position;
        if (pos === 'fixed' || pos === 'sticky') return !a.contains(t);
      }
      return false;
    }
    return false;
  }
  // Is the page dark under this point? The nearest solid background colour decides; a picture or video is sampled
  // at that spot (our own files, so the canvas can read them). Checked again only when the dot moves or a second
  // has passed, so scrolling stays cheap.
  var probe = null;
  function lum(r, g, b) { return (r * 299 + g * 587 + b * 114) / 1000; }
  function darkAt(x, y) {
    var stack = document.elementsFromPoint(x, y);
    for (var i = 0; i < stack.length; i++) {
      var e = stack[i];
      if (layer.contains(e)) continue;
      if (e.tagName === 'IMG' || e.tagName === 'VIDEO') {
        var w = e.naturalWidth || e.videoWidth, h = e.naturalHeight || e.videoHeight;
        if (w && h) {
          try {
            var r = e.getBoundingClientRect();
            probe = probe || document.createElement('canvas'); probe.width = probe.height = 1;
            var cx = probe.getContext('2d', { willReadFrequently: true });
            cx.drawImage(e, Math.max(0, Math.min(w - 1, (x - r.left) / r.width * w)), Math.max(0, Math.min(h - 1, (y - r.top) / r.height * h)), 1, 1, 0, 0, 1, 1);
            var px = cx.getImageData(0, 0, 1, 1).data;
            if (px[3] > 128) return lum(px[0], px[1], px[2]) < 110;
          } catch (err) { /* unreadable picture: keep looking at what is behind it */ }
        }
      }
      for (var a = e; a && a !== document.documentElement; a = a.parentElement) {
        var c = getComputedStyle(a).backgroundColor, m = c && c.match(/[\d.]+/g);
        if (m && (m.length < 4 || +m[3] > 0.5)) return lum(+m[0], +m[1], +m[2]) < 110;
      }
      return false;
    }
    return false;
  }
  function tone(d, p) {
    var now = Date.now(), last = d._tone;
    if (last && now - last.t < 1000 && Math.abs(last.x - p.x) < 24 && Math.abs(last.y - p.y) < 24) return;
    d._tone = { t: now, x: p.x, y: p.y };
    if (p.y < 0 || p.y > innerHeight || p.x < 0 || p.x > innerWidth) return;
    d.classList.toggle('pt-light', darkAt(p.x, p.y));
  }
  function place() {
    var gone = 0, k = scaleK();
    tour.spots.forEach(function (s, i) {
      var d = dots[i]; if (!d) return;
      var p = point(s);
      if (!p) { d.style.display = 'none'; gone++; return; }
      d.style.display = '';
      // Grown back by k in an embed so a pin is the same size however much the page is shrunk (see fit).
      d.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)' + (k !== 1 ? ' scale(' + k + ')' : '');
      tone(d, p);
      var framing = card && openIdx >= 0 && !phone() && card.classList.contains('pt-stop') && i !== openIdx; // the open stop's pin always shows (Jeremy, 2026-12-24)
      d.style.visibility = (framing || p.y < -20 || p.y > innerHeight + 20 || covered(s, p)) ? 'hidden' : '';
    });
    // The site's own menu is open: step out of the way entirely.
    layer.classList.toggle('pt-menu', document.body.classList.contains('header--menu-open'));
    if (editing) {
      if (gone && !missing) { missing = el('div', 'pt-missing'); layer.appendChild(missing); }
      if (missing) { missing.style.display = gone ? '' : 'none'; missing.textContent = gone + ' hotspot' + (gone > 1 ? 's are' : ' is') + ' on a part of the page hidden in this layout'; }
    }
    if (card && openIdx >= 0) placeCard();
  }
  var raf = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; place(); }); }
  addEventListener('scroll', schedule, { passive: true });
  // Too small a window (a tiny embed) to read a card comfortably: hide the tour rather than crowd the site.
  // In an embed the page is shrunk to fit its frame, so the size that counts is the frame's, as the visitor sees it:
  // the window's size divided by how much the page's own UI is grown back (--preserve-k, set by the viewer's
  // frame-scale script from the embed's message). The whole Tour hides, pins included (Jeremy, 2026-11-30).
  function scaleK() { return parseFloat(document.documentElement.style.getPropertyValue('--preserve-k')) || 1; }
  function fit() {
    if (editing) return;
    var k = scaleK();
    var small = innerWidth / k < 300 || innerHeight / k < 420, was = layer.classList.contains('pt-small');
    if (small && !was) hiddenAs = openIdx >= 0 ? { stop: openIdx } : panel ? { tab: panel._tab || 'tour' } : null;
    layer.classList.toggle('pt-small', small); if (small) close();
    // Back to a size that fits: the Tour comes back as it was, not closed (Jeremy, 2027-01-01: resizing a demo small
    // and back made the Tour vanish).
    else if (was && hiddenAs) { var h = hiddenAs; hiddenAs = null; if (h.stop != null && tour.spots[h.stop]) open(h.stop, false, true); else if (h.tab && openPanel) openPanel(h.tab); }
  }
  var hiddenAs = null;
  addEventListener('resize', function () { fit(); schedule(); });
  addEventListener('message', function (e) { if (e.data && e.data.type === 'preserve-scale') setTimeout(function () { fit(); schedule(); }, 0); });
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.body);
  setInterval(schedule, 400); // follows reveal animations and late images

  function placeCard() {
    if (phone()) { card.classList.add('pt-sheet'); wire(); return; }
    card.classList.remove('pt-sheet');
    // A stop's note on a computer: always in the same place, just above the Tour controls, with no line. The page moves
    // to frame what the stop is about instead (bringIntoView), so the note never has to hunt for a spot (Jeremy,
    // 2026-12-24: placing the note beside its subject looked like "us working hard").
    if (openIdx >= 0 && card.classList.contains('pt-stop')) {
      var kd = scaleK(); card.classList.add('pt-dock');
      card.style.left = ''; card.style.top = ''; card.style.bottom = (DOCK_GAP * kd) + 'px';
      // In an embed the viewer's frame-scale style already grows the card back (scale: --preserve-k); growing it here
      // too made it twice the size (found 2026-12-29). It grows from its bottom corner, so it stays on screen.
      card.style.transform = ''; card.style.transformOrigin = kd !== 1 ? '0 100%' : '';
      return;
    }
    card.classList.remove('pt-dock'); card.style.bottom = '';
    if (openIdx < 0) { var ks = scaleK(); card.style.left = Math.max(12 * ks, (innerWidth - card.offsetWidth * ks) / 2) + 'px'; card.style.top = Math.min(110, innerHeight / 8) * ks + 'px'; return; }
    var s = tour.spots[openIdx], whole = areaOf(s); if (!whole) return;
    var A = whole.sel ? (whole.anchor || (function (p) { return { l: p.x, t: p.y, r: p.x, b: p.y, w: 0, h: 0 }; })(point(s))) : whole;
    // Where the note sits is chosen once, relative to the stop's area, and kept while the page scrolls, so the note
    // moves with what it describes instead of hopping between spots. Chosen again when the window changes size, the
    // note grows (Read more), or the chosen spot would leave the window while the stop is still in view.
    var k = scaleK(), w = card.offsetWidth * k, h = card.offsetHeight * k, m = 12 * k;
    var rel = card._rel, x, y;
    var inView = A.b >= 0 && A.t <= innerHeight;
    if (rel && rel.W === innerWidth && rel.H === innerHeight && rel.w === w && rel.h === h) {
      x = A.l + rel.dx; y = A.t + rel.dy;
      if (inView && (y < m || y + h > innerHeight - m)) rel = null;
    } else rel = null;
    if (!rel) {
      var c = chooseSpot(A, w, h, (whole.parts || []).filter(function (x) { return !x.big && x !== A; }));
      x = c.x; y = c.y;
      card._rel = { dx: x - A.l, dy: y - A.t, W: innerWidth, H: innerHeight, w: w, h: h };
    }
    card.style.transform = ''; card.style.left = x + 'px'; card.style.top = y + 'px';
    wire();
  }
  // Text, pictures and controls on screen, as boxes a note should stay off. Anything as big as most of the window is a
  // backdrop, not a thing to avoid. Read only when a spot is being chosen.
  var BUSY = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,a,button,label,input,textarea,select,img,video,iframe,svg,picture,canvas,figure,[role=img]';
  function busyBoxes() {
    var out = [], big = innerWidth * innerHeight * 0.45;
    var all = document.querySelectorAll(BUSY);
    for (var i = 0; i < all.length && out.length < 600; i++) {
      var e = all[i]; if (layer.contains(e)) continue;
      var r = tight(e);
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      var media = /^(IMG|VIDEO|IFRAME|PICTURE|CANVAS|FIGURE|svg)$/i.test(e.tagName) || e.getAttribute('role') === 'img';
      // A picture as big as most of the window may still take a note, but only once no blank page is near.
      if (r.width * r.height > big && !(media && e.tagName !== 'IFRAME')) continue;
      // A saved widget is a sealed frame: we can't see its text, so it counts as text (2026-12-10).
      if (e.tagName === 'IFRAME') media = false;
      if (getComputedStyle(e).visibility === 'hidden') continue;
      out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom, media: media });
    }
    // The page's own panels too: boxes with a fill, a picture behind them, a border or a shadow (a card, a logo
    // grid's cells, a dark band). A note on blank page reads as a note; on a panel it reads as part of the site
    // (Jeremy, 2026-12-22). They count like pictures: avoided while open space is near, never worse than text.
    var bg = pageFill(), boxes = document.querySelectorAll('div,section,article,aside,form,ul,ol,nav,header,footer');
    for (var j = 0, seen = 0; j < boxes.length && seen < 2500; j++) {
      var b = boxes[j]; if (layer.contains(b)) continue;
      var q = b.getBoundingClientRect();
      if (q.width < 24 || q.height < 24 || q.bottom < 0 || q.top > innerHeight || q.right < 0 || q.left > innerWidth) continue;
      seen++;
      var cs = getComputedStyle(b);
      // A large photo band counts as a picture; a backdrop behind the whole window (or a colour wash) does not.
      if (q.width * q.height > big) {
        if (/url\(/.test(cs.backgroundImage) && cs.visibility !== 'hidden' && q.width * q.height < innerWidth * innerHeight * 0.8) out.push({ l: q.left, t: q.top, r: q.right, b: q.bottom, media: true });
        continue;
      }
      if (cs.visibility === 'hidden' || +cs.opacity < 0.2) continue;
      var fill = solid(cs.backgroundColor) && cs.backgroundColor !== bg, shot = cs.backgroundImage !== 'none';
      var line = ['Top', 'Right', 'Bottom', 'Left'].some(function (sd) { return parseFloat(cs['border' + sd + 'Width']) >= 1 && solid(cs['border' + sd + 'Color']); });
      if (fill || shot || line || cs.boxShadow !== 'none') out.push({ l: q.left, t: q.top, r: q.right, b: q.bottom, media: true });
    }
    return out;
  }
  function solid(c) { var m = c && c.match(/[\d.]+/g); return !!m && (m.length < 4 || +m[3] > 0.5); }
  // The colour of the page behind everything: the body's, else the root's, else white.
  function pageFill() {
    var a = getComputedStyle(document.body).backgroundColor, b = getComputedStyle(document.documentElement).backgroundColor;
    return solid(a) ? a : solid(b) ? b : 'rgb(255, 255, 255)';
  }
  function hits(a, b, g) { return a.l < b.r + g && a.r + g > b.l && a.t < b.b + g && a.b + g > b.t; }
  // Beside the stop first, in open space nearest to it; then on a picture next to it (never on text); then the
  // bottom corner of the window, away from the Tour button.
  function chooseSpot(A, w, h, others) {
    var k = scaleK(), g = 28 * k, m = 12 * k, top = Math.max(m, headerBottom() + 8 * k);
    var busy = busyBoxes().concat((others || []).map(function (x) { return { l: x.l, t: x.t, r: x.r, b: x.b, media: false }; })), pr = pill && pill.getBoundingClientRect();
    var pillBox = pr && pr.width ? { l: pr.left, t: pr.top, r: pr.right, b: pr.bottom } : null;
    var pin = point(tour.spots[openIdx]), pr = (phone() ? 16 : 24) * k, pinBox = pin && { l: pin.x - pr, t: pin.y - pr, r: pin.x + pr, b: pin.y + pr };
    // Spots all round the stop, a little further out each ring, so the nearest open one wins.
    var cand = [], step = 24 * k;
    // Each ring goes right round the stop, corners included, so open space off to one side of a pin is found too.
    [g, g + 32 * k, g + 80 * k, g + 160 * k, g + 260 * k, g + 380 * k, g + 520 * k].forEach(function (gap, ring) {
      for (var yy = A.t - h - gap / 2; yy <= A.b + gap / 2; yy += step) { cand.push([A.r + gap, yy, ring]); cand.push([A.l - gap - w, yy, ring + 0.5]); }
      for (var xx = A.l - w - gap; xx <= A.r + gap; xx += step * 2) { cand.push([xx, A.t - gap - h, ring + 0.2]); cand.push([xx, A.b + gap, ring + 0.3]); }
    });
    var area = { l: A.l, t: A.t, r: A.r, b: A.b };
    function inside(n) {
      return n.l >= m && n.r <= innerWidth - m && n.t >= top && n.b <= innerHeight - m &&
        !hits(n, area, 12 * k) && !(pinBox && hits(n, pinBox, 4 * k)) && !(pillBox && hits(n, pillBox, 16 * k));
    }
    // How much of the note would lie on the page's text (and, in the first pass, its pictures).
    function over(n, mediaOk) {
      var s = 0;
      for (var i = 0; i < busy.length; i++) {
        var q = busy[i]; if (mediaOk && q.media) continue;
        var ix = Math.min(n.r, q.r + 8 * k) - Math.max(n.l, q.l - 8 * k), iy = Math.min(n.b, q.b + 8 * k) - Math.max(n.t, q.t - 8 * k);
        if (ix > 0 && iy > 0) s += ix * iy;
      }
      return s;
    }
    // Nearest first; among equally near spots, the one level with the stop, so the line runs straight.
    function dist(n) { var dx = Math.max(A.l - n.r, n.l - A.r, 0), dy = Math.max(A.t - n.b, n.t - A.b, 0); return dx + dy * 1.3 + Math.abs((n.t + n.b) - (A.t + A.b)) * 0.15; }
    // Open space first; then space with only pictures under it (never text); then, when every spot near the stop
    // covers some text, the one that covers the least.
    var best = null, bs = 1e18;
    for (var pass = 0; pass < 3 && !best; pass++) {
      cand.forEach(function (c) {
        var n = { l: c[0], t: c[1], r: c[0] + w, b: c[1] + h };
        if (!inside(n)) return;
        var o = over(n, pass > 0);
        if (pass < 2 && o > 0) return;
        // and on the pin's side of the stop where there's room, so the line from the pin stays short.
        var pd = pin ? Math.max(n.l - pin.x, pin.x - n.r, 0) + Math.max(n.t - pin.y, pin.y - n.b, 0) : 0;
        var sc = (pass === 2 ? o * 4 : 0) + dist(n) + pd * 0.6 + c[2] * 6;
        if (sc < bs) { bs = sc; best = n; }
      });
    }
    if (best) return { x: best.l, y: best.t };
    return { x: innerWidth - w - 16 * k, y: innerHeight - h - 16 * k };
  }
  // The fine line from the open stop's pin to its note. On a phone the note sits at the bottom of the screen; a line
  // that would run a long way across the page is left out there, and the pin alone marks the spot.
  var wireSvg = null, lumCv = null;
  // Whether the page is dark at a point of the window: the colour of a picture there, else the first background
  // colour behind it. null when it can't tell.
  function darkAt(x, y) {
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null;
    var st = document.elementsFromPoint(x, y);
    function lum(r, g, b) { return (r * 299 + g * 587 + b * 114) / 1000; }
    for (var i = 0; i < st.length; i++) {
      var e = st[i]; if (layer.contains(e)) continue;
      if (e.tagName === 'IMG' || e.tagName === 'VIDEO') {
        var w = e.naturalWidth || e.videoWidth, h = e.naturalHeight || e.videoHeight;
        if (w && h) try {
          var q = e.getBoundingClientRect(); lumCv = lumCv || document.createElement('canvas'); lumCv.width = lumCv.height = 1;
          var cx = lumCv.getContext('2d'); cx.drawImage(e, Math.max(0, Math.min(w - 1, (x - q.left) / q.width * w)), Math.max(0, Math.min(h - 1, (y - q.top) / q.height * h)), 1, 1, 0, 0, 1, 1);
          var px = cx.getImageData(0, 0, 1, 1).data; if (px[3] > 128) return lum(px[0], px[1], px[2]) < 110;
        } catch (err) {}
      }
      for (var a = e; a && a.nodeType === 1; a = a.parentElement) {
        var c = getComputedStyle(a).backgroundColor, m = c && c.match(/[0-9.]+/g);
        if (m && (m.length < 4 || +m[3] > 0.5)) return lum(+m[0], +m[1], +m[2]) < 110;
      }
      return false;
    }
    return null;
  }
  function wire() {
    if (!wireSvg) { wireSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); wireSvg.setAttribute('class', 'pt-wire'); wireSvg.setAttribute('aria-hidden', 'true'); layer.insertBefore(wireSvg, layer.firstChild); }
    wireSvg.innerHTML = '';
    if (!card || openIdx < 0 || !card.classList.contains('pt-stop') || !phone()) return;
    var p = point(tour.spots[openIdx]); if (!p) return;
    var r = card.getBoundingClientRect(), k = scaleK();
    if (p.y < -20 || p.y > innerHeight + 20) return;
    // When the note sits on the far side of what the stop is about, the line leaves from that side, so it never runs
    // across the subject itself (Jeremy, 2026-12-18); the pin still marks it.
    var Aw = areaOf(tour.spots[openIdx]), An = Aw && Aw.sel && Aw.anchor, e6 = 6 * k;
    if (An) {
      var cy = Math.min(Math.max((r.top + r.bottom) / 2, An.t + 4 * k), An.b - 4 * k), cx = Math.min(Math.max((r.left + r.right) / 2, An.l + 4 * k), An.r - 4 * k);
      if (r.left >= An.r && p.x < An.r) p = { x: An.r + e6, y: Math.min(Math.max(cy, r.top + 16 * k), r.bottom - 16 * k) };
      else if (r.right <= An.l && p.x > An.l) p = { x: An.l - e6, y: Math.min(Math.max(cy, r.top + 16 * k), r.bottom - 16 * k) };
      else if (r.top >= An.b && p.y < An.b && !(r.left >= p.x || r.right <= p.x)) p = { x: cx, y: An.b + e6 };
      else if (r.bottom <= An.t && p.y > An.t && !(r.left >= p.x || r.right <= p.x)) p = { x: cx, y: An.t - e6 };
    }
    var a, b;
    if (r.left >= p.x) b = [r.left, Math.min(Math.max(p.y, r.top + 16 * k), r.bottom - 16 * k)];
    else if (r.right <= p.x) b = [r.right, Math.min(Math.max(p.y, r.top + 16 * k), r.bottom - 16 * k)];
    else if (r.top >= p.y) b = [p.x, r.top];
    else if (r.bottom <= p.y) b = [p.x, r.bottom];
    else return;
    if (phone() && Math.abs(b[1] - p.y) > 90 * k) return;
    var pts = Math.abs(b[1] - p.y) < 2 || Math.abs(b[0] - p.x) < 2 ? [[p.x, p.y], b] : [[p.x, p.y], [p.x, b[1]], b];
    var ln = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    ln.setAttribute('points', pts.map(function (q) { return q.join(','); }).join(' '));
    ln.setAttribute('fill', 'none'); ln.setAttribute('stroke', getComputedStyle(card).color); ln.setAttribute('stroke-width', String(1.25 * k));
    // Over a dark page the line is drawn light, so it doesn't disappear (Jeremy, 2026-12-18); a soft edge of the other
    // tone keeps it readable where it crosses from dark to light.
    var dk = 0, n = 0;
    pts.concat([[(pts[0][0] + b[0]) / 2, (pts[0][1] + b[1]) / 2]]).forEach(function (q) { var d = darkAt(q[0], q[1]); if (d !== null) { n++; if (d) dk++; } });
    var light = n && dk * 2 >= n;
    if (light) ln.setAttribute('stroke', '#fff');
    var halo = ln.cloneNode(); halo.setAttribute('stroke', light ? '#000' : '#fff'); halo.setAttribute('stroke-opacity', '0.35'); halo.setAttribute('stroke-width', String(3 * k)); halo.setAttribute('stroke-linejoin', 'round');
    wireSvg.appendChild(halo); wireSvg.appendChild(ln);
  }

  var panel = null, wasOpen = false; // wasOpen: the Tour was open on this page at some point
  function closePanel() { if (panel) { wasOpen = true; panel.remove(); panel = null; } }
  function close() {
    if (card) wasOpen = true;
    closePanel();
    if (card) { card.remove(); card = null; }
    if (openIdx >= 0 && dots[openIdx]) dots[openIdx].classList.remove('pt-on');
    openIdx = -1; atEnd = false;
    if (wireSvg) wireSvg.innerHTML = '';
    if (typeof undim === 'function') undim();
    if (pill) pill.update();
  }
  function showCard(i, build) {
    close(); openIdx = i; if (pill) pill.update();
    if (dots[i]) dots[i].classList.add('pt-on');
    card = el('div', 'pt-card'); card.setAttribute('role', 'dialog');
    build(card);
    if (!card.classList.contains('pt-stop')) { card.appendChild(xBtn(close)).setAttribute('aria-label', 'Close'); card.querySelector('.pt-x').className = 'pt-x'; }
    layer.appendChild(card);
    if (card._after) card._after();
    placeCard();
    requestAnimationFrame(function () { card && card.classList.add('pt-show'); });
  }
  // How far down the site's own fixed or sticky header reaches at the top of the window (0 when there is none), so a
  // stop is never brought up underneath it. Only bars that start at the very top and are shallower than a third of
  // the window count; anything bigger is a cover or a menu, not a header.
  function headerBottom() {
    var low = 0;
    [0.25, 0.5, 0.75].forEach(function (f) {
      var stack = document.elementsFromPoint(innerWidth * f, 2);
      for (var i = 0; i < stack.length; i++) {
        if (layer.contains(stack[i])) continue;
        for (var a = stack[i]; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
          var pos = getComputedStyle(a).position;
          if (pos !== 'fixed' && pos !== 'sticky') continue;
          var r = a.getBoundingClientRect();
          if (r.top <= 2 && r.bottom > low && r.bottom < innerHeight / 3) low = r.bottom;
          break;
        }
        break;
      }
    });
    return low;
  }
  // Next brings a stop up near the top of the window, not to the middle: notes usually describe what sits below
  // their pin, so that is the part that needs the room (Jeremy, 2026-12-04). On a computer the top of the stop's text
  // box lands a comfortable gap below the top (or below the site's own fixed header); on a phone, where the text sits
  // at the bottom of the screen, the pin does. A stop already there stays put; near the end of the page the browser
  // stops the scroll where it can. A pin the visitor taps where they can already see it leaves the page where it is.
  // What a stop is about, as a box on screen: the owner's selection (its first part when the whole selection is taller
  // than most of the window), or for a stop that only has a pin, the page block the pin sits on.
  // Bottom of a docked note: where the Tour button sits, 12 px from the bottom (the note holds the controls).
  var DOCK_GAP = 12;
  function subjectBox(s) {
    var A = areaOf(s); if (!A) return null;
    if (A.sel) return A.h <= innerHeight * 0.8 || !A.anchor ? A : A.anchor;
    var e = target(s); if (!e) return null;
    var r = inView(e, e.getBoundingClientRect());
    return r && r.height ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
  }
  // Scrolls so the whole of what the stop is about shows below the site's header, with room left for the note. When it
  // is taller than the window, the pin goes about a third of the way down instead, so what sits above the pin isn't
  // cut off (Jeremy, 2026-12-22: pins sat so near the top that their subject was lost above the window; 2026-12-04:
  // keep room to see what's below the pin).
  // On a computer the page glides until what the stop is about sits in the clear part of the window: below the site's
  // header, and above the docked note where the subject reaches into the note's column. A subject that fits sits a
  // little above the middle of that room; a taller one starts at its top (Jeremy, 2026-12-24, framing).
  function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function glide(to, then) {
    to = Math.max(0, Math.min(to, document.documentElement.scrollHeight - innerHeight));
    var from = scrollY, d = to - from;
    if (Math.abs(d) < 2) return then();
    if (reduce) { scrollTo(0, to); return setTimeout(then, 50); }
    var ms = Math.min(1100, 550 + Math.abs(d) * 0.25), t0 = performance.now(), html = document.documentElement, was = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    (function step(now) {
      var x = Math.min(1, (now - t0) / ms); scrollTo(0, from + d * easeInOut(x));
      if (x < 1) requestAnimationFrame(step); else { html.style.scrollBehavior = was; then(); }
    })(t0);
  }
  function frameIt(i, then, tapped) {
    var s = tour.spots[i], S = subjectBox(s); if (!S) return then();
    var k = scaleK(), top = headerBottom() + 24 * k, bottom = innerHeight - 24 * k;
    // The note this stop will show: as tall as the one open now, less or plus the designer's button that only the
    // last stop carries, so a subject that fits sits clear of the taller last note too.
    var hasCta = function (j) { return j === tour.spots.length - 1 && tour.cta && /^https?:\/\//i.test(tour.cta.url || ''); };
    var cur = card && card.classList.contains('pt-stop') ? card : null, ctaH = 50;
    var noteH = ((cur ? cur.offsetHeight - (cur.querySelector('.pt-cta') ? ctaH : 0) : 136) + (hasCta(i) ? ctaH : 0)) * k;
    if (S.l < 12 * k + 290 * k + 16 * k) bottom = innerHeight - DOCK_GAP * k - noteH - 16 * k;
    var h = S.b - S.t, room = bottom - top;
    if (tapped && S.t >= top && S.b <= bottom) return then();
    var want = h <= room ? top + (room - h) * 0.4 : top;
    glide(scrollY + S.t - want, then);
  }
  // When a stop opens on a computer, the rest of the page dims for a moment so what the stop is about stands out, then
  // the page comes back to normal after 2.5 seconds (Jeremy, 2026-12-24). A light page is dimmed less, with a soft edge,
  // so it doesn't turn grey around the site's white boxes. The dim never takes taps.
  var dimEl = null, dimFor = -1, dimTimer = 0;
  // Whether the page around a subject is light: the first painted background behind its middle (the page's own when
  // nothing nearer is painted).
  function lightPage(S) {
    var stack = S ? document.elementsFromPoint((S.l + S.r) / 2, Math.max(1, Math.min(innerHeight - 1, (S.t + S.b) / 2))) : [];
    stack = stack.filter(function (e) { return !layer.contains(e); }).concat([document.body, document.documentElement]);
    // Everything under that point, nearest first, so a site's own background layer counts before the page's.
    for (var n = 0; n < stack.length; n++) {
      var m = getComputedStyle(stack[n]).backgroundColor.match(/[\d.]+/g);
      if (m && !(m.length > 3 && +m[3] < 0.5)) return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000 > 140;
    }
    return true;
  }
  function undim() { clearTimeout(dimTimer); dimFor = -1; if (dimEl) dimEl.style.opacity = 0; }
  // Every part the owner selected is lit, each through its own soft-edged opening in the dim (Jeremy, 2026-12-24: with
  // several parts selected, only one was highlighted). A stop with only a pin lights the block the pin sits on.
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, at) { var e = document.createElementNS(SVGNS, tag); for (var a in at) e.setAttribute(a, at[a]); return e; }
  function litBoxes(s) {
    var A = areaOf(s);
    if (A && A.sel && A.parts && A.parts.length) {
      // A part that covers most of the window (a full-screen hero picture picked along with the menu links over it)
      // would clear the whole window, and nothing would gray out (Jeremy, 2026-12-29, egrstudio stop 1). With smaller
      // parts beside it, only they light up.
      var small = A.parts.filter(function (b) { return !b.big; });
      return small.length ? small : A.parts;
    }
    var S = subjectBox(s); return S ? [S] : [];
  }
  function dimAround(i) {
    if (!dimEl) {
      dimEl = sv('svg', { 'class': 'pt-dim', 'aria-hidden': 'true' });
      var defs = dimEl.appendChild(sv('defs', {}));
      var blur = defs.appendChild(sv('filter', { id: 'pt-dim-soft', x: '-50%', y: '-50%', width: '200%', height: '200%' }));
      dimEl._blur = blur.appendChild(sv('feGaussianBlur', { stdDeviation: '10' }));
      var mask = defs.appendChild(sv('mask', { id: 'pt-dim-mask', maskUnits: 'userSpaceOnUse' }));
      dimEl._all = mask.appendChild(sv('rect', { x: 0, y: 0, width: '100%', height: '100%', fill: '#fff' }));
      dimEl._holes = mask.appendChild(sv('g', { fill: '#000', filter: 'url(#pt-dim-soft)' }));
      dimEl._shade = dimEl.appendChild(sv('rect', { x: 0, y: 0, width: '100%', height: '100%', mask: 'url(#pt-dim-mask)' }));
      layer.insertBefore(dimEl, layer.firstChild);
    }
    var s = tour.spots[i], light = lightPage(subjectBox(s)), k = scaleK();
    // A light page is dimmed less, with a softer edge, so it doesn't turn grey around the site's white boxes.
    dimEl._shade.setAttribute('fill', light ? 'rgba(24,22,30,.16)' : 'rgba(0,0,0,.42)');
    dimEl._blur.setAttribute('stdDeviation', String((light ? 11 : 7) * k));
    dimFor = i; var pad = 14 * k, last = '';
    (function follow() {
      if (dimFor !== i) return;
      var B = litBoxes(s); if (!B.length) return undim();
      var key = B.map(function (b) { return [b.l, b.t, b.r, b.b].map(Math.round).join(','); }).join('|');
      if (key !== last) {
        last = key; dimEl._holes.textContent = '';
        B.forEach(function (b) { dimEl._holes.appendChild(sv('rect', { x: b.l - pad, y: b.t - pad, width: b.r - b.l + 2 * pad, height: b.b - b.t + 2 * pad, rx: 10 * k })); });
      }
      requestAnimationFrame(follow);
    })();
    requestAnimationFrame(function () { if (dimFor === i) dimEl.style.opacity = 1; });
    clearTimeout(dimTimer);
    dimTimer = setTimeout(function () { if (dimFor !== i) return; dimEl.style.opacity = 0; setTimeout(function () { if (dimFor === i) dimFor = -1; }, 500); }, 2500);
  }
  function bringIntoView(i, then, tapped) {
    if (!phone()) { undim(); return frameIt(i, function () { then(); if (openIdx === i) dimAround(i); }, tapped); }
    var s = tour.spots[i], p = point(s);
    if (!p) return then();
    var k = scaleK(), top = Math.max(innerHeight * 0.05, headerBottom() + 16 * k);
    var bot = innerHeight - (phone() ? (card ? card.offsetHeight * k : 170 * k) + 24 * k : 24 * k);
    var S = subjectBox(s), avail = bot - top, want;
    if (S && S.b - S.t <= avail - 24 * k) {
      if (tapped && S.t >= top && S.b <= bot) return then();
      // Its top a little under the header: half the room it leaves, between 32 and 140 px, so what leads into it shows too.
      want = top + Math.min(Math.max(32 * k, (avail - (S.b - S.t)) / 2), 140 * k) + (p.y - S.t);
    } else {
      if (tapped && p.y > top + 24 * k && p.y < bot - 40 * k) return then();
      var above = S ? Math.max(0, p.y - S.t) : 0;
      want = Math.max(top + 24 * k, Math.min(top + 24 * k + above, Math.max(innerHeight * 0.33, top + 40 * k)));
    }
    if (Math.abs(p.y - want) < 24 * k) return then();
    scrollTo({ top: scrollY + p.y - want, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(then, reduce ? 50 : 550);
  }

  // Group headings in capitals, roles with initial capitals (Jeremy, 2026-12-01).
  // Talent in two groups (2026-11-18): people (individuals, agencies) and tools (type 'tool'). Older entries are people.
  // Headings only when both groups have entries. Shown in the panel's Talent tab and on the tour's last card.
  function seeLabel() { var g = talentGroups(); return g[0][1].length ? 'See the Team' : g[1][1].length ? 'See the Tools' : ''; }
  function talentGroups() {
    var c = tour.credits || [];
    return [['Team', c.filter(function (x) { return x.type !== 'tool'; })], ['Tools', c.filter(function (x) { return x.type === 'tool'; })]];
  }
  function talentInto(body) {
    var groups = talentGroups(), both = groups[0][1].length && groups[1][1].length;
    groups.forEach(function (g) {
      if (!g[1].length) return;
      if (both) body.appendChild(el('p', 'pt-group', g[0]));
      var dl = el('dl', 'pt-credits');
      g[1].forEach(function (c) {
        var d = el('div'); d.appendChild(el('dt', '', c.role));
        var dd = el('dd');
        if (c.url) { var a = el('a', '', c.name + ' \u2197'); a.href = c.url; a.target = '_blank'; a.rel = 'noopener'; dd.appendChild(a); }
        else dd.textContent = c.name;
        d.appendChild(dd); dl.appendChild(d);
      });
      body.appendChild(dl);
    });
  }
  // After the last pinned stop, a last card shows the Talent and Tools behind the site, when there are any (Jeremy,
  // 2026-12-01; it replaces a "See Talent" button). It belongs to no pin, so it sits where an unpinned card does; a long
  // list scrolls inside it.
  var atEnd = false;
  // Next on the last stop opens the panel on its Talent tab, the one the bottom-left button opens (Jeremy, 2026-12-02);
  // the centred card (openEnd) is kept only for pages with no panel.
  function toTalent() { if (openPanel) openPanel('credits'); else openEnd(); }
  function openEnd() {
    var groups = talentGroups(), people = groups[0][1].length, tools = groups[1][1].length;
    showCard(-1, function (c) {
      c.classList.add('pt-end');
      c.appendChild(el('p', 'pt-title', people && tools ? 'Team & Tools' : people ? 'Team' : 'Tools'));
      var list = el('div', 'pt-endlist'); talentInto(list); c.appendChild(list);
      var row = el('div', 'pt-row');
      row.appendChild(el('span', 'pt-grow'));
      if (tour.spots.length) row.appendChild(btn('Back', '', function () { open(tour.spots.length - 1); }));
      row.appendChild(btn('Done', 'pt-primary', close));
      c.appendChild(row);
    });
    atEnd = true;
  }
  // early: the card shows at once, and the page is moved to frame the stop only when frame() is called (arriving
  // from another page, where the page has to finish loading first). The card's place doesn't depend on the page.
  function open(i, tapped, quiet, early) {
    if (!onHere(tour.spots[i])) return goTo(pageOf(tour.spots[i]), 'pt-stop=' + encodeURIComponent(tour.spots[i].id));
    layer.classList.add('pt-quiet'); // stop pulsing once someone has found the notes
    var show = function () {
      var s = tour.spots[i], n = tour.spots.length;
      showCard(i, function (c) {
        c.classList.add('pt-stop'); // no ring around a new note: it always opens in the same place (Jeremy, 2026-12-29)
        c.setAttribute('aria-label', 'Tour stop ' + (i + 1) + ' of ' + n);
        // The stop's number sits in the title, like its pin, in place of an "N of M" counter (Jeremy, 2026-12-24).
        var ttl = c.appendChild(el('p', 'pt-title pt-ttl-n')); ttl.appendChild(el('span', 'pt-num', String(i + 1))); ttl.appendChild(el('span', '', s.title));
        var body = s.body ? c.appendChild(el('p', 'pt-body', s.body)) : null;
        // Two lines of the note show at first; Read more opens the rest, and the note finds room for its new size.
        var more = btn('Read more', 'pt-link pt-more', function () { c.classList.add('pt-full'); c._rel = null; placeCard(); });
        more.className = 'pt-link pt-more';
        // The last stop carries the designer's one button, which opens their link in a new tab (Jeremy, 2026-12-03).
        // Read more then sits under the note, above the button, since it belongs to the note (Jeremy, 2026-12-18).
        var cta = null;
        if (i === n - 1 && tour.cta && /^https?:\/\//i.test(tour.cta.url || '')) {
          more.className += ' pt-more-solo'; c.appendChild(more);
          cta = el('a', 'pt-cta'); cta.appendChild(el('span', '', tour.cta.label || 'Get in touch'));
          cta.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5"/></svg>');
          cta.href = tour.cta.url; cta.target = '_blank'; cta.rel = 'noopener noreferrer';
          c.appendChild(cta);
        }
        var foot = el('div', 'pt-foot');
        if (!more.parentNode) foot.appendChild(more);
        var nav = el('span', 'pt-nav');
        function link(text, fn, cls) { var b = btn(text, '', fn); b.className = 'pt-link' + (cls ? ' ' + cls : ''); return b; }
        if (i > 0) nav.appendChild(link('\u2190 Back', function () { open(i - 1, false, true); }));
        // The last stop leads on to the Team when there is any; otherwise it closes. Across pages: Next names the page
        // it goes to, and the last stop away from home leads back home.
        var away = multi && i < n - 1 && !onHere(tour.spots[i + 1]), last = multi && i === n - 1 && base.here !== homeId;
        // The final stop leads on to the people and tools behind the site when there are any, on whichever page it is
        // ("See the Team", Jeremy, 2026-12-29; "See the Tools" when only tools are listed); otherwise back home.
        var see = i === n - 1 ? seeLabel() : '';
        if (see) nav.appendChild(link(see + ' \u2192', toTalent, 'pt-next'));
        else if (last) nav.appendChild(link('Back to home \u2192', function () { goTo(homeId, 'pt-end'); }, 'pt-next'));
        else if (i < n - 1) nav.appendChild(link((away ? 'Next: ' + pageName(pageOf(tour.spots[i + 1])) + ' page' : 'Next') + ' \u2192', function () { open(i + 1, false, true); }, 'pt-next'));
        else if ((tour.credits || []).length) nav.appendChild(link('Team \u2192', toTalent, 'pt-next'));
        else nav.appendChild(link('Done', close, 'pt-next'));
        foot.appendChild(nav);
        if (phone()) c.appendChild(foot);
        else {
          // On a computer the note and the Tour controls are one card (Jeremy, 2026-12-24, the framing mock-up):
          // the title and note, then ← N of M → ✕ along its foot. Read more stays with the note, above the button.
          if (!more.parentNode || more.parentNode === foot) { more.className += ' pt-more-solo'; if (cta && cta.parentNode) c.insertBefore(more, cta); else c.appendChild(more); }
          var nextFn = see ? toTalent : last ? function () { goTo(homeId, 'pt-end'); } : i < n - 1 ? function () { open(i + 1, false, true); } : (tour.credits || []).length ? toTalent : null;
          var bar = el('div', 'pt-cbar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Tour controls');
          function cb(text, label, fn) { var b = btn(text, '', fn || function () {}); b.className = 'pt-cb'; b.setAttribute('aria-label', label); if (!fn) b.disabled = true; return b; }
          bar.appendChild(cb('\u2190', 'Back', i > 0 ? function () { open(i - 1, false, true); } : null));
          bar.appendChild(el('span', 'pt-count'));
          // When Next leaves this page, say where it goes, so the visitor isn't surprised by a new page.
          var goes = see || (last ? 'Back to home' : i < n - 1 && away ? 'Next: ' + pageName(pageOf(tour.spots[i + 1])) + ' page' : '');
          var nb = bar.appendChild(cb(goes ? goes + ' \u2192' : '\u2192', goes || (i < n - 1 ? 'Next' : 'Team'), nextFn)); nb.classList.add('pt-next'); if (goes) nb.classList.add('pt-cb-wide');
          bar.appendChild(cb('\u2715', 'End tour', close)).classList.add('pt-cx');
          c.appendChild(bar);
        }
        c._after = function () { if (!body || body.scrollHeight <= body.clientHeight + 1) c.classList.add('pt-fits'); };
      });
    };
    if (!early) return bringIntoView(i, show, tapped);
    show();
    return function frame() { if (openIdx === i) bringIntoView(i, function () { if (openIdx === i && card) placeCard(); }); };
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
    // On the Tour tab (its intro and list of stops), the right arrow starts the Tour (Jeremy, 2026-12-28).
    if (!editing && openIdx < 0 && panel && panel._tab === 'tour' && e.key === 'ArrowRight' && tour.spots.length) open(0);
    else if (!editing && openIdx >= 0 && e.key === 'ArrowRight') { if (openIdx < tour.spots.length - 1) open(openIdx + 1, false, true); else if ((tour.credits || []).length) toTalent(); }
    else if (!editing && openIdx >= 0 && e.key === 'ArrowLeft' && openIdx > 0) open(openIdx - 1, false, true);
    else if (!editing && card && atEnd && e.key === 'ArrowLeft' && tour.spots.length) open(tour.spots.length - 1);
  });

  // Launcher pill for viewers.
  var pill = null;
  if (!editing) {
    pill = el('button', 'pt-pill pt-pill-glow'); pill.type = 'button';
    var ctl = el('div', 'pt-pill pt-ctl'); ctl.setAttribute('role', 'group'); ctl.setAttribute('aria-label', 'Tour controls'); ctl.style.display = 'none';
    ctl.onclick = function (e) { e.stopPropagation(); };
    pill.update = function () {
      var n = tour.spots.length, c = (tour.credits || []).length;
      var on = openIdx >= 0 && !hidden && !phone() && !panel && n;
      // On a computer the controls live inside the open stop's note (pt-cbar), so the separate bar stays hidden.
      ctl.style.display = 'none';
      pill.style.display = !on && (n || c) ? '' : 'none';
      pill.innerHTML = '';
      pill.appendChild(el('i'));
      // One label, so it reads as one button that opens the panel (user testing, 2026-11-12).
      // Option A (Jeremy, 2026-12-05): with a Tour, the button invites the visitor in and says how long it takes; the
      // Talent tab is still in the panel it opens. On a phone the time is left out to keep it short.
      if (hidden) pill.appendChild(document.createTextNode('Show tour'));
      else if (n) {
        var w = el('span'), b = el('span'); b.style.fontWeight = '600'; b.textContent = 'Take the design tour'; w.appendChild(b); pill.appendChild(w);
        w.appendChild(el('span', 'pt-meta', ' \u00b7 ' + n + (n === 1 ? ' stop' : ' stops') + (phone() ? '' : ' \u00b7 ' + Math.max(1, Math.round(n / 4)) + ' min')));
      } else pill.appendChild(document.createTextNode('Team'));
      pill.classList.toggle('pt-pill-big', !!n && !hidden && !phone());
      pill.setAttribute('aria-expanded', panel ? 'true' : 'false');
      pill.classList.toggle('pt-pill-off', hidden);
    };
    pill.onclick = function (e) {
      e.stopPropagation();
      if (hidden) { hidden = false; layer.classList.remove('pt-hidden'); pill.update(); return; }
      if (panel) { closePanel(); pill.update(); return; }
      openPanel(tour.spots.length ? 'tour' : 'credits');
    };
    pill.oncontextmenu = function (e) { e.preventDefault(); hidden = true; close(); layer.classList.add('pt-hidden'); pill.update(); };
    layer.appendChild(pill); layer.appendChild(ctl);
    var controls = function (i, n) {
      ctl.innerHTML = '';
      function cb(text, label, fn, off) { var b = el('button', 'pt-cb', text); b.type = 'button'; b.setAttribute('aria-label', label); if (off) b.disabled = true; else b.onclick = function (e) { e.stopPropagation(); fn(); }; return b; }
      var last = i === n - 1, team = (tour.credits || []).length;
      ctl.appendChild(cb('\u2190', 'Back', function () { open(i - 1); }, i === 0));
      var t = el('span', 'pt-ct'), b = el('b', '', tour.spots[i].title || ''); b.style.fontWeight = '600';
      t.appendChild(b); t.appendChild(el('span', 'pt-meta', (b.textContent ? ' \u00b7 ' : '') + (i + 1) + ' of ' + n)); ctl.appendChild(t);
      ctl.appendChild(cb('\u2192', last ? (team ? 'Team' : 'Next') : 'Next', function () { if (!last) open(i + 1); else toTalent(); }, last && !team));
      ctl.appendChild(el('span', 'pt-csep'));
      ctl.appendChild(cb('\u2715', 'End tour', function () { close(); }, false)).classList.add('pt-cx');
    };

    // One pill, two tabs: the tour's stop list, and the people who made the site.
    var openPanel = function (tab) {
      close();
      panel = el('div', 'pt-panel' + (phone() ? ' pt-sheet' : '')); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Tour and Team');
      var tabs = el('div', 'pt-tabs'); tabs.setAttribute('role', 'tablist');
      var body = el('div');
      var names = [];
      if (tour.spots.length) names.push(['tour', 'Tour']);
      if ((tour.credits || []).length) names.push(['credits', 'Team']);
      names.forEach(function (t) {
        var b = btn(t[1], '', function () { show(t[0]); }); b.className = 'pt-tab'; b.setAttribute('role', 'tab'); b.dataset.tab = t[0]; tabs.appendChild(b);
      });
      function show(which) {
        panel._tab = which;
        [].forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', b.dataset.tab === which ? 'true' : 'false'); });
        body.innerHTML = '';
        if (which === 'tour') {
          // The intro card (AI-written Tour, 2026-12-07): the project's challenge and goals, read before the stops.
          // With an intro, the card has no list of stops: visitors follow the Tour as it was laid out, and the card stays
          // small (Jeremy, 2026-12-29). Without one, the list is what the tab shows.
          var hasIntro = !!(tour.intro && (tour.intro.title || tour.intro.body));
          if (hasIntro) {
            var intro = el('div', 'pt-intro pt-intro-only');
            if (tour.intro.title) intro.appendChild(el('p', 'pt-title', tour.intro.title));
            if (tour.intro.body) intro.appendChild(el('p', 'pt-body', tour.intro.body));
            body.appendChild(intro);
          }
          if (!hasIntro) {
            var ol = el('ol', 'pt-stops');
            tour.spots.forEach(function (s, i) {
              var li = el('li'), b = btn('', '', function () { open(i); });
              b.className = ''; b.appendChild(el('span', 'pt-num', String(i + 1))); b.appendChild(el('span', '', s.title));
              li.appendChild(b); ol.appendChild(li);
            });
            body.appendChild(ol);
          }
          var row = el('div', 'pt-row'); row.appendChild(el('span', 'pt-grow'));
          row.appendChild(btn('Start tour', 'pt-primary', function () { open(0); }));
          body.appendChild(row);
        } else {
          talentInto(body);
        }
      }
      panel.appendChild(tabs); panel.appendChild(body);
      var x = xBtn(closePanel); x.setAttribute('aria-label', 'Close'); x.onclick = function (e) { e.stopPropagation(); closePanel(); pill.update(); };
      panel.appendChild(x);
      layer.appendChild(panel);
      show(names.some(function (t) { return t[0] === tab; }) ? tab : names[0][0]);
      pill.update();
      requestAnimationFrame(function () { panel && panel.classList.add('pt-show'); });
    };
    // A click anywhere outside an open tour stop closes it, and does only that: it doesn't also follow a link or press
    // a button on the page underneath (Jeremy, 2026-11-30).
    window.addEventListener('click', function (e) {
      if (!card || layer.contains(e.target)) return;
      e.preventDefault(); e.stopImmediatePropagation(); close();
    }, true);
    // Talent links are real links out. Keep the copy's "this is a preview" guard from swallowing them.
    window.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('.pt-layer a[href]');
      if (a) e.stopImmediatePropagation();
    }, true);

  }

  order(); render(); fit();
  // A visitor who closed the Tour and then went on to another page of the Preserve finds it still closed there, even
  // when the owner has it start open (Jeremy, 2026-12-29: it opened again on every page). As a page is left, whether
  // the Tour was shut is kept for this tab; a page left with the Tour open (or mid-Tour) lets the next one open it.
  var SHUT = 'preserve-tour-shut:' + base.site, tab = null;
  try { tab = window.sessionStorage; tab.getItem(SHUT); } catch (e) { tab = null; }
  function shutBefore() { return !!tab && tab.getItem(SHUT) === '1'; }
  // Only a Tour the visitor saw and closed counts as shut. One never opened here (a phone layout that doesn't start
  // open, or an embed that swaps layouts as its window is resized) leaves the last answer as it was.
  addEventListener('pagehide', function () { try { if (!tab) return; if (panel || card || hiddenAs) tab.setItem(SHUT, '0'); else if (wasOpen) tab.setItem(SHUT, '1'); } catch (e) {} });
  // The panel starts as the button (Jeremy, 2026-12-05: open felt too prominent) unless the owner switched it on for
  // this view: the full-page link (link), the Desktop embed (desktop) or the Phone embed (phone). A page in a frame is
  // an embed, and its layout says which one. On a phone it always starts closed: open, it covers much of the screen.
  var onPhone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 768;
  if (pill && !onPhone && !layer.classList.contains('pt-small') && (tour.spots.length || (tour.credits || []).length)) {
    var framed = true; try { framed = window.top !== window; } catch (e) {}
    var view = framed ? (phone() ? 'phone' : 'desktop') : 'link';
    if ((tour.start || {})[view] === true && !shutBefore()) openPanel(tour.spots.length ? 'tour' : 'credits');
  }
  addEventListener('load', function () { reorder(); setTimeout(reorder, 1500); });
  // Arriving from another page of the Tour: open the stop it was going to, or (#pt-end) finish where it began.
  if (multi) {
    var arrived = /^#pt-(stop=(.+)|end)$/.exec(location.hash);
    if (arrived) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      // The card opens straight away, so the visitor never sees the Tour closed between pages (Jeremy, 2026-12-28:
      // it flashed closed); only moving the page to its stop waits for the page to finish loading.
      var later = null;
      if (arrived[1] === 'end') { scrollTo(0, 0); if ((tour.credits || []).length) toTalent(); }
      else {
        var at = -1; tour.spots.forEach(function (s, i) { if (s.id === decodeURIComponent(arrived[2])) at = i; });
        if (at >= 0 && onHere(tour.spots[at])) later = open(at, false, true, true);
      }
      if (later) { if (document.readyState === 'complete') setTimeout(later, 600); else addEventListener('load', function () { setTimeout(later, 600); }); }
    }
  }
  if (!editing) return;

  // ---------- Editor ----------
  function save() { try { store && store.setItem(KEY, JSON.stringify(tour)); } catch (e) {} }
  function anchorAt(x, y) {
    layer.style.display = 'none';
    var hit = document.elementFromPoint(x, y);
    layer.style.display = '';
    if (!hit) return null;
    var a = hit.closest('[id^="block-"]') || hit.closest('[data-section-id]') || hit.closest('[id]');
    if (!a) return null;
    var sel = a.id ? '#' + CSS.escape(a.id) : '[data-section-id="' + a.getAttribute('data-section-id') + '"]';
    var r = a.getBoundingClientRect();
    return { sel: sel, x: +((x - r.left) / r.width).toFixed(4), y: +((y - r.top) / r.height).toFixed(4) };
  }
  function dragable(d, i) {
    d.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var sx = e.clientX, sy = e.clientY; d._dragged = false; d.setPointerCapture(e.pointerId);
      function mv(ev) {
        if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) d._dragged = true;
        if (d._dragged) d.style.transform = 'translate(' + ev.clientX + 'px,' + ev.clientY + 'px)';
      }
      function up(ev) {
        d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up);
        if (d._dragged) {
          var a = anchorAt(ev.clientX, ev.clientY);
          if (a) { Object.assign(tour.spots[i], a); save(); }
          place(); setTimeout(function () { d._dragged = false; }, 0);
        }
      }
      d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up);
    });
  }
  function editSpot(i, isNew) {
    var s = tour.spots[i];
    showCard(i, function (c) {
      c.appendChild(el('p', 'pt-step', isNew ? 'New hotspot' : 'Hotspot ' + (i + 1)));
      var t = el('input'); t.placeholder = 'Title, e.g. "Layered hero"'; t.value = s.title || '';
      var b = el('textarea'); b.placeholder = 'What should a visitor notice here?'; b.value = s.body || '';
      c.appendChild(t); c.appendChild(b);
      var row = el('div', 'pt-row');
      row.appendChild(btn('Delete', '', function () { tour.spots.splice(i, 1); save(); close(); render(); }));
      if (i > 0) row.appendChild(btn('↑', '', function () { tour.spots.splice(i - 1, 0, tour.spots.splice(i, 1)[0]); save(); close(); render(); }));
      row.appendChild(el('span', 'pt-grow'));
      row.appendChild(btn('Save', 'pt-primary', function () { s.title = t.value.trim() || 'Untitled'; s.body = b.value.trim(); save(); close(); render(); }));
      c.appendChild(row);
      setTimeout(function () { t.focus(); }, 30);
    });
  }

  function editCredits() {
    showCard(-1, function (c) {
      c.appendChild(el('p', 'pt-step', 'Team'));
      c.appendChild(el('p', 'pt-body', 'Who else worked on this site? Visitors see these under Team.'));
      var list = el('div'); c.appendChild(list);
      function addRow(v) {
        v = v || {};
        var r = el('div', 'pt-crow');
        [['role', 'Role'], ['name', 'Name'], ['url', 'Link (optional)']].forEach(function (f) { var i = el('input'); i.placeholder = f[1]; i.value = v[f[0]] || ''; i.dataset.f = f[0]; r.appendChild(i); });
        var x = el('button', '', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove'); x.onclick = function (e) { e.stopPropagation(); r.remove(); };
        r.appendChild(x); list.appendChild(r);
      }
      (tour.credits || []).forEach(addRow);
      if (!(tour.credits || []).length) addRow();
      var row = el('div', 'pt-row');
      row.appendChild(btn('+ Add person', '', function () { addRow(); }));
      row.appendChild(el('span', 'pt-grow'));
      row.appendChild(btn('Save', 'pt-primary', function () {
        tour.credits = [].map.call(list.children, function (r) {
          var o = {}; [].forEach.call(r.querySelectorAll('input'), function (i) { o[i.dataset.f] = i.value.trim(); });
          if (o.url && !/^https?:\/\//i.test(o.url)) o.url = 'https://' + o.url;
          if (!o.url) delete o.url;
          return o;
        }).filter(function (o) { return o.name; });
        save(); close(); flash('Team saved');
      }));
      c.appendChild(row);
      c.style.width = '440px';
    });
  }

  var adding = false, hint = null;
  var bar = el('div', 'pt-bar');
  bar.appendChild(el('b', '', 'Tour editor'));
  var addBtn = btn('+ Add hotspot', '', function () { setAdding(!adding); });
  bar.appendChild(addBtn);
  var phoneBtn = btn('Phone preview', '', togglePhone);
  if (innerWidth >= 900) bar.appendChild(phoneBtn);
  bar.appendChild(btn('Preview as visitor', '', function () { location.href = location.pathname; }));
  bar.appendChild(btn('Team', '', editCredits));
  bar.appendChild(btn('Copy tour data', '', function () {
    var json = JSON.stringify(tour, null, 2);
    (navigator.clipboard ? navigator.clipboard.writeText(json) : Promise.reject()).then(function () { flash('Copied'); }, function () { prompt('Tour data', json); });
  }));
  bar.appendChild(btn('Reset to sample', '', function () { if (confirm('Discard your edits and restore the sample tour?')) { try { store.removeItem(KEY); } catch (e) {} tour = JSON.parse(dataEl.textContent); close(); render(); } }));
  layer.appendChild(bar);
  function flash(text) { var h = el('div', 'pt-hint', text); layer.appendChild(h); setTimeout(function () { h.remove(); }, 1400); }
  function setAdding(on) {
    adding = on; addBtn.classList.toggle('pt-act', on);
    document.documentElement.classList.toggle('pt-adding', on);
    if (on && !hint) { hint = el('div', 'pt-hint', 'Click anywhere on the page to drop a hotspot'); layer.appendChild(hint); }
    if (!on && hint) { hint.remove(); hint = null; }
  }
  // Runs before the copy's own capture listeners, so placing a hotspot never follows a link.
  window.addEventListener('click', function (e) {
    if (layer.contains(e.target)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!adding) { close(); return; }
    var a = anchorAt(e.clientX, e.clientY); if (!a) return;
    a.id = 's' + Date.now().toString(36); a.title = ''; a.body = '';
    tour.spots.push(a); setAdding(false); save(); render(); editSpot(tour.spots.length - 1, true);
  }, true);

  var phoneFrame = null;
  function togglePhone() {
    if (phoneFrame) { phoneFrame.remove(); phoneFrame = null; phoneBtn.classList.remove('pt-act'); return; }
    phoneFrame = el('div', 'pt-phone');
    var f = document.createElement('iframe'); f.src = location.pathname.replace(/[^/]*$/, 'mobile'); f.title = 'Phone layout preview';
    phoneFrame.appendChild(f); layer.appendChild(phoneFrame); phoneBtn.classList.add('pt-act');
  }
})();
