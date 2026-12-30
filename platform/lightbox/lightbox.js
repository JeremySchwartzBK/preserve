/* Preserve lightbox: opens a Preserve over the page it's on (thread "Open Preserves in a lightbox", 2026-12-22/29).
 * Served to every site at https://view.preserve.studio/_p/lightbox.js (R2 platform/lightbox.js, uploaded by the
 * viewer deploy), so a fix here reaches every site that pasted the line. preserve.studio loads the same address.
 * The Share tab gives designers the line to paste; help article /help/open-in-a-lightbox/ says where it goes.
 *
 * Any link to a Preserve (view.preserve.studio/c/<id>/ or /<studio>/<name>/) opens in the lightbox, so a designer can
 * use their site builder's own image, button or text link. Without this script, the same link just opens the Preserve.
 * A cmd/ctrl/shift click, and links inside a Preserve embed, are left alone.
 *
 * Desktop computers: the desktop layout (1440 wide) scaled to fit a large panel, with a Desktop / Phone switch.
 * Phones and tablets: the phone layout, full screen, under a slim bar with a close button. A live desktop page shrunk
 * inside a frame ran iPhones out of memory (Nov 10 tests), so phones never get it here.
 */
(function () {
  if (window.PreserveLightbox) return;
  var HOSTS = /^(view\.preserve\.studio|preserve-view\.pages\.dev)$/;
  var Z = 2147483000;
  var touch = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 1024;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var open = null;

  // The address of the Preserve page a link points to (ending in /), or null if it isn't one: /c/<id>/ or
  // /<studio>/<name>/, or one of its inner pages below that. Our own files (/_p/...) never match.
  var PAGE = /^\/(c\/[a-z0-9]{8}|[a-z0-9-]+\/[a-z0-9-]+)\/([^?#]*\/)?$/;
  function base(a) {
    var u;
    try { u = new URL(a.href, location.href); } catch (e) { return null; }
    if (!HOSTS.test(u.hostname)) return null;
    if (/\.[a-z0-9]+$/i.test(u.pathname)) return null;   // a file (the desktop picture, a PDF), not a page
    var p = u.pathname.replace(/\/(desktop|mobile)$/, '/');
    if (!/\/$/.test(p)) p += '/';
    if (!PAGE.test(p)) return null;
    return u.origin + p;
  }
  // Only a Preserve's first page has a desktop picture to show while it loads.
  function firstPage(u) { var m = PAGE.exec(new URL(u).pathname); return !!m && !m[2]; }

  var css = '' +
    '.pvlb{position:fixed;inset:0;z-index:' + Z + ';display:flex;flex-direction:column;align-items:center;justify-content:center;' +
    'background:rgba(12,11,16,.92);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);font:500 14px/1 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;-webkit-tap-highlight-color:transparent}' +
    '.pvlb *{box-sizing:border-box}' +
    '.pvlb-in{opacity:0}.pvlb-in .pvlb-panel{transform:scale(.97)}' +
    '.pvlb,.pvlb-panel{transition:opacity .2s ease,transform .25s ease}' +
    '.pvlb-top{position:relative;width:100%;display:flex;align-items:center;gap:12px;padding:0 20px;height:56px;flex:none}' +
    '.pvlb-title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85;font-weight:500}' +
    '.pvlb-switch{display:flex;background:rgba(255,255,255,.12);border-radius:999px;padding:3px}' +
    '.pvlb-switch button{all:unset;cursor:pointer;padding:7px 14px;border-radius:999px;color:rgba(255,255,255,.8)}' +
    '.pvlb-switch button[aria-pressed=true]{background:#fff;color:#16141c}' +
    '.pvlb-switch button:focus-visible,.pvlb-x:focus-visible,.pvlb-new:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '.pvlb-side{flex:1;display:flex;justify-content:flex-end;align-items:center;gap:8px}' +
    '.pvlb-new{white-space:nowrap;color:rgba(255,255,255,.8);text-decoration:none;padding:8px 10px;border-radius:8px}.pvlb-new:hover{color:#fff}' +
    '.pvlb-x{all:unset;cursor:pointer;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.12)}' +
    '.pvlb-x:hover{background:rgba(255,255,255,.22)}' +
    '.pvlb-x svg{width:18px;height:18px}' +
    '.pvlb-panel{position:relative;overflow:hidden;background:#fff;border-radius:10px;box-shadow:0 20px 80px rgba(0,0,0,.5);flex:none}' +
    '.pvlb-panel img{position:absolute;top:0;left:0;width:100%;display:block;transition:opacity .3s}' +
    '.pvlb-panel iframe{position:absolute;top:0;left:0;border:0;transform-origin:0 0;background:transparent}' +
    '.pvlb-spin{position:absolute;left:50%;top:50%;width:28px;height:28px;margin:-14px;border:3px solid rgba(0,0,0,.12);border-top-color:rgba(0,0,0,.55);border-radius:50%;animation:pvlb-spin .8s linear infinite}' +
    '@keyframes pvlb-spin{to{transform:rotate(360deg)}}' +
    // Phones: full screen under a slim bar.
    // iOS Safari sizes inset:0 to the screen with its toolbars showing, so once they shrink a strip of the page
    // behind showed below. 100dvh follows the toolbars, and the shadow fills any gap that is left.
    '.pvlb-touch{justify-content:flex-start;background:#111;bottom:auto;height:100vh;height:100dvh;box-shadow:0 0 0 100vmax #111}' +
    '.pvlb-touch .pvlb-top{height:48px;padding:0 6px 0 16px;background:#111}' +
    '.pvlb-touch .pvlb-panel{border-radius:0;box-shadow:none;width:100%;flex:1}' +
    '.pvlb-touch .pvlb-x{background:none;width:44px;height:44px}' +
    '@media (prefers-reduced-motion:reduce){.pvlb,.pvlb-panel{transition:none}}';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  var X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  // Holds the portfolio page still behind the lightbox (iOS ignores overflow:hidden on body alone).
  var held = null;
  function hold() {
    var y = scrollY, b = document.body.style, h = document.documentElement.style;
    held = { y: y, b: b.cssText, h: h.overflow };
    h.overflow = 'hidden';
    b.position = 'fixed'; b.top = -y + 'px'; b.left = '0'; b.right = '0'; b.width = '100%';
  }
  function release() {
    if (!held) return;
    document.body.style.cssText = held.b; document.documentElement.style.overflow = held.h;
    scrollTo(0, held.y); held = null;
  }

  function show(u, title, from, startLayout) {
    if (open) return;
    if (!document.getElementById('pvlb-css')) { var st = el('style'); st.id = 'pvlb-css'; st.textContent = css; document.head.appendChild(st); }
    var box = el('div', 'pvlb pvlb-in' + (touch ? ' pvlb-touch' : ''));
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title || 'Website snapshot');
    var top = el('div', 'pvlb-top');
    var name = el('div', 'pvlb-title'); name.textContent = title || '';
    var side = el('div', 'pvlb-side');
    var x = el('button', 'pvlb-x', X); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    var sw = null, layout = touch ? 'mobile' : startLayout === 'phone' ? 'mobile' : 'desktop';
    top.appendChild(name);
    if (!touch) {
      sw = el('div', 'pvlb-switch'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Layout');
      [['desktop', 'Desktop'], ['mobile', 'Phone']].forEach(function (o) {
        var b = el('button'); b.type = 'button'; b.textContent = o[1]; b.dataset.m = o[0];
        b.addEventListener('click', function () { if (layout !== o[0]) { layout = o[0]; load(); } });
        sw.appendChild(b);
      });
      top.appendChild(sw);
      var nw = el('a', 'pvlb-new'); nw.textContent = 'Open in new tab'; nw.target = '_blank'; nw.rel = 'noopener';
      side.appendChild(nw);
    }
    side.appendChild(x); top.appendChild(side);
    var panel = el('div', 'pvlb-panel');
    box.appendChild(top); box.appendChild(panel);

    var f = null, s = 1, ro = null;
    function post() { try { f.contentWindow.postMessage({ type: 'preserve-scale', scale: s }, '*'); } catch (e) { } }
    function fit() {
      var vw = box.clientWidth, vh = box.clientHeight, v = layout === 'desktop' ? 1440 : 390, w, h;
      if (touch) { w = vw; h = vh - top.offsetHeight; }
      else if (layout === 'desktop') { w = Math.min(vw - 48, 1440); h = vh - top.offsetHeight - 24; }
      else { w = Math.min(390, vw - 48); h = Math.min(vh - top.offsetHeight - 24, 844); }
      if (!touch) { panel.style.width = w + 'px'; panel.style.height = h + 'px'; }
      top.style.maxWidth = touch ? '' : Math.max(w, 720) + 'px';
      s = Math.min(1, w / v);
      if (f) {
        f.style.width = v + 'px'; f.style.height = Math.ceil(h / s) + 'px';
        f.style.left = Math.max(0, (w - v * s) / 2) + 'px'; f.style.transform = 'scale(' + s + ')';
        post();
      }
    }
    function load() {
      panel.textContent = '';
      if (sw) [].forEach.call(sw.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.m === layout)); });
      if (nw) nw.href = u + layout;
      // The desktop picture shows at once while the live page loads behind it.
      var img = null, spin = el('div', 'pvlb-spin');
      if (layout === 'desktop' && firstPage(u)) { img = el('img'); img.alt = ''; img.src = u + 'desktop-still.webp'; panel.appendChild(img); }
      panel.appendChild(spin);
      f = el('iframe'); f.title = 'Interactive snapshot' + (title ? ' of ' + title : '');
      f.setAttribute('referrerpolicy', 'no-referrer'); f.setAttribute('allow', 'fullscreen; autoplay');
      f.style.opacity = '0';
      f.addEventListener('load', function () {
        post(); f.style.opacity = '1'; spin.remove();
        if (img) { img.style.opacity = '0'; setTimeout(function () { img.remove(); }, 300); }
      });
      panel.appendChild(f);
      fit();
      f.src = u + layout;
    }

    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') {   // keep focus in the lightbox's own controls (the page inside takes it when clicked)
        var c = [].slice.call(top.querySelectorAll('button,a'));
        var i = c.indexOf(document.activeElement);
        if (i < 0) return;
        if (e.shiftKey && i === 0) { e.preventDefault(); c[c.length - 1].focus(); }
        else if (!e.shiftKey && i === c.length - 1) { e.preventDefault(); c[0].focus(); }
      }
    }
    function onPop() { close(true); }
    function close(fromHistory) {
      if (!open) return;
      open = null;
      removeEventListener('keydown', onKey, true); removeEventListener('popstate', onPop);
      if (ro) ro.disconnect(); else removeEventListener('resize', fit);
      // The back button closes it on phones; the close button takes back that history step so it doesn't linger.
      if (fromHistory !== true && history.state && history.state.preserveLightbox) history.back();
      box.classList.add('pvlb-in');
      setTimeout(function () { box.remove(); release(); if (from && from.focus) from.focus({ preventScroll: true }); }, reduce ? 0 : 200);
    }
    x.addEventListener('click', function () { close(); });
    box.addEventListener('click', function (e) { if (e.target === box) close(); });

    open = { close: close };
    hold();
    document.body.appendChild(box);
    addEventListener('keydown', onKey, true);
    try { history.pushState({ preserveLightbox: true }, ''); addEventListener('popstate', onPop); } catch (e) { }
    if (window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(box); } else addEventListener('resize', fit);
    load();
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.remove('pvlb-in'); }); });
    x.focus({ preventScroll: true });
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.closest('.preserve-embed') || a.hasAttribute('data-preserve-no-lightbox')) return;
    var u = base(a);
    if (!u) return;
    e.preventDefault();
    show(u, a.getAttribute('data-preserve-title') || a.getAttribute('aria-label') || (a.querySelector('img') || {}).alt || '', a, a.getAttribute('data-preserve-layout'));
  });

  // Warm the connection when a visitor points at or touches a Preserve link, so the lightbox fills sooner.
  var warmed = false;
  function warm(e) {
    if (warmed) return;
    var a = e.target.closest && e.target.closest('a[href]');
    var u = a && base(a);
    if (!u) return;
    warmed = true;
    var l = el('link'); l.rel = 'preconnect'; l.href = new URL(u).origin; document.head.appendChild(l);
  }
  document.addEventListener('pointerover', warm, { passive: true });
  document.addEventListener('touchstart', warm, { passive: true });

  window.PreserveLightbox = { open: function (href, title, layout) { var a = document.createElement('a'); a.href = href; var u = base(a); if (u) show(u, title, document.activeElement, layout); }, close: function () { if (open) open.close(); } };
})();
