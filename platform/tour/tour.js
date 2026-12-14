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
    '.pt-layer{position:fixed;inset:0;pointer-events:none;z-index:2147483600;font:400 15px/1.45 "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif}',
    '.pt-dot{position:absolute;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2px solid #fff;background:#1d1a24;color:#fff;font:600 12px/22px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;cursor:pointer;pointer-events:auto;box-shadow:0 2px 10px rgba(0,0,0,.35);padding:0;transition:opacity .2s}',
    '.pt-dot::after{content:"";position:absolute;inset:-2px;border-radius:50%;border:2px solid #1d1a24;animation:pt-pulse 2s ease-out infinite;pointer-events:none}',
    '.pt-dot.pt-on{background:#fff;color:#1d1a24;border-color:#1d1a24}',
    // On a dark part of the page the dot turns white (user testing, 2026-11-12), and dark again when open.
    '.pt-dot.pt-light{background:#fff;color:#1d1a24;border-color:#1d1a24}',
    '.pt-dot.pt-light::after{border-color:#fff}',
    '.pt-dot.pt-light.pt-on{background:#1d1a24;color:#fff;border-color:#fff}',
    '.pt-dot.pt-on::after,.pt-quiet .pt-dot::after{animation:none;opacity:0}',
    '@keyframes pt-pulse{0%{transform:scale(1);opacity:.7}80%,100%{transform:scale(2.2);opacity:0}}',
    '@media (prefers-reduced-motion:reduce){.pt-dot::after{animation:none;opacity:0}}',
    '.pt-hidden .pt-dot{opacity:0;pointer-events:none}',
    '.pt-small .pt-dot,.pt-small .pt-pill,.pt-small .pt-card{display:none!important}',
    '.pt-menu .pt-dot,.pt-menu .pt-pill,.pt-menu .pt-card,.pt-menu .pt-panel{visibility:hidden!important}',
    '.pt-card{position:absolute;left:0;top:0;width:290px;max-width:calc(100vw - 24px);box-sizing:border-box;background:#fff;color:#1d1a24;border-radius:12px;box-shadow:0 1px 2px rgba(29,26,36,.06),0 12px 36px rgba(29,26,36,.18);padding:16px 16px 12px;pointer-events:auto;opacity:0;transform:translateY(6px);transition:opacity .18s,transform .18s}',
    '.pt-card.pt-show{opacity:1;transform:none}',
    '.pt-page{margin-left:auto;padding-left:8px;font-size:12px;color:#6c6878;white-space:nowrap}',
    '.pt-endlist{max-height:calc(100vh / var(--preserve-k, 1) - 300px);min-height:120px;overflow:auto;margin:0 -4px 12px;padding:0 4px;overscroll-behavior:contain}',
    '.pt-sheet .pt-endlist{max-height:calc(70vh / var(--preserve-k, 1) - 140px)}',
    '.pt-end .pt-group:first-child{margin-top:4px}',
    '.pt-end .pt-title{margin-right:24px}',
    '.pt-card.pt-sheet{left:8px!important;right:8px;top:auto!important;bottom:8px;width:auto;max-width:none;position:fixed}',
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
    '.pt-pill{position:fixed;left:12px;bottom:12px;pointer-events:auto;display:flex;align-items:center;gap:8px;background:#1d1a24;color:#fff;border:0;border-radius:999px;padding:9px 16px 9px 12px;font:500 14px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25);cursor:pointer}',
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
    '.pt-panel{position:fixed;left:12px;bottom:62px;width:320px;max-width:calc(100vw - 24px);max-height:calc(100vh - 86px);overflow:auto;box-sizing:border-box;background:#fff;color:#1d1a24;border-radius:12px;box-shadow:0 1px 2px rgba(29,26,36,.06),0 12px 36px rgba(29,26,36,.18);padding:6px 16px 14px;pointer-events:auto;opacity:0;transform:translateY(8px);transition:opacity .18s,transform .18s}',
    '.pt-panel.pt-show{opacity:1;transform:none}',
    '.pt-panel.pt-sheet{left:8px;right:8px;bottom:8px;width:auto;max-width:none;max-height:70vh;border-radius:14px}',
    '.pt-small .pt-panel{display:none!important}',
    '.pt-tabs{display:flex;gap:4px;border-bottom:1px solid #e7e5ec;margin:0 -16px 10px;padding:0 44px 0 12px}',
    '.pt-tab{flex:0 0 auto;border:0;background:none;font:500 14px "Preserve Inter",system-ui,-apple-system,"Segoe UI",sans-serif;color:#6c6878;padding:12px 8px 10px;border-bottom:2px solid transparent;cursor:pointer;margin-bottom:-1px}',
    '.pt-tab[aria-selected=true]{color:#1d1a24;border-bottom-color:#1d1a24}',
    '.pt-intro{margin:0 0 10px;padding:0 4px 12px;border-bottom:1px solid #ecebf0}.pt-intro .pt-title{margin-right:0}.pt-intro .pt-body{margin:0;max-height:40vh;overflow:auto}',
    '.pt-stops{list-style:none;margin:0 0 12px;padding:0}',
    '.pt-stops button{display:flex;gap:10px;align-items:center;width:100%;text-align:left;border:0;background:none;font:inherit;color:#1d1a24;padding:8px 4px;border-radius:8px;cursor:pointer}',
    '.pt-stops button:hover{background:#f2f1f5}',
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
  function point(s) {
    var t = target(s); if (!t) return null;
    var r = t.getBoundingClientRect(); if (!r.width && !r.height) return null;
    var a = spot(s);
    return { x: r.left + a.x * r.width, y: r.top + a.y * r.height };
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
      d.style.visibility = (p.y < -20 || p.y > innerHeight + 20 || covered(s, p)) ? 'hidden' : '';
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
    var small = innerWidth / k < 300 || innerHeight / k < 420;
    layer.classList.toggle('pt-small', small); if (small) close();
  }
  addEventListener('resize', function () { fit(); schedule(); });
  addEventListener('message', function (e) { if (e.data && e.data.type === 'preserve-scale') setTimeout(function () { fit(); schedule(); }, 0); });
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(document.body);
  setInterval(schedule, 400); // follows reveal animations and late images

  function placeCard() {
    if (phone()) { card.classList.add('pt-sheet'); return; }
    card.classList.remove('pt-sheet');
    if (openIdx < 0) { var ks = scaleK(); card.style.left = Math.max(12 * ks, (innerWidth - card.offsetWidth * ks) / 2) + 'px'; card.style.top = Math.min(110, innerHeight / 8) * ks + 'px'; return; }
    var p = point(tour.spots[openIdx]); if (!p) return;
    // In an embed the card and pins are grown back by k (see fit), so the card's size and its gap from the pin are too.
    var k = scaleK(), w = card.offsetWidth * k, h = card.offsetHeight * k, m = 12 * k;
    var x = p.x + 22 * k, y = p.y - 20 * k;
    if (x + w > innerWidth - m) x = p.x - 22 * k - w;
    if (x < m) x = Math.min(Math.max(m, p.x - w / 2), innerWidth - w - m);
    // Kept on screen only while its pin is: once the pin scrolls away the card goes with it, never stuck to an edge
    // (Jeremy, 2026-11-30).
    if (p.y >= 0 && p.y <= innerHeight) {
      if (y + h > innerHeight - m) y = innerHeight - h - m;
      if (y < m) y = m;
    }
    card.style.transform = ''; card.style.left = x + 'px'; card.style.top = y + 'px';
  }

  var panel = null;
  function closePanel() { if (panel) { panel.remove(); panel = null; } }
  function close() {
    closePanel();
    if (card) { card.remove(); card = null; }
    if (openIdx >= 0 && dots[openIdx]) dots[openIdx].classList.remove('pt-on');
    openIdx = -1; atEnd = false;
  }
  function showCard(i, build) {
    close(); openIdx = i; if (pill) pill.update();
    if (dots[i]) dots[i].classList.add('pt-on');
    card = el('div', 'pt-card'); card.setAttribute('role', 'dialog');
    build(card);
    card.appendChild(xBtn(close)).setAttribute('aria-label', 'Close');
    card.querySelector('.pt-x').className = 'pt-x';
    layer.appendChild(card);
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
  function bringIntoView(i, then, tapped) {
    var p = point(tour.spots[i]);
    if (!p) return then();
    if (tapped && p.y > 80 && p.y < innerHeight - (phone() ? 260 : 120)) return then();
    var k = scaleK();
    var gap = Math.max(innerHeight * 0.12, headerBottom() + 20 * k);
    var want = gap + 20 * k; // the pin sits 20 below the top of its card (see placeCard)
    if (Math.abs(p.y - want) < 24 * k) return then();
    scrollTo({ top: scrollY + p.y - want, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(then, reduce ? 50 : 550);
  }
  // Group headings in capitals, roles with initial capitals (Jeremy, 2026-12-01).
  // Talent in two groups (2026-11-18): people (individuals, agencies) and tools (type 'tool'). Older entries are people.
  // Headings only when both groups have entries. Shown in the panel's Talent tab and on the tour's last card.
  function talentGroups() {
    var c = tour.credits || [];
    return [['Team Members', c.filter(function (x) { return x.type !== 'tool'; })], ['Tools', c.filter(function (x) { return x.type === 'tool'; })]];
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
      c.appendChild(el('p', 'pt-title', people && tools ? 'Team Members & Tools' : people ? 'Team Members' : 'Tools'));
      var list = el('div', 'pt-endlist'); talentInto(list); c.appendChild(list);
      var row = el('div', 'pt-row');
      row.appendChild(el('span', 'pt-grow'));
      if (tour.spots.length) row.appendChild(btn('Back', '', function () { open(tour.spots.length - 1); }));
      row.appendChild(btn('Done', 'pt-primary', close));
      c.appendChild(row);
    });
    atEnd = true;
  }
  function open(i, tapped) {
    if (!onHere(tour.spots[i])) return goTo(pageOf(tour.spots[i]), 'pt-stop=' + encodeURIComponent(tour.spots[i].id));
    layer.classList.add('pt-quiet'); // stop pulsing once someone has found the notes
    bringIntoView(i, function () {
      var s = tour.spots[i], n = tour.spots.length;
      showCard(i, function (c) {
        c.appendChild(el('p', 'pt-step', 'Tour stop ' + (i + 1) + ' of ' + n));
        c.appendChild(el('p', 'pt-title', s.title));
        if (s.body) c.appendChild(el('p', 'pt-body', s.body));
        // The last stop carries the designer's one button, which opens their link in a new tab (Jeremy, 2026-12-03).
        if (i === n - 1 && tour.cta && /^https?:\/\//i.test(tour.cta.url || '')) {
          var cta = el('a', 'pt-cta'); cta.appendChild(el('span', '', tour.cta.label || 'Get in touch'));
          cta.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5"/></svg>');
          cta.href = tour.cta.url; cta.target = '_blank'; cta.rel = 'noopener noreferrer';
          c.appendChild(cta);
        }
        var row = el('div', 'pt-row');
        row.appendChild(el('span', 'pt-grow'));
        if (i > 0) row.appendChild(btn('Back', '', function () { open(i - 1); }));
        // The last stop leads on to the Talent and Tools card when there is any Talent; otherwise it closes.
        // Across pages: Next names the page it goes to, and the last stop away from home leads back home.
        var away = multi && i < n - 1 && !onHere(tour.spots[i + 1]), last = multi && i === n - 1 && base.here !== homeId;
        if (last) row.appendChild(btn('Back to home', 'pt-primary', function () { goTo(homeId, 'pt-end'); }));
        else row.appendChild(i < n - 1 || (tour.credits || []).length ? btn(away ? 'Next: ' + pageName(pageOf(tour.spots[i + 1])) + ' page' : 'Next', 'pt-primary', function () { i < n - 1 ? open(i + 1) : toTalent(); }) : btn('Done', 'pt-primary', close));
        c.appendChild(row);
      });
    }, tapped);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
    if (!editing && openIdx >= 0 && e.key === 'ArrowRight') { if (openIdx < tour.spots.length - 1) open(openIdx + 1); else if ((tour.credits || []).length) toTalent(); }
    else if (!editing && openIdx >= 0 && e.key === 'ArrowLeft' && openIdx > 0) open(openIdx - 1);
    else if (!editing && card && atEnd && e.key === 'ArrowLeft' && tour.spots.length) open(tour.spots.length - 1);
  });

  // Launcher pill for viewers.
  var pill = null;
  if (!editing) {
    pill = el('button', 'pt-pill pt-pill-glow'); pill.type = 'button';
    pill.update = function () {
      var n = tour.spots.length, c = (tour.credits || []).length;
      pill.style.display = n || c ? '' : 'none';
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
    layer.appendChild(pill);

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
        [].forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', b.dataset.tab === which ? 'true' : 'false'); });
        body.innerHTML = '';
        if (which === 'tour') {
          // The intro card (AI-written Tour, 2026-12-07): the project's challenge and goals, read before the stops.
          if (tour.intro && (tour.intro.title || tour.intro.body)) {
            var intro = el('div', 'pt-intro');
            if (tour.intro.title) intro.appendChild(el('p', 'pt-title', tour.intro.title));
            if (tour.intro.body) intro.appendChild(el('p', 'pt-body', tour.intro.body));
            body.appendChild(intro);
          }
          var ol = el('ol', 'pt-stops');
          tour.spots.forEach(function (s, i) {
            var li = el('li'), b = btn('', '', function () { open(i); });
            b.className = ''; b.appendChild(el('span', 'pt-num', String(i + 1))); b.appendChild(el('span', '', s.title));
            if (!onHere(s)) b.appendChild(el('span', 'pt-page', pageName(pageOf(s))));
            li.appendChild(b); ol.appendChild(li);
          });
          body.appendChild(ol);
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
  // The panel starts as the button (Jeremy, 2026-12-05: open felt too prominent) unless the owner switched it on for
  // this view: the full-page link (link), the Desktop embed (desktop) or the Phone embed (phone). A page in a frame is
  // an embed, and its layout says which one. On a phone it always starts closed: open, it covers much of the screen.
  var onPhone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 768;
  if (pill && !onPhone && !layer.classList.contains('pt-small') && (tour.spots.length || (tour.credits || []).length)) {
    var framed = true; try { framed = window.top !== window; } catch (e) {}
    var view = framed ? (phone() ? 'phone' : 'desktop') : 'link';
    if ((tour.start || {})[view] === true) openPanel(tour.spots.length ? 'tour' : 'credits');
  }
  addEventListener('load', function () { reorder(); setTimeout(reorder, 1500); });
  // Arriving from another page of the Tour: open the stop it was going to, or (#pt-end) finish where it began.
  if (multi) {
    var arrived = /^#pt-(stop=(.+)|end)$/.exec(location.hash);
    if (arrived) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      var goOn = function () {
        if (arrived[1] === 'end') { scrollTo(0, 0); if ((tour.credits || []).length) toTalent(); return; }
        var at = -1; tour.spots.forEach(function (s, i) { if (s.id === decodeURIComponent(arrived[2])) at = i; });
        if (at >= 0 && onHere(tour.spots[at])) open(at);
      };
      if (document.readyState === 'complete') setTimeout(goOn, 600); else addEventListener('load', function () { setTimeout(goOn, 600); });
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
