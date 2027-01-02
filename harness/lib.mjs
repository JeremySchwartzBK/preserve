// Shared helpers: device/network profiles and browser launch.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { ruleOff } from './rules.mjs';

// Rules built on Shopify stores that know nothing of Shopify (rows the browser scrolls, carousels under wider names,
// phone menus, videos a script starts): on for every platform but Squarespace, where each waits for a site check.
// make-copy.mjs sets PRESERVE_PLATFORM for a page that isn't Squarespace's.
export function otherPlatform() { const p = process.env.PRESERVE_PLATFORM; return !!p && p !== 'squarespace'; }
// Where the pointer rests between steps of a capture. The window's corner is over the site's header, and a header
// that changes while pointed at (see-through over the hero until then) was recorded and saved in its pointed-at
// state: cream across the top of Lobie's copy, and on Yellowbox Shoes the record of what the header does on scroll
// said "solid at the top of the page", so the copy's header was white over the hero from the first moment (Shopify
// held-back stores, 2026-12-22). Past the window's edge the pointer is on nothing: the page is told it left, and no
// part counts as pointed at. Every platform but Squarespace until a site check there, where it rests as before.
export async function parkPointer(page, x = 1, y = 1) {
  const off = otherPlatform() && !ruleOff('pointerOffPage');
  await page.mouse.move(off ? -1 : x, off ? -1 : y).catch(() => {});
}

// A part that changes when the pointer comes over it and stays so once the pointer has gone (a hero whose columns
// each bring up their own picture, the last one pointed at kept) is left in whichever state our own pointer moves
// happened to end on: Tenn Travel's hero was saved showing its second picture, because one of our recorders had
// carried the pointer across the middle column, and a third of the copy's first screen differed from the live page
// (Shopify working set, 2026-12-22). watchPointerMarks notes, from then on, every class the page's own code writes
// while it is answering the pointer arriving somewhere; unstickPointerMarks, called with the pointer parked, puts
// back each one that still stands exactly as the pointer left it. One the page has changed again since (a slideshow's
// timer, a press of ours) is the page's own state and is left alone. Not Squarespace until a site check there.
// PRESERVE_OFF=pointerMarks
export async function watchPointerMarks(page) {
  if (!otherPlatform() || ruleOff('pointerMarks')) return;
  await page.evaluate(([moved, openToo]) => {
    if (window.__pvPm) return;
    // orig: each part's classes before the first change of any kind; tok: the class names the page wrote on it while
    // answering the pointer; np: the names it wrote on it at any other time.
    const pm = window.__pvPm = { orig: new Map(), tok: new Map(), np: new Map(), op: new Map(), on: 0, gen: 0 };
    // "Answering the pointer" lasts until the browser's next turn, or until a press begins (a press can arrive
    // before that turn does, and what it changes is not the pointer's doing).
    // Only a pointer that has itself moved counts. When the page scrolls beneath a resting pointer the browser also
    // tells the page the pointer is over a new part, at the very place it was, and what the page writes then is the
    // scroll's doing: Escale Designs' header takes "shopify-section-header-sticky" on the first scroll and keeps it,
    // and with that put back the copy's header scrolled away with the page (2026-12-22). PRESERVE_OFF=pointerMoved
    let lx = null, ly = null, lt = 0, sx = 0, sy = 0, rolled = false;
    for (const t of ['wheel', 'scroll']) window.addEventListener(t, () => { rolled = true; }, true);
    const arm = (ev) => {
      if (moved && ev && typeof ev.clientX === 'number') { const same = ev.clientX === lx && ev.clientY === ly; lx = ev.clientX; ly = ev.clientY;
        // One move reaches the page as several events at one place (over, enter, move), and on a loaded machine the
        // browser can tell the page what the pointer has come to rest on well after the move itself. All of that is
        // the pointer's doing unless something has scrolled since. (A time limit, 80 ms and then 400 ms, was tried
        // first: on a slow machine a menu opened on mouseenter still went unseen.)
        if (same && (rolled || scrollX !== sx || scrollY !== sy)) return;
        if (!same) { lt = performance.now(); sx = scrollX; sy = scrollY; rolled = false; } }
      const g = ++pm.gen; pm.on = 1; setTimeout(() => { if (pm.gen === g) pm.on = 0; }, 0);
    };
    for (const t of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) window.addEventListener(t, arm, true);
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'keydown', 'touchstart']) window.addEventListener(t, () => { pm.gen++; pm.on = 0; }, true);
    const set = (v) => new Set((v || '').split(/\s+/).filter(Boolean));
    const seen = new Map();
    new MutationObserver((recs) => {
      for (const r of recs) {
        // A fold-out the pointer opened (see unstickPointerMarks): how it stood first, and whether its last write
        // came while the page was answering the pointer.
        if (r.attributeName === 'open') { if (openToo && r.target.tagName === 'DETAILS') { const o = pm.op.get(r.target); if (o) o.last = pm.on > 0; else pm.op.set(r.target, { orig: r.oldValue != null, last: pm.on > 0 }); } continue; }
        const e = r.target, was = set(seen.has(e) ? seen.get(e) : r.oldValue), now = set(e.getAttribute('class'));
        if (!pm.orig.has(e)) pm.orig.set(e, r.oldValue);
        seen.set(e, e.getAttribute('class'));
        const into = pm.on > 0 ? pm.tok : pm.np; let m = into.get(e);
        for (const t of new Set([...was, ...now])) if (was.has(t) !== now.has(t)) { if (!m) into.set(e, m = new Set()); m.add(t); }
      }
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'open'], attributeOldValue: true });
  }, [!ruleOff('pointerMoved'), !ruleOff('pointerOpens')]).catch(() => {});
}
// Each class name the pointer's arrival wrote on a part goes back to how the part had it before anything changed. A
// name it wrote that the page also wrote a moment later by a timer is the same switch finishing (Tenn Travel takes
// the old column's "active" off a beat after the pointer has moved on, so "as it was before the pointer's first
// write" had no column lit at all and the hero was saved white, 2026-12-22). A part on which the page has changed
// any other name since (a press of ours, a slideshow's own class) is the page's own state and is left alone.
export async function unstickPointerMarks(page) {
  if (!otherPlatform() || ruleOff('pointerMarks')) return 0;
  return page.evaluate(() => {
    const pm = window.__pvPm; if (!pm) return 0;
    let n = 0;
    for (const [e, toks] of pm.tok) {
      if (!e.isConnected) continue;
      const np = pm.np.get(e); if (np && [...np].some((t) => !toks.has(t))) continue;
      const orig = new Set((pm.orig.get(e) || '').split(/\s+/).filter(Boolean)); let ch = 0;
      for (const t of toks) if (e.classList.contains(t) !== orig.has(t)) { e.classList.toggle(t, orig.has(t)); ch = 1; }
      if (ch && !e.getAttribute('class') && pm.orig.get(e) == null) e.removeAttribute('class');
      n += ch;
    }
    // The same for a fold-out (details) the pointer's arrival opened: a menu that opens under the pointer closes a
    // beat after the pointer has gone, and a save that came first kept it open over the page (SoccerMaxx's "APPAREL"
    // menu lay across the copy's hero and every screen below, 2026-12-23). One the page itself opened or shut last,
    // by a timer or a press, is the page's own state. PRESERVE_OFF=pointerOpens
    for (const [e, o] of pm.op) if (e.isConnected && o.last && e.hasAttribute('open') !== o.orig) { e.toggleAttribute('open', o.orig); n++; }
    pm.tok.clear(); pm.np.clear(); pm.orig.clear(); pm.op.clear();
    return n;
  }).catch(() => 0);
}

export const PROFILES = {
  // DevTools "Slow 4G": 150ms RTT, 1.6 Mbps down, 750 kbps up, plus 4x CPU slowdown (mid-range phone).
  mobile: {
    context: {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    },
    network: { latency: 150, downloadThroughput: (1.6e6) / 8, uploadThroughput: (750e3) / 8 },
    cpu: 4,
    timeout: 45000,
  },
  // Typical 4G phone: 9 Mbps down, 85ms RTT, same phone and CPU slowdown as "mobile". Timing only (checks run on "mobile").
  'mobile-4g': {
    context: null, // filled in below from mobile
    network: { latency: 85, downloadThroughput: (9e6) / 8, uploadThroughput: (1.5e6) / 8 },
    cpu: 4,
    timeout: 30000,
    pages: 'mobile',
  },
  // WebPageTest "Cable": 28ms RTT, 5 Mbps down, 1 Mbps up, no CPU slowdown.
  desktop: {
    context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    network: { latency: 28, downloadThroughput: (5e6) / 8, uploadThroughput: (1e6) / 8 },
    cpu: 1,
    timeout: 30000,
  },
};

PROFILES['mobile-4g'].context = PROFILES.mobile.context;

// The switches our browser starts with.
export function launchArgs() {
  const off = (process.env.PRESERVE_OFF || '').split(',');
  // No JPEG XL: a recent Chromium asks picture hosts for it first (Accept: image/jxl, ...), hosts that have it send
  // it (Shopify's did: 97 of Yellowbox's pictures, 16 of Glacier's), and the copy then holds pictures that Firefox,
  // Edge and Chrome before 155 cannot draw (2026-12-25). With the format switched off the browser neither asks for it
  // nor draws it, so what we save is what every visitor's browser shows, and the check sees a JPEG XL file left in a
  // copy as those visitors do. PRESERVE_OFF=noJxl
  const noJxl = off.includes('noJxl') ? '' : ',JXLImageFormat';
  const args = [`--disable-features=HttpsUpgrades${noJxl}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  // Drawing waits for pictures. A browser draws a large picture a moment after the rest of the page (it fills the
  // place in once the picture is decoded), and a photo taken in between has a bare place where the page shows the
  // picture. On a busy machine the check's whole-page photo of Penny Skateboards' phone copy lost one or two promo
  // pictures time after time: the copy was held three times for 14% of the page differing, and once for differing
  // from itself at 1024 wide. The same step by hand, switch off and on in turn under load: blank three runs of
  // three without it, whole seven of seven with it (Shopify round 5, 2026-12-25). Nothing about the page changes,
  // only when its pictures are drawn. Not on Squarespace until a site check there. PRESERVE_OFF=photoWaitsPictures
  if (otherPlatform() && !off.includes('photoWaitsPictures')) args.push('--disable-checker-imaging');
  return args;
}

export async function launch() {
  // PRESERVE_BROWSER_ENV_PROXY=1 leaves the proxy to the browser's own reading of the environment: on a test machine
  // whose proxy, given explicitly, kept Elfsight's reviews widget from loading (Claude's cloud container, 2026-12-11;
  // the runner has no proxy).
  const proxy = process.env.HTTPS_PROXY && process.env.PRESERVE_BROWSER_ENV_PROXY !== '1'
    ? { server: process.env.HTTPS_PROXY, bypass: '<-loopback>,localhost,127.0.0.1' }
    : undefined;
  // Software WebGL: the runner has no GPU, and Chromium no longer falls back to software on its own, so canvas effects
  // (Squarespace's section backgrounds) never drew there and capture had nothing to keep (backbipoc, 2026-11-10).
  // PRESERVE_CHROMIUM: a browser other than Playwright's own (a dev machine whose Playwright browsers differ).
  const browser = await chromium.launch({ proxy, ...(process.env.PRESERVE_CHROMIUM ? { executablePath: process.env.PRESERVE_CHROMIUM } : {}), args: launchArgs() });
  // Every platform but Squarespace for now: the page is told the kind of machine an ordinary visitor has (a phone for
  // our phone profile, a desktop computer otherwise), not the Linux server we run on. "Speed booster" apps switch off
  // every script on the page for a browser whose navigator.platform says x86_64 Linux, to look fast to speed tests:
  // Craft a Brew's page reached us with 103 scripts turned into text/lazyload, never run, and its phone menu did
  // nothing live or in the copy (Flash Speed app, measuring round e, 2026-12-10). The user agent is left as it is.
  const inits = [...(otherPlatform() ? [VISITOR_PLATFORM_INIT] : []), ...(ruleOff('delayKept') ? [] : [DELAY_KEPT_INIT])];
  if (inits.length) {
    const make = browser.newContext.bind(browser);
    browser.newContext = async (o) => { const ctx = await make(o); for (const t of inits) await ctx.addInitScript(t).catch(() => {}); return ctx; };
    browser.newPage = async (o) => { const ctx = await browser.newContext(o); return ctx.newPage(); };
  }
  return browser;
}
// Chrome writes a rule out without its "0s" when a wait follows it: "transition: opacity 0s .5s" (stay as you are for
// half a second, then go) reads back as "opacity 0.5s" (fade for half a second). Every step of ours that carries styles
// over as Chrome writes them turned a wait into a fade: an older Squarespace template's slideshow, whose last photo
// stays put under the arriving one, faded both and dipped to the background between photos (2026-12-30). The same words
// are how menus and drop-downs are commonly kept in view until they have faded. Rules and style attributes are read
// back with both times here, in every browser we open. __pvStyleText(e) gives an element's own style the same way, or
// null where Chrome's words are right. PRESERVE_OFF=delayKept
export const DELAY_KEPT_INIT = `(() => { try {
  if (window.__pvStyleText) return;
  const R = Object.getOwnPropertyDescriptor(CSSRule.prototype, 'cssText'), D = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'cssText');
  if (!R || !R.get || !D || !D.get) return;
  const list = (t) => { const o = []; let d = 0, x = ''; for (const c of t || '') { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { o.push(x.trim()); x = ''; } else x += c; } if (x.trim()) o.push(x.trim()); return o; };
  const right = (st) => {
    const du = list(st.transitionDuration), de = list(st.transitionDelay), pr = list(st.transitionProperty), ti = list(st.transitionTimingFunction), be = list(st.transitionBehavior);
    if (!du.length || !de.length || !pr.length) return null;
    const at = (l, i) => l[i % l.length] || ''; let bad = false;
    const out = pr.map((p, i) => { const a = at(du, i), b = at(de, i); if (!parseFloat(a) && parseFloat(b)) bad = true; return [p, a, ti.length ? at(ti, i) : '', b, /allow/.test(be.length ? at(be, i) : '') ? 'allow-discrete' : ''].filter(Boolean).join(' '); });
    return bad ? out.join(', ') : null;
  };
  const SH = /((?:^|[;{\\s])(?:-webkit-)?transition:\\s*)[^;}]*?(\\s*!important)?(?=\\s*(?:;|\\}|$))/;
  const fix = (t, st) => { if (!SH.test(t)) return t; const w = right(st); return w ? t.replace(SH, (m, a, b) => a + w + (b || '')) : t; };
  const text = (r) => {
    let t = R.get.call(r); if (!t.includes('transition')) return t;
    if (r.style) t = fix(t, r.style);
    if (r.cssRules) for (const c of r.cssRules) { const a = R.get.call(c); if (!a.includes('transition')) continue; const b = text(c); if (a !== b) t = t.split(a).join(b); }
    return t;
  };
  Object.defineProperty(CSSRule.prototype, 'cssText', { ...R, get() { return text(this); } });
  Object.defineProperty(CSSStyleDeclaration.prototype, 'cssText', { ...D, get() { const t = D.get.call(this); return t.includes('transition') ? fix(t, this) : t; } });
  window.__pvStyleText = (e) => {
    const was = e.getAttribute('style') || ''; if (!was.includes('transition')) return null;
    const p = document.createElement('i'); p.setAttribute('style', was);
    if (p.style.transitionDuration === e.style.transitionDuration && p.style.transitionDelay === e.style.transitionDelay) return null;
    const now = fix(was, e.style); return now === was ? null : now;
  };
} catch {} })();`;
export const VISITOR_PLATFORM_INIT = `(() => { try { const p = /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Linux armv81' : 'MacIntel'; Object.defineProperty(Navigator.prototype, 'platform', { get: () => p, configurable: true }); } catch (e) {} })();`;

export async function applyThrottle(page, profile) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  // Every load uses a fresh browser, so the cache starts empty; leaving the cache on lets preloads be reused as in real browsers.
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...profile.network });
  if (profile.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
  return cdp;
}

// A bar of announcements by its name, but not one with a menu of links in it, nor a part inside such a one (below).
// (A <nav> alone says little: Hikeep's yellow sale bar is one, with social icons beside its message.)
// (Nor one that holds the store's cart: Little Cup Coffee's red strip has the currency on its left and the cart on its right,
// and on the desktop they stand nowhere else; Shopify working set, 2027-01-02. PRESERVE_OFF=barWithCart)
const CART_IN = (process.env.PRESERVE_OFF || '').split(',').includes('barWithCart') ? '' : ', a[href$="/cart"]';
const MENU_IN = ':has([data-navigation] a[href], [class*="navigation__link"] a[href], [class*="bar__links"] a[href]' + CART_IN + ')';
const noMenu = (sel) => ((process.env.PRESERVE_OFF || '').split(',').includes('barWithMenu') ? sel : `${sel}:not(${MENU_IN}):not([id*="announcement"]${MENU_IN} *)`);
// Elements Squarespace uses for marketing overlays (announcement bar, promo popup, cookie banner).
export const OVERLAY_SELECTORS = [
  // The bar's drop zone, but not one that is the site's header: older templates (Squarespace 7.0, e.g. Marquee on Modern
  // Human HR, 2026-12-14) put the drop-zone class on the <header> that holds the logo and the menu, and dropping it
  // dropped the whole top menu from the copy, and from the live picture the check compared it with, so nothing noticed.
  // The bar itself goes by its own name below wherever it sits.
  '.sqs-announcement-bar-dropzone:not(:has(nav, h1, [data-content-field="site-title"]))',
  '.sqs-announcement-bar',
  '.sqs-popup-overlay',
  '.sqs-cookie-banner-v2',
  '.sqs-cookie-banner-v2-container',
  '#sqs-cookie-banner',
  '.sqs-cookie-banner',
  '[class*="cookie-banner"]',
  // Consent banners from the consent services sites add themselves (Rightway's Usercentrics "Privacy Settings" sheet,
  // 2026-12-08: over the live phone page in the check's reference picture, the copy rightly without it, so the copy
  // was held for a first screen that differed by 18%).
  '#usercentrics-root', '#usercentrics-cmp-ui', '#onetrust-consent-sdk', '#CybotCookiebotDialog', '#iubenda-cs-banner',
  // Ketch, whose root is "lanyard_root" with a code after it: Betterment's phone copy opened under its full-window
  // "Your Privacy" sheet, with the page and its menu button beneath it (custom-built sites, round 1, 2026-12-22).
  '[id^="lanyard_root"]',
  // Consent services' own helper frames, which their code keeps out of sight: saved without that code they stood at
  // the foot of the page as two empty boxes, and the copy ran a few hundred taller than the live page (Karriere PVS
  // and Curia with Cookiebot, Webflow round 2, 2026-12-10). The named ones are the consent standards' locator frames.
  'iframe.CybotCookiebotHiddenIframe', 'iframe.CybotCookiebotOffscreenIframe', 'iframe[name="__uspapiLocator"]', 'iframe[name="__tcfapiLocator"]', 'iframe[name="__gppLocator"]',
  // More of the same, met on Webflow sites (round 1, 2026-12-10: Salesboat's CookieScript sheet covered a third of the
  // phone copy): CookieScript, Finsweet Cookie Consent, CookieYes, Complianz, Osano's cookieconsent, Termly.
  '#cookiescript_injected_wrapper', '#cookiescript_injected', '#cookiescript_badge', '[fs-cc="banner"]', '[fs-cc="preferences"]', '[fs-cc="manager"]', '[fs-consent-element="banner"]', '[fs-consent-element="preferences"]', '[fs-consent-element="internal-component"]',
  // Finsweet Consent Pro keeps its sheet inside a shadow root under one host, where the page's rules can't reach it: the host goes
  // (Katapult's sheet lay over the live reference at other widths, which then read as the copy differing; 2026-12-11).
  '[fs-consent-element="root"]',
  '.cky-consent-container', '.cky-overlay', '.cky-btn-revisit-wrapper', '#cmplz-cookiebanner-container', '.cc-window', '.cc-revoke', '#termly-code-snippet-support',
  // HubSpot's cookie sheet (the older bar and the newer banner) and Hotjar's survey and feedback boxes, which their
  // services add to the page's body (Webflow held-back run, 2026-12-11: Carbon Crusher's HubSpot sheet covered the top
  // of the phone copy and its menu button; Adsecura's Hotjar "Feedback" tab stayed pinned to the phone copy).
  // Osano's consent manager (the newer one, its window and dialog named osano-cm-): it fades up from the foot of the
  // phone page a few seconds in, after the capture had marked what it drops, and the check's look at the live page saw
  // it slide in where the copy rightly has nothing, and held Sendwave for a missing entrance twice (custom-built sites,
  // rounds 5 and 6, 2026-12-24).
  '.osano-cm-window', '.osano-cm-dialog', '.osano-cm-widget',
  '#hs-eu-cookie-confirmation', '#hs-banner-parent', '._hj-widget-container', '._hj_feedback_container', 'iframe[id^="_hjSafeContext"]',
  // GetSiteControl's widget (sign-up sheets, bars), sealed in a component of its own at the end of the page: it opens
  // only once a visitor has scrolled, long after the pop-ups were marked, and covered a third of Little Big Bikes' live
  // phone page while the check looked: its film read as changing with the scroll, and a press on a dot under it landed
  // on the sheet (Shopify working set, 2026-12-27). One placed inside the page is the site's own and stays.
  'body > getsitecontrol-widget',
  '[data-sqs-type="announcement-bar"]',
  // Promotions added by apps: referral/discount ribbons and tabs (Friendbuy and the like), and anything capture marked
  // as a promo (markPromos below).
  '[id^="fbt-ribbon"]',
  '[class*="Friendbuy-ribbon"]',
  '[data-preserve-promo]',
  // Email-signup popups from the newsletter tools Squarespace sites embed. They mark themselves as popups, and open on a
  // timer (State of Sage's Flodesk popup waits 30 seconds), so the dimmed-layer test in markPromos can miss them when
  // they open after it runs. Their inline forms (Flodesk's data-ff-type="inline", Kit's inline format) stay.
  '[data-ff-type="popup"]',
  '.mc-modal', '.mc-modal-bg', '.mc-banner',
  '.formkit-modal', 'form[data-format="modal"]', 'form[data-format="slide in"]', 'form[data-format="sticky bar"]',
  // Klaviyo's popup locks the page's scroll while it is open and says so (Honeybelle's "Join the Honey Club", 2026-11-28:
  // it opened a few seconds in, after capture had looked for popups, and the check took it, sitting still while the
  // page scrolled under it, for a scroll effect the copy had lost). Its inline forms (.klaviyo-form) stay.
  '[data-kl-scroll-locking-modal]',
  // Its flyouts and bars don't lock the page, but sit in a dialog of Klaviyo's own (Field Theory's "Subscribe" flyout
  // across the bottom, 2026-11-28: saved into the copy, and over the live page in the other-widths check). Inline forms
  // have no dialog around them and stay.
  '[role="dialog"].needsclick[class*="kl-private-reset-css"]',
  // Mailchimp's newer forms put a popup in a wrapper they add straight to the page's body, its insides hidden from the
  // page's own code (The Dial's "brings the world to you", 2026-11-28, opened partway through the check). Forms placed
  // in the page's content stay.
  'body > .mcforms-wrapper',
  // Kajabi's pop-up form: written into the page's content where its embed code sits, shown later as a window-sized
  // dimmed layer (tobemagnetic.com's "Uplevel Your Inbox", spot check 2, 2026-12-16: kept open over the whole copy on
  // both layouts, nothing under it could be pressed). Its inline form (kajabi-form--inline) stays.
  '.kajabi-form--popup',
  // inKind's rewards offer ("Get $20"), a sheet that slides up a few seconds in on phones (Borrachito, 2026-11-28), in an
  // element of its own over a see-through layer, so the dimmed-layer test in markPromos doesn't catch it.
  'inkind-modal-drawer',
  // Its desktop card: centred over a dimmed layer in a plain div of its own (Borrachito, 58-site run m6, 2026-11-29).
  '#inkindmodal',
  // Prototype Shopify adapter (PRESERVE_PLATFORM=shopify): theme announcement bars and email-signup / chat apps.
  ...(process.env.PRESERVE_PLATFORM === 'shopify' ? [
    // (Not a bar that also holds the site's own ways about: Fiesta Factory's "announcement bar" is the thin row at the very
    // top with The Fiesta Story, Outlet Stores and three more beside its message, and the copy lost all five; Shopify
    // held-back stores, 2026-12-30. Such a bar is part of the header and stays whole. PRESERVE_OFF=barWithMenu)
    ...['.shopify-section--announcement-bar', '.shopify-section-group-header-group[id*="announcement"]', 'announcement-bar', '.announcement-bar-section', '[id*="announcement-bar"]'].map(noMenu),
    // Any section named for announcements that is not one of the page template's own (the header group's or a fixed
    // one: Fjallraven Australia's #shopify-section-announcement, Spence's "...__announcement" in group-header).
    noMenu('.shopify-section[id*="announcement"]:not([id^="shopify-section-template--"])'),
    // (Klaviyo's forms were named here whole, which also took away the sign-up form a store places in its page, most
    // often in the footer: Vino Disco's footer was saved with the heading "subscribe to our newsletter" and nothing
    // under it, and since the same list hides them in the live pictures no check saw it, Shopify round 5, 2026-12-26.
    // Its window-sized pop-up is named above for every platform, and a form pinned over the page is marked by
    // markPromos; a form in the page's flow stays. PRESERVE_OFF=klaviyoInlineStays)
    '[class*="omnisend-form"]', '[id*="omnisend"]', ...((process.env.PRESERVE_OFF || '').split(',').includes('klaviyoInlineStays') ? ['.needsclick.kl-private-reset-css-Xuajs1', '[class*="klaviyo-form"]'] : []), '[id^="alia-root"]', '[id^="privy"]', '[class*="privy-"]', '[id^="attentive_overlay"]', '#attentive_creative', '[id^="justuno"]', '[class*="ju_"]',
    '#shopify-pc__banner', '.shopify-pc__banner__dialog', '#shopify-chat', 'inbox-online-store-chat', '#gorgias-chat-container', '#tidio-chat', '[id*="smile-ui"]', '#locale-popup',
    // (Not a country button that stands in the site's own header or footer: EcoStrong's small flag beside the account icon
    // is an add-on's, "orbe_geolocation_..." in its class, and was gone from the copy and hidden in every live picture it
    // was compared with; Shopify working set, 2027-01-01. PRESERVE_OFF=countryButton)
    ...((process.env.PRESERVE_OFF || '').split(',').includes('countryButton') ? ['[class*="geolocation"]'] : ['[class*="geolocation"]:not(header *):not(footer *)', '[class*="geolocation"][role="dialog"]']), 'localization-popup',
    'iframe[src*="referralcorner"]', 'iframe[src*="smile.io"]', '#smile-ui-lite-container', 'iframe[src*="rivo"]', '[id*="gw-"][class*="floating"]', '.cc-popup', '[class*="age_modal"]', '[class*="age-verif"]', '[id*="age-verif"]', '[class*="wheelio"]', '[class*="scratch"][class*="popup"]', '[id*="popup"][role="dialog"]',
  ] : []),
];
// How checks and reference pictures hide them. Visibility too: a pop-up that sets its own display with !important on
// the element (inKind's offer drawer, borrachito, Nov 30) beats a style sheet's display:none!important, and was in every
// picture of the live phone page the copy was compared with.
export const OVERLAY_HIDE_CSS = OVERLAY_SELECTORS.join(',') + '{display:none!important;visibility:hidden!important}';

// A style of ours put in a live page. A site whose security policy refuses styles written into the page (Boom
// Supersonic, 2026-12-22: style-src 'self' and one other address) refuses page.addStyleTag, which threw and ended its
// capture; a style sheet built in script and adopted by the document is not refused. Returns a function that takes
// the style out again.
export async function addStyle(page, css) {
  try { const t = await page.addStyleTag({ content: css }); return () => t.evaluate((x) => x.remove()).catch(() => {}); }
  catch {
    const id = await page.evaluate((css) => { const s = new CSSStyleSheet(); s.replaceSync(css); const L = (window.__pvSheets ||= []); L.push(s); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; return L.length - 1; }, css).catch(() => -1);
    return () => page.evaluate((id) => { const s = (window.__pvSheets || [])[id]; if (s) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== s); }, id).catch(() => {});
  }
}
// A pop-up that locks the page while it is open (Attentive's text sign-up on Lindsay Letters, 2026-12-11: ten seconds
// after arrival it writes overflow hidden, position absolute and inset 0 on <html> and <body> through their style
// attributes; the phone page then could not scroll for the whole capture, nothing below the first screen was
// recorded as a visitor sees it, the header was saved in its scrolled look and the lock itself was saved, since the
// page was already locked when capture noted how it arrived). We set the pop-up aside, so its lock goes with it: while
// a known or marked pop-up covers at least half the window, style properties on <html> and <body> that stop the
// page scrolling are taken off, each one only if the page stays free without it. Where no style property is the lock,
// a single class that is. Watches the two style and class attributes, so a pop-up that opens later is undone when it opens. Runs in the page;
// sel = OVERLAY_SELECTORS joined. -> how many properties it took off now.
export function unlockPromoLock(sel) {
  const rootLocked = () => { const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body); return /hidden|clip/.test(h.overflowY) || (/hidden|clip/.test(b.overflowY) && h.overflowY === 'visible') || b.position === 'fixed' || h.position === 'fixed' || ((h.position === 'absolute' || b.position === 'absolute') && document.documentElement.scrollHeight <= innerHeight + 2 && document.body.scrollHeight > innerHeight * 1.5); };
  // A class that carries a sign-up service's own name (Klaviyo's "klaviyo-prevent-body-scrolling") is its pop-up's lock
  // whatever else is so: also with the pop-up set aside already, and when it lands in the same moment as a press of
  // ours. Puntaloca's desktop copy was saved with it and could not be scrolled at all (Shopify held-back stores,
  // 2026-12-30). window.__pvNoNamedLock (PRESERVE_OFF=promoLockNamed) switches it off.
  const named = (c) => !window.__pvNoNamedLock && /(klaviyo|attentive|privy|justuno|omnisend|wisepops|optimonk|optinmonster|poptin|wheelio|postscript|mailchimp)/i.test(c);
  const promoOpen = () => {
    if ([document.documentElement, document.body].some((e) => [...e.classList].some(named))) return true;
    let list = []; try { list = [...document.querySelectorAll(sel + ',[data-preserve-promo]')]; } catch { list = [...document.querySelectorAll('[data-preserve-promo]')]; }
    const need = innerWidth * innerHeight * 0.5;
    for (const e of list) for (const x of [e, ...e.querySelectorAll('iframe, div')].slice(0, 40)) {
      if (getComputedStyle(x).display === 'none') { if (x === e && /display:\s*none\s*!important/.test(e.getAttribute('style') || '') && e.hasAttribute('data-preserve-promo')) return true; continue; }
      const r = x.getBoundingClientRect(); if (Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) >= need) return true;
    }
    return false;
  };
  // A lock the page puts on as it answers a press is its own, not the pop-up's: Yellowbox Shoes' phone menu opens by
  // a class on <body> that also stops the page scrolling; with a sign-up pop-up set aside earlier, the class was taken
  // off as "the pop-up's lock" the instant the menu button was pressed, the menu never showed, and the copy's phone
  // menu did not open (Shopify working set, 2026-12-24). Classes and style written on the two roots within a moment
  // of a real press are left alone. window.__pvNoPressLock switches it off.
  const own = (window.__pvPressLock ||= { cls: new Set(), style: false, at: -1e9 }).cls, st = window.__pvPressLock;
  const once = () => {
    if (!rootLocked() || !promoOpen()) return 0;
    if (st.style && ![document.documentElement, document.body].some((e) => [...e.classList].some(named))) return 0;
    const undo = [];
    for (const e of [document.documentElement, document.body]) for (const p of ['overflow', 'overflow-y', 'overflow-x', 'position', 'inset', 'top', 'right', 'bottom', 'left', 'height']) {
      const v = e.style.getPropertyValue(p), pr = e.style.getPropertyPriority(p);
      if (v) undo.push([() => e.style.removeProperty(p), () => e.style.setProperty(p, v, pr)]);
    }
    // A lock that pins the body where the page stood (position fixed with top: -<how far down the page was>) leaves
    // that "top" behind when only the pinning goes, and on a body the theme places itself the whole page is then
    // drawn that far up: Little Big Bikes' theme locks with a class, "scroll-y-off", and writes top: -6895px beside
    // it; with the class gone the capture's reference picture and the copy both opened on the footer, twelve findings
    // where there had been two (Shopify held-back stores, 2026-12-22). The leftover goes too, and the page is put
    // back where the lock had found it.
    const back = () => { for (const e of [document.body, document.documentElement]) { const t = e.style.top; if (!/^-\d+(\.\d+)?px$/.test(t) || getComputedStyle(e).position === 'fixed') continue; e.style.removeProperty('top'); if (!e.getAttribute('style')) e.removeAttribute('style'); if (scrollY < 2) scrollTo(0, -parseFloat(t)); } };
    for (const [off] of undo) off();
    if (!rootLocked()) { let n = 0; for (const [off, on] of undo) { on(); if (rootLocked()) { off(); n++; } } back(); return n; }
    for (const [, on] of undo) on();
    // The lock can be a class the pop-up's own code puts on <html> or <body> (Klaviyo's
    // "klaviyo-prevent-body-scrolling"): the one class whose going frees the page goes with the pop-up. Girlfriend
    // Collective's copy was saved with it and could not be scrolled by wheel or finger at all (2026-12-22).
    for (const e of [document.body, document.documentElement]) for (const c of [...e.classList]) {
      if (own.has(c)) continue;
      e.classList.remove(c); if (!rootLocked()) { back(); return 1; } e.classList.add(c);
    }
    return 0;
  };
  const n = once();
  if (window.__pvPromoLockOn !== document.body) {
    window.__pvPromoLockOn = document.body;
    let runs = 0, busy = false;
    for (const t of ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown']) window.addEventListener(t, (ev) => { if (ev.isTrusted && !window.__pvNoPressLock) st.at = performance.now(); }, true);
    const words = (v) => new Set((v || '').split(/\s+/).filter(Boolean));
    const mo = new MutationObserver((recs) => { if (busy || runs > 20) return;
      const pressed = performance.now() - st.at < 700;
      for (const r of recs) {
        if (r.attributeName === 'class') { if (pressed) { const was = words(r.oldValue); for (const c of r.target.classList) if (!was.has(c) && !named(c)) own.add(c); } }
        else if (r.attributeName === 'style') st.style = pressed && /overflow|position/.test(r.target.getAttribute('style') || '');
      }
      busy = true; try { if (once()) runs++; } finally { mo.takeRecords(); busy = false; } });
    for (const e of [document.documentElement, document.body]) mo.observe(e, { attributes: true, attributeFilter: ['style', 'class'], attributeOldValue: true });
  }
  return n;
}
// An entry screen is answered as a visitor would answer it, before anything is measured: a layer that covers the
// whole window from the first moment, with the page's own first screen laid out under it, and a button of its own
// that takes it away (a law firm's disclaimer with Accept and Decline, then a country picker, over a loader's
// backdrop; Taraksh Law, Webflow, 2026-12-22: both stayed in the copy, the picker did nothing there, and nothing of
// the page behind could be reached). Pressing lets the site's own code take down everything that belongs to the
// screen, which marking one layer cannot: here three layers, two of them see-through and one taking no taps.
// The layer is found as markPromos finds a pop-up, by where nine taps across the window would land. Its controls are
// pressed one at a time, those that say yes first (accept, agree, enter, continue...), never one that says no or a
// link to another address, until the layer no longer takes the taps; then the next layer, four at most. A press
// that leaves the page is undone by loading the page again, and nothing more is pressed. Used by the capture and by
// every look the check takes at the live page (hideOverlays), so both see the same page. Not on Squarespace until
// a site check there. PRESERVE_OFF=entryScreens
export async function passEntryScreens(page) {
  if (!otherPlatform() || ruleOff('entryScreens')) return 0;
  const url0 = page.url();
  const find = () => page.evaluate(() => {
    document.querySelectorAll('[data-pv-entry],[data-pv-entry-c]').forEach((x) => { x.removeAttribute('data-pv-entry'); x.removeAttribute('data-pv-entry-c'); });
    if ((window.Static && window.Static.SQUARESPACE_CONTEXT) || document.querySelector('.sqs-announcement-bar-dropzone,#siteWrapper,.sqs-layout')) return 0;
    const roots = new Map();
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
      let root = null;
      for (let a = document.elementFromPoint(innerWidth * fx, innerHeight * fy); a && a !== document.body && a !== document.documentElement; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') root = a;
      if (root) roots.set(root, (roots.get(root) || 0) + 1);
    }
    const all = document.body.querySelectorAll('*').length;
    for (const [e, hits] of roots) {
      if (hits < 8 || e.closest('header,#header,nav,[data-preserve-promo],[data-preserve-ui]') || e.querySelector('main,nav,header,footer')) continue;
      if (e.querySelectorAll('*').length > Math.max(80, all * 0.25)) continue;
      // The page's own first screen laid out under it, by where things are and not by what a tap would reach (under
      // such a screen the page often takes no taps): a pinned hero the page scrolls over has nothing under it at the top.
      let got = 0, looked = 0;
      for (const h of document.body.querySelectorAll('h1,h2,h3,p,img,video,picture,a[href]')) {
        if (++looked > 600 || got >= 3) break;
        if (e.contains(h)) continue;
        const r = h.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
        let out = false;
        for (let a = h; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.position === 'fixed' || cs.visibility === 'hidden' || +cs.opacity < 0.1) { out = true; break; } }
        if (!out) got++;
      }
      if (got < 3) continue;
      const YES = /\b(accept|agree|enter|continue|proceed|confirm|yes|ok|okay|got it|i am|i'm|understand|akzeptieren|einverstanden|weiter|oui|accepter|entrer|aceptar|entrar|s[ií]|accetto|entra)\b/i;
      const NO = /\b(decline|reject|disagree|leave|exit|cancel|no|under|nein|ablehnen|non|refuser|rechazar|salir|rifiuto|esci)\b/i;
      const said = (c) => ((c.innerText || c.textContent || '') + ' ' + (c.getAttribute('aria-label') || '') + ' ' + (c.value || '')).trim().slice(0, 60);
      const ctrls = [...e.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"],a')].filter((c) => {
        if (c.tagName === 'A') { const h = c.getAttribute('href'); if (h && h !== '#' && !/^javascript:/i.test(h)) return false; }
        const r = c.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight) return false;
        return !NO.test(said(c)) || YES.test(said(c));
      });
      if (!ctrls.length) continue;
      ctrls.sort((a, b) => YES.test(said(b)) - YES.test(said(a)));
      e.setAttribute('data-pv-entry', '');
      ctrls.slice(0, 4).forEach((c, i) => c.setAttribute('data-pv-entry-c', String(i)));
      return Math.min(4, ctrls.length);
    }
    return 0;
  }).catch(() => 0);
  const stillThere = () => page.evaluate(() => {
    const e = document.querySelector('[data-pv-entry]'); if (!e || !e.isConnected) return false;
    let hits = 0;
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) { const h = document.elementFromPoint(innerWidth * fx, innerHeight * fy); if (h && e.contains(h)) hits++; }
    return hits >= 5;
  }).catch(() => true);
  let passed = 0;
  for (let layer = 0; layer < 4; layer++) {
    const n = await find(); if (!n) break;
    let gone = false;
    for (let i = 0; i < n && !gone; i++) {
      const box = await page.locator(`[data-pv-entry-c="${i}"]`).first().boundingBox().catch(() => null); if (!box) continue;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2).catch(() => {});
      await sleep(1800);
      const u = page.url();
      if (u.split('#')[0] !== url0.split('#')[0]) { await page.goto(url0, { waitUntil: 'load', timeout: 90000 }).catch(() => {}); await sleep(2000); return passed; }
      gone = !(await stillThere());
    }
    await page.mouse.move(0, 0).catch(() => {});
    await page.evaluate(() => document.querySelectorAll('[data-pv-entry],[data-pv-entry-c]').forEach((x) => { x.removeAttribute('data-pv-entry'); x.removeAttribute('data-pv-entry-c'); })).catch(() => {});
    if (!gone) break;
    passed++; await sleep(700);
  }
  return passed;
}

// A page a smooth-scrolling library holds in place: the window itself cannot scroll (<html> and <body> overflow
// hidden, or nothing below the window), and the whole page sits in one box pinned to the window (position fixed),
// which the library's own code moves up as the wheel turns (Locomotive Scroll's smooth mode puts main.app so on
// AvroKO's page; GSAP's ScrollSmoother holds its wrapper the same way). Our capture scrolls with the window, so
// nothing below the first screen was seen as a visitor reaches it, and the copy, which runs none of that code, could
// not be scrolled at all (a hand-run Preserve, 2026-12-23). The box is let go: it stands in the page's flow, the
// window scrolls, and the library's moves of the box are overridden. Marked (data-pv-held on the box, data-pv-unheld
// on <html>) so the copy lets it go the same way (build.mjs). The same on every look at the live page. Runs in the
// page -> the box's tag and class, or '' when the page is not held.
export function findHeldPage() {
  const de = document.documentElement, b = document.body; if (!b) return '';
  if (de.hasAttribute('data-pv-unheld')) return 'already';
  const h = getComputedStyle(de), bs = getComputedStyle(b), vh = innerHeight, vw = innerWidth;
  const cannot = /hidden|clip/.test(h.overflowY) || /hidden|clip/.test(bs.overflowY) || Math.max(de.scrollHeight, b.scrollHeight) <= vh + 50;
  if (!cannot) return '';
  const words = (b.innerText || '').length; if (words < 200) return '';
  let box = null;
  // Looked for up to six boxes down: Anduril's PageView sits four down (body > div > .Container > .ViewController),
  // past the three the first version looked through. (PRESERVE_OFF=heldDeeper for three.)
  const deep = window.__pvHeldDepth || 6, sel = Array.from({ length: deep }, (_, i) => 'body' + ' > *'.repeat(i + 1)).join(', ');
  for (const e of b.querySelectorAll(sel)) {
    if (e.closest('[data-preserve-promo]')) continue;
    const cs = getComputedStyle(e); if (cs.position !== 'fixed') continue;
    const r = e.getBoundingClientRect(); if (r.width < vw * 0.8 || r.height < vh + 300) continue;
    if ((e.innerText || '').length < words * 0.5) continue;
    box = e; break;
  }
  if (!box) return '';
  box.setAttribute('data-pv-held', ''); de.setAttribute('data-pv-unheld', '');
  return box.tagName.toLowerCase() + (box.classList[0] ? '.' + box.classList[0] : '');
}
export const UNHOLD_CSS = 'html[data-pv-unheld],html[data-pv-unheld] body{overflow:visible!important;height:auto!important}html[data-pv-unheld] [data-pv-held]{position:relative!important;transform:none!important;inset:auto!important}';
// PRESERVE_OFF=unholdPage. Other platforms only. -> what was let go, or ''.
export async function unholdPage(page) {
  if (!otherPlatform() || ruleOff('unholdPage')) return '';
  await page.evaluate((d) => { window.__pvHeldDepth = d; }, ruleOff('heldDeeper') ? 3 : 6).catch(() => {});
  const got = await page.evaluate(findHeldPage).catch(() => '');
  if (got) { await addStyle(page, UNHOLD_CSS); await sleep(300); }
  return got === 'already' ? '' : got;
}

// A phone page with something wider than the screen gets a wider layout window in the browser (Gaia Baby: one banner
// picture 480 px wide made the window 481 by 1039 on a 390 by 844 phone): a pinned section a "window" tall is taller,
// the header's scroll switches come at other places, and the whole page can be dragged sideways. The copy's phone
// page clips sideways at its root (build.mjs CLIP_CSS), so its window is the phone's. Capture and every look the
// check takes at the live page give the live page the same clip first, so both are the same window; the check held
// the copy for four differences that were only this (2026-12-22). Phone-sized windows only; on Squarespace too since
// 2026-12-30 (a newsletter frame of a fixed 480 px made the phone page 505 wide).
// PRESERVE_OFF=phoneRootClip. -> true when the clip was needed.
export async function phoneRootClip(page) {
  if (ruleOff('phoneRootClip')) return false;
  const vp = page.viewportSize(); if (!vp || vp.width >= 700) return false;
  const wide = await page.evaluate(() => innerWidth > document.documentElement.clientWidth + 1).catch(() => false);
  if (!wide) return false;
  // (On <body> alone where the page's scrolling is set there: see build.mjs CLIP_CSS. PRESERVE_OFF=bodyFlow)
  const bodyFlow = !ruleOff('bodyFlow') && await page.evaluate(() => { const h = getComputedStyle(document.documentElement), b = getComputedStyle(document.body); return h.overflowX === 'visible' && h.overflowY === 'visible' && (b.overflowX !== 'visible' || b.overflowY !== 'visible'); }).catch(() => false);
  await addStyle(page, bodyFlow ? 'body{overflow-x:clip}' : 'html,body{overflow-x:clip}'); await sleep(300);
  return true;
}

// Hides them on a live page for the checks, the way a copy has them dropped. On every platform but Squarespace the
// window then really changes width for a moment (one pixel and back), so the site's own code measures the page again
// as it would for a visitor without the bar: Horizon answers the bar going with a header-group height of 0 and a
// white band under a see-through header, and only a real resize with the right number. The check's live picture had
// that band, so a copy with the same band passed (IE Galleryz, measuring K18, 2026-12-10).
// The change of window size given to a page so its reveal library works out again where each part comes in (the
// capture before it records entrances, and the check on the live page): one pixel taller. Not wider: a page whose
// animations are set up per width takes a change of width as a change of breakpoint, and Webflow's newer (GSAP-based)
// interactions, torn down there, never ran again, so a footer that slides in on a visitor's page stood still on ours
// (Element451, custom-built sites, 2026-12-23). A pixel taller works the reveal library out again as well as the wider
// one did (The Landmark Project's footer pictures, recorded the same). PRESERVE_OFF=nudgeHeight for the old way.
export function nudgeSize(vp) { return ruleOff('nudgeHeight') ? { width: vp.width + 1, height: vp.height } : { width: vp.width, height: vp.height + 1 }; }

export async function hideOverlays(page) {
  // The live page is first brought to the state the capture saves it in: parts whose start-up the site's own code
  // sometimes misses are started (lateStarts). Obsidian's live page showed a testimonials section on one load of the
  // check that the copy, like most loads of the live page, keeps folded away, and the copy was held for a part that
  // "shows on the live page but stays empty in the copy" (2026-12-15).
  await lateStarts(page).catch(() => []);
  await embedStandIns(page).catch(() => []);
  // What the capture marks and drops by how it behaves (markPromos: a notice bar, a prize or sign-up layer no list
  // names) is marked here too, so every look at the live page leaves out what the copy leaves out. The motion check
  // hid only the named ones: a notice bar the capture had removed read as a part the copy lost, and the first-copy
  // fixer built it back (a non-Squarespace site, 2026-12-17, gap row 242).
  await passEntryScreens(page).catch(() => 0);
  await page.evaluate(markPromos).catch(() => 0);
  // A pop-up's lock on the page goes with the pop-up, as in the capture (unlockPromoLock): the live page of a store
  // whose sign-up layer had locked it was photographed one window tall, and the copy, which scrolls, was held for
  // "48% differs at other widths" (Lindsay Letters, 2026-12-21).
  if (otherPlatform()) await page.evaluate(unlockPromoLock, OVERLAY_SELECTORS.join(',')).catch(() => 0);
  await unholdPage(page).catch(() => '');  // a page a smooth-scrolling library holds, let go as in the capture
  await addStyle(page, OVERLAY_HIDE_CSS);
  await phoneRootClip(page).catch(() => false);
  const vp = otherPlatform() && page.viewportSize();
  if (vp) { await page.setViewportSize(nudgeSize(vp)).catch(() => {}); await sleep(200); await page.setViewportSize(vp).catch(() => {}); await sleep(250); }
  // A notice that opens some seconds after the page: the marking above ran before it was there, and unless a list
  // names it, it then stood in every later look at the live page. A consent service's box opened five to eight
  // seconds in on Teale's live page (the copy rightly lacks it) and the copy was held for "21 parts that show up as
  // you scroll on the live page" (clean test of never-seen Webflow sites, 2026-12-23). So the marking is repeated
  // for a while after this step, every second and a half for twenty seconds, from our side (a page's own rules can
  // forbid a timer of ours inside it). Not on Squarespace until a site check there. PRESERVE_OFF=lateOverlays
  if (otherPlatform() && !ruleOff('lateOverlays') && !LATE_MARKED.has(page)) {
    LATE_MARKED.add(page);
    let n = 0; const t = setInterval(() => { if (++n > 13 || page.isClosed()) return clearInterval(t); page.evaluate(markPromos).catch(() => 0); }, 1500);
    t.unref?.(); page.once('close', () => clearInterval(t));
  }
}
const LATE_MARKED = new WeakSet();

// An embed that another company's server draws, and that never arrived. A booking form is the case that started this
// list: the restaurant's page carries a script from the booking service, which writes a small form into the page
// (party size, date, time, a button). The service turns away browsers that come from a data centre, ours included, so
// at capture the box stayed empty, the copy had no form where every visitor of the live site sees one (The Babe, Dec 15
// spot check, gap row 209), and the check, which sees the live page the same way, agreed with the copy. Where the
// script is in the page and nothing was drawn for it, a plain stand-in of our own takes the place: the size the
// service's own loader gives for the layout asked for in the script's address, its fields as they first show, and a
// button that only brings up the snapshot note. Keyed on the embed's address alone, whatever the site is built with;
// nothing of the service's is fetched or kept. Run on the live page by capture and by the check alike (hideOverlays),
// so both see the same page; a later run takes the stand-in away again if the real form did arrive after all.
export const EMBED_STAND_INS = [
  { name: 'booking form', src: '(^|//)(www\\.)?opentable\\.[a-z.]+/widget/reservation/loader', drawn: 'iframe[src*="opentable."],[id^="ot-widget-container"]',
    sizes: { standard: { standard: [224, 301], tall: [288, 490], wide: [840, 350] }, button: { standard: [210, 113] }, waitlist: { standard: [224, 203], wide: [840, 350] }, multi: { standard: [224, 358], tall: [288, 547], wide: [872, 120] } },
    title: 'Make a Reservation', button: 'Find a Table' },
];
export async function embedStandIns(page, hints = EMBED_STAND_INS) {
  return page.evaluate((hints) => {
    const out = [], now = performance.now();
    for (const h of hints) {
      const re = new RegExp(h.src, 'i');
      for (const sc of document.querySelectorAll('script[src]')) {
        const src = sc.getAttribute('src') || ''; if (!re.test(src)) continue;
        const box = sc.parentElement; if (!box || box === document.head || box.closest('head')) continue;
        const real = [...box.querySelectorAll(h.drawn)].some((e) => { const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 30; });
        const mine = box.querySelector(':scope > [data-pv-embed-standin]');
        if (real) { if (mine) mine.remove(); continue; }
        if (mine) continue;
        const t = performance.getEntriesByType('resource').find((e) => e.name.split('?')[0].endsWith(src.split('?')[0].replace(/^https?:/, '')));
        if (document.readyState !== 'complete' || (t && now - t.responseEnd < 1500)) continue;
        let q; try { q = new URL(src, location.href).searchParams; } catch { continue; }
        // The service's loader gives the wide layout only to a window at least that wide, and its narrow one otherwise.
        const type = h.sizes[q.get('type')] ? q.get('type') : 'standard', of = h.sizes[type];
        const wide = q.get('theme') === 'wide' && of.wide && matchMedia(`(min-width: ${of.wide[0]}px)`).matches;
        const [w, ht] = wide ? of.wide : (q.get('theme') !== 'wide' && of[q.get('theme')]) || of.standard, dark = q.get('dark') === 'true';
        const ink = '#2d333f', card = dark ? ink : '#fff', fg = dark ? '#fff' : ink, line = '#d8d9db', F = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
        const day = new Date().toLocaleDateString(q.get('lang') || undefined, { month: 'short', day: 'numeric', year: 'numeric' });
        const f = document.createElement('form');
        f.setAttribute('data-pv-embed-standin', h.name); f.setAttribute('aria-label', h.title);
        // The holder stands where the service's frame would: its size, and like a frame it neither shrinks nor grows
        // with the box around it. The form itself fills it in the narrow layouts and sits across its middle in the wide
        // one (the room above and below is where the service's own lists would drop open; the restaurant's page gives the
        // frame a box only as tall as the form and centres the frame on it).
        f.setAttribute('style', `all:initial;box-sizing:border-box;display:inline-flex;flex-direction:column;justify-content:center;flex:none;width:${w}px;height:${ht}px;overflow:hidden;vertical-align:bottom;font:400 16px/1.4 ${F}`);
        const cell = (txt, i) => `<span style="all:initial;box-sizing:border-box;display:block;flex:1 1 0;min-width:0;padding:12px 14px;background:#fff;color:${ink};font:400 16px/24px ${F};white-space:nowrap;overflow:hidden;border:0 solid ${line};${wide ? `border-left-width:${i ? 1 : 0}px` : `border-top-width:${i ? 1 : 0}px`}">${txt}</span>`;
        const press = `<button type="submit" style="all:initial;box-sizing:border-box;display:block;flex:${wide ? '1 1 0' : 'none'};padding:12px 14px;text-align:center;cursor:pointer;background:${dark ? '#f1f2f4' : '#da3743'};color:${dark ? ink : '#fff'};font:700 16px/24px ${F};white-space:nowrap">${h.button}</button>`;
        f.innerHTML = `<span style="all:initial;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:12px;width:100%;${wide ? '' : 'height:100%;'}padding:16px;background:${card};font:inherit">`
          + (type === 'button' ? '' : `<span style="all:initial;display:block;text-align:center;color:${fg};font:700 18px/24px ${F}">${h.title}</span>`)
          + `<span style="all:initial;display:flex;flex-direction:${wide ? 'row' : 'column'};border-radius:4px;overflow:hidden;border:1px solid ${dark ? 'transparent' : line};font:inherit">${type === 'button' ? '' : cell(day, 0) + cell('7:00 PM', 1) + cell('2 people', 2)}${press}</span></span>`;
        f.addEventListener('submit', (e) => e.preventDefault());
        sc.after(f); out.push({ name: h.name, w, h: ht });
      }
    }
    return out;
  }, hints);
}

// Start-up code that ran before the part of the page it works on had arrived, run once more. An add-on's start-up call
// written into the page waits a fixed moment and then looks for its section; on a slow load the section is not there
// yet, the call finds nothing and quietly gives up, and the page stays as if the add-on were not installed. Obsidian
// Direct Care (gap rows 164 and 178): its two SquareKicker section sliders started on 4 of 8 loads of the live page
// from here; on the others the sections they join (which the owner hides) lay open, 1,500 px of page a visitor on a
// good connection never sees, and one of two copies saved the same day had them. This is a list of hints and nothing
// else: each names how such a call is recognised in the page's own code, which part it is for, and how to tell that
// it has run. A call whose part is there and untouched is given its second chance the only way a page can: its own
// script, as written, runs again. Nothing of the add-on is kept or copied, and a page with no such call is left alone.
export const LATE_STARTS = [
  { name: 'section slider', call: /\bSKSectionSlider\(\s*(['"])(.+?)\1/g, done: '.sk-section-slider', ready: '.swiper-initialized' },
];
export async function lateStarts(page, hints = LATE_STARTS) {
  const out = [];
  for (const h of hints) {
    const { n, had } = await page.evaluate(({ src, flags, done, ready }) => {
      let n = 0; const had = document.querySelectorAll(done + (ready || '')).length;
      for (const sc of document.querySelectorAll('script:not([src])')) {
        const t = sc.textContent; if (t.length > 20000) continue;
        const re = new RegExp(src, flags), parts = []; let m; while ((m = re.exec(t))) { try { parts.push(...document.querySelectorAll(m[2])); } catch {} }
        // Only a script all of whose parts are untouched: one that has started any of them is not run twice.
        if (!parts.length || parts.some((e) => e.closest(done))) continue;
        const again = document.createElement('script'); again.textContent = t; sc.after(again); again.remove(); n++;
      }
      return { n, had };
    }, { src: h.call.source, flags: h.call.flags, done: h.done, ready: h.ready }).catch(() => ({ n: 0, had: 0 }));
    if (!n) continue;
    // Up to 8 s for what it starts to be running (its library may still be on its way).
    const ok = await page.waitForFunction(({ done, ready, n }) => document.querySelectorAll(done + (ready || '')).length >= n, { done: h.done, ready: h.ready, n: had + n }, { timeout: 8000 }).then(() => true).catch(() => false);
    out.push({ name: h.name, again: n, started: ok });
  }
  return out;
}

// Run in the page before saving it: marks marketing promotions pinned to the window that aren't part of the design.
// Two kinds: a layer over the whole window that dims the page (a modal popup or age check), and a small fixed element
// (under a fifth of the screen) outside the header with a close button and offer wording, e.g. a "GET 25% OFF" tab. Marked elements are removed from the copy and hidden in
// the live reference screenshots, so the comparison ignores them too.
// A window of the site's own that one of its controls opens is not a marketing pop-up, however much it looks like one
// while it stands open: Mackage's "Choose options" window (a dialog over a dimmed page) was open from our own press
// when pop-ups were looked for, was marked, and the copy dropped it, so the one button whose press we had recorded
// did nothing at all (Shopify working set, 2026-12-23). A marked layer that a control on the page names as what it
// controls (aria-controls, or a link to its id) loses the mark: with `recorded`, only where both carry a recorded
// press; with `fresh`, only layers marked since the caller noted the earlier ones (__pvPromoWas). Returns how many.
// With `byPress` (and `fresh`), a freshly marked layer that a recorded press of ours changes (data-pv-at) is the site's
// own as well, whether or not a control names it: My Ubiquity's phone menu drawer, opened by a plain link with no
// aria-controls, stood open when a covered control had pop-ups looked for again, was marked, and the copy's phone
// menu did not open (Webflow clean test, 2026-12-23). PRESERVE_OFF=ownLayerByPress
export function keepOwnLayers([recorded, fresh, byPress, restStays, framesOut] = []) {
  let n = 0;
  // A window that is only another site's frame (a chat app's window) is not rescued because a press of ours opened
  // it: nothing in it can be kept, and left standing it covers what a visitor needs. Yellowbox Shoes' chat window,
  // opened by our press on its bubble, filled the phone's window; marked as in the way, it was given back at once,
  // the menu button stayed "covered", and the copy's phone menu did not open (2026-12-23). PRESERVE_OFF=frameWindowsOut
  // (A film's player is content, not another site's window: a play button that opens a film in a window over the
  // page is the page's own, and its window is given back like any other.)
  const film = (f) => { try { return !!(window.__pvFilm && window.__pvFilm(f)); } catch { return false; } };
  const framed = (e) => { if (framesOut === false) return false; const fs = e.tagName === 'IFRAME' ? [e] : [...e.querySelectorAll('iframe')]; return !!fs.length && !fs.some(film) && (e.tagName === 'IFRAME' || (e.innerText || '').trim().length < 40); };
  // (A layer a press adds to the page is kept hidden until that press, its own display in data-pv-hide: that hiding is
  // the recorder's and stays. Little Cup Coffee's first Instagram film window, marked a pop-up while it stood open in
  // mid-recording, was saved open over the whole phone page: black sections, films under a picture, 2026-12-23.)
  const show = (e) => { if (!e.hasAttribute('data-pv-hide') && /display:\s*none\s*!important/.test(e.getAttribute('style') || '')) e.style.removeProperty('display'); };
  const keep = (e) => { e.removeAttribute('data-preserve-promo'); show(e); n++; };
  if (fresh && byPress) for (const e of document.querySelectorAll('[data-preserve-promo][data-pv-at]')) { if (!e.__pvPromoWas && !framed(e)) keep(e); }
  // And once the presses are saved (`recorded`): a marked layer that a saved press changes, pressed from a control
  // outside it (the menu button; never the layer's own close button), is that control's layer.
  if (recorded && byPress) { let acts = []; try { acts = JSON.parse(document.getElementById('preserve-acts-data')?.textContent || '[]'); } catch {}
    for (const e of document.querySelectorAll('[data-preserve-promo][data-pv-at]')) { const id = e.getAttribute('data-pv-at');
      // (Not a layer that stood there as a pop-up before any press: a theme's shared backdrop, dimming the page behind
      // its newsletter pop-up at load, is also what the search button raises. Little Big Bikes' backdrop lost its
      // mark that way and the copy opened dimmed, with nothing to press on either layout, 2026-12-23.
      // PRESERVE_OFF=promoAtRestStays)
      if (restStays !== false && e.__pvPromoRest) continue;
      if (framed(e)) continue;
      if (acts.some((s) => s && s.ch && s.ch[id] && (s.t || []).some((t) => { const c = document.querySelector('[data-pv-at="' + t + '"]'); return c && !e.contains(c); }))) keep(e); } }
  for (const e of document.querySelectorAll('[data-preserve-promo][id]')) {
    if ((recorded && !e.hasAttribute('data-pv-at')) || (fresh && e.__pvPromoWas)) continue;
    let by = []; try { by = [...document.querySelectorAll(`[aria-controls~="${CSS.escape(e.id)}"],a[href="#${CSS.escape(e.id)}"]`)]; } catch {}
    by = by.filter((b) => !e.contains(b) && (!recorded || b.hasAttribute('data-pv-at')));
    if (!by.length) continue;
    keep(e);
  }
  return n;
}

export function markPromos() {
  // A pinned box that holds the site's way around (its logo linked to the home page, a search field, a menu) is the
  // site's header, not a pop-up, whatever else is in it (see where it is used).
  const holdsSiteWays = (e) => !!(e.querySelector('nav,[role="navigation"],[role="search"],input[type="search"],form[action*="search" i]') || [...e.querySelectorAll('a[href]')].some((a) => { try { const u = new URL(a.href); return u.origin === location.origin && u.pathname.replace(/\/$/, '') === '' && !u.search && a.querySelector('img,svg'); } catch { return false; } }));
  const OFFER = /\d+\s*%\s*off|\$\s*\d+\s*off|discount|free shipping|refer a friend|give \$|get \$\d+|save \d+%|promo code|coupon/i;
  const CLOSE = /^\s*(x|×|✕|✖|close)\s*$/i;
  // A part of a menu written with a role in place of the element: Buzzclear's phone menu is a pinned box, as large as the
  // window, inside <div role="navigation">. It stood open while pop-ups were looked for, was marked as one, and the copy's
  // menu button led to an empty page (Shopify, 2026-12-27). Not on Squarespace until a site check. window.__pvNoRoleMenu
  const inMenu = (e) => !window.__pvNoRoleMenu && !(window.Static && window.Static.SQUARESPACE_CONTEXT) && !!e.closest('[role="navigation"]');
  let n = 0;
  // A Klaviyo form pinned over the page (a flyout in a corner, a bar along an edge, its teaser) is a pop-up; one in the
  // page's flow is the store's own sign-up form and stays. Not on Squarespace, where they were never named.
  if (!(window.Static && window.Static.SQUARESPACE_CONTEXT)) for (const e of document.querySelectorAll('.needsclick[class*="kl-private-reset-css"], [class*="klaviyo-form"]')) {
    if (e.closest('[data-preserve-promo]')) continue;
    let top = null; for (let a = e; a && a !== document.body && a !== document.documentElement; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') top = a; }
    if (top && !holdsSiteWays(top)) { top.setAttribute('data-preserve-promo', ''); n++; }
  }
  // A box once marked stays one when it shrinks: Alia's "Mystery Discount" pop-up on Guests on Earth folds into a small
  // tab in the corner once it is shut, the same box ("alia-root-460795") written anew without our mark, and the tab
  // stood in the copy (Shopify held-back set, 2026-12-27). The names (ids) of marked boxes are remembered; a box of
  // that name still pinned to the window is marked again. Not on Squarespace until a site check. window.__pvNoPromoIds
  if (!(window.Static && window.Static.SQUARESPACE_CONTEXT) && !window.__pvNoPromoIds) {
    const ids = (window.__pvPromoIds ||= new Set());
    for (const e of document.querySelectorAll('[data-preserve-promo][id]')) if (e.id) ids.add(e.id);
    for (const id of ids) { const e = document.getElementById(id); if (e && !e.hasAttribute('data-preserve-promo') && /fixed|sticky/.test(getComputedStyle(e).position) && !holdsSiteWays(e)) { e.setAttribute('data-preserve-promo', ''); n++; } }
  }
  // A layer that opened by itself and takes every tap: whatever is under it can't be reached until it is dismissed (a
  // signup or prize pop-up an app adds, a consent wall). The dimmed-layer test below misses the ones whose outer box
  // is see-through with the backdrop inside it: Alia's "Try your luck" scratch card covered Besame Cosmetics' phone
  // page all through the capture, nothing under it could be pressed, and the Preserve's phone menu never opened
  // (first Shopify round, 2026-12-09). Found by asking the browser what a tap would land on at nine spots across the
  // window: when at least seven land in the same pinned layer, and that layer sits above the page (z-index of 100 or
  // more), holds a control (a button, a field, a link, a frame), is small beside the page and holds none of the
  // page's own landmarks, it is a pop-up. A pinned hero the page scrolls over, or a page built inside one pinned
  // box, is none of those.
  {
    const roots = new Map(), sealed = new Set(), inner = new Map(), all = document.body.querySelectorAll('*').length;
    const sqs = !!(window.Static && window.Static.SQUARESPACE_CONTEXT) || !!document.querySelector('.sqs-announcement-bar-dropzone,#siteWrapper,.sqs-layout');
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
      let root = null, top = null;
      const x = innerWidth * fx, y = innerHeight * fy;
      for (let a = document.elementFromPoint(x, y); a && a !== document.body && a !== document.documentElement; a = a.parentElement) { top = a; if (getComputedStyle(a).position === 'fixed') root = a; }
      // A pop-up whose pinned layer is drawn inside a component we can look into, with the words and fields handed in
      // from the page: no element of the page itself is pinned, so the walk above finds nothing. The tap is followed
      // into the component and back out the way the browser lays it out (handed-in part, the place it is shown in,
      // the component). A theme's own sign-up window, built this way, opened five seconds in: the live pictures had it
      // over the first screen, and the copy, which keeps only the page's own elements, had its form as a band across
      // the top of the page (Mackage, round 4, 2026-12-22). Not on Squarespace until a site check there.
      if (!root && !sqs) {
        let a = document.elementFromPoint(x, y);
        for (let d; a && a.shadowRoot && (d = a.shadowRoot.elementFromPoint(x, y)) && d !== a && a.shadowRoot.contains(d); a = d);
        for (; a && a !== document.body && a !== document.documentElement; a = a.assignedSlot || a.parentElement || a.getRootNode().host) {
          if (!(a.getRootNode() instanceof ShadowRoot) || getComputedStyle(a).position !== 'fixed') continue;
          let h = a.getRootNode().host; while (h && h.getRootNode() instanceof ShadowRoot) h = h.getRootNode().host;
          if (h && h !== document.body) { root = h; inner.set(h, a); }
        }
      }
      // A pop-up built inside a sealed component: the tap lands on the component, which itself is an empty box
      // somewhere else in the page (its pinned layer is inside, out of our reach). Alias Mae's sign-up form sat in one,
      // 0 pixels tall, and covered the phone page all through the capture (first Shopify round, 2026-12-09).
      if (!root && top && !top.children.length) { const r = top.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) { root = top; sealed.add(top); } }
      if (root) roots.set(root, (roots.get(root) || 0) + 1);
    }
    // Two things the first rule didn't allow for, both on Art Explora's newsletter pop-up (Webflow round 0, 2026-12-10:
    // it opens ten seconds in, stayed in the Preserve, and nothing under it could be pressed, the phone menu included):
    // - spots that land in another pinned layer (a cookie notice across the bottom third) say nothing about this one,
    //   so they come off the seven it needs (never below four);
    // - a designer's own pop-up sits inside the page's <main> (Webflow designers wrap the whole page in one). Inside
    //   <main> it counts only when it has a way to close it, and never on Squarespace, whose pop-ups are known by name.
    const total = [...roots.values()].reduce((a, b) => a + b, 0);
    // A pop-up over a backdrop of its own: an empty pinned layer the size of the window takes most of the taps, and
    // the pop-up, whose element may let taps through and take them in a box inside it, only the ones on that box. The
    // page under them can't be reached at all, yet neither passed the test above: a theme's holiday notice kept
    // Little Big Bikes' live page locked, and the check's live pictures at other widths carried a sign-up sheet the
    // copy rightly lacks (Shopify held-back stores, 2026-12-22). With such a backdrop under it, every tap landing in a
    // pinned layer, a pinned box above the backdrop that passes the rest of the test is its dialog, and the backdrop
    // goes with it. Not on Squarespace until a site check there.
    const zOf = (x) => +getComputedStyle(inner.get(x) || x).zIndex || 0;
    const drop = sqs || total < 9 ? null : [...roots.keys()].find((x) => { const r = x.getBoundingClientRect(); return !x.children.length && !x.shadowRoot && !sealed.has(x) && r.width * r.height >= innerWidth * innerHeight * 0.8 && getComputedStyle(x).pointerEvents !== 'none'; });
    const overDrop = (x) => !!drop && x !== drop && zOf(x) > zOf(drop);
    let dialogs = 0;
    const closer = (e) => [...e.querySelectorAll('*')].some((c) => CLOSE.test(c.textContent || '') || /close|dismiss/i.test((c.getAttribute('aria-label') || '') + ' ' + (c.getAttribute('alt') || '') + ' ' + (c.className?.toString?.() || '')));
    for (const [e, hits] of roots) {
      // The page's own landmarks, that is: a pop-up's dialog may be laid out with a header and a footer of its own
      // (Trustoo's sign-up pop-up, which opens on the first scroll: it stayed in Eastern Coffee Roasters' copy on both
      // sizes and the phone menu under it never opened; measuring thread, 2026-12-11). Not on Squarespace until a site check.
      const ownParts = (x) => !sqs && !!x.closest('[role="dialog"],[aria-modal="true"],dialog') && e.contains(x.closest('[role="dialog"],[aria-modal="true"],dialog'));
      // A sheet that asks the visitor to write something and can be closed (a chat service's message form, slid up
      // from a lower corner) is a pop-up at five spots of nine: B1 Bank's chat form opened by itself during the capture
      // and covered the phone copy from under the top bar to the bottom, six spots, one short (custom-built sites,
      // round 4, 2026-12-23). Not on Squarespace until a site check there. PRESERVE_OFF=formSheets (the capture
      // sets window.__pvNoFormSheets)
      const sheet = !sqs && !window.__pvNoFormSheets && !!e.querySelector('input:not([type="hidden"]):not([type="search"]),textarea') && closer(e);
      if ((!overDrop(e) && hits < (sheet ? 5 : Math.max(4, 7 - (total - hits)))) || e.closest('header,#header,nav,[data-preserve-promo],[data-preserve-ui]') || inMenu(e) || e.querySelector('main,nav') || [...e.querySelectorAll('header,footer')].some((x) => !ownParts(x))) continue;
      if (e.closest('main') && (sqs || !closer(e))) continue;
      // Nor the site's header with its phone menu open over the window: Primitive Skate's, built from plain boxes with
      // no <nav>, took every tap while its menu stood open, was marked here, and the phone copy had no header at all
      // (top-bar-not-held; Shopify working set, 2026-12-23). Not on Squarespace until a site check. PRESERVE_OFF is
      // not readable in the page: the rule is part of holdsSiteWays.
      if (!sqs && holdsSiteWays(e)) continue;
      const s = getComputedStyle(e);
      // A component that lets taps through itself and takes them inside (pointer-events: none on the element, a
      // window-sized layer within it): the taps above landed in it all the same. Consentmo's cookie sheet
      // (csm-cookie-consent, a common Shopify app) covered Chrome Industries' phone page all through the capture: no
      // press was ever tried and the phone menu never opened (Shopify measuring batch e, 2026-12-10).
      // Not on Squarespace until a site check there.
      // A sheet's layer may be set by the box that holds it rather than by itself (B1 Bank's chat form: "auto" on the
      // pinned box, the highest layer there is on its holder).
      const lift = (x) => { let z = 0; for (let a = x; a && a !== document.body; a = a.parentElement) z = Math.max(z, +getComputedStyle(a).zIndex || 0); return z; };
      // A theme's own sign-up window sits as low as it likes, there being nothing above it: 30 in the theme Cober
      // Collective and Koiyu use, whose window opened five seconds in over every live picture taken at another width. One
      // that takes every tap, asks for an e-mail address, can be closed and does not call itself a cart, a menu or an
      // account is one at any height. Not on Squarespace. window.__pvNoLowLetter (2026-12-30)
      const letter = !sqs && !window.__pvNoLowLetter && hits >= 7 && sheet && !!e.querySelector('input[type="email"],input[name*="email" i]') && !e.querySelector('input[type="password"]') && !/cart|menu|nav|search|account|login|filter/i.test(`${e.tagName} ${e.id} ${e.getAttribute('class') || ''}`);
      if ((!letter && !sealed.has(e) && !(+(inner.has(e) ? getComputedStyle(inner.get(e)) : s).zIndex >= 100) && !(sheet && lift(e) >= 100)) || s.visibility === 'hidden' || (s.pointerEvents === 'none' && (sqs || (!e.shadowRoot && !sealed.has(e) && !overDrop(e))))) continue;
      const inside = e.querySelectorAll('*').length;
      // A window that tells the browser it is one (a dialog that takes the page over) may be up to half the page's
      // elements: the phone field of Mackage's sign-up window carries a list of every country, 1,263 elements of the
      // page's 3,677. A page built inside one pinned box does not call itself a dialog. Not on Squarespace until a site check.
      const modal = !sqs && e.matches('dialog,[role="dialog"][aria-modal="true"]');
      // Such a sheet's phone field may carry a list of every country too (B1 Bank: 1,287 of the page's 2,220).
      if (inside > Math.max(80, all * (modal ? 0.5 : sheet ? 0.6 : 0.25))) continue;
      if (e.tagName !== 'IFRAME' && !e.shadowRoot && !sealed.has(e) && !e.querySelector('button,[role="button"],input,textarea,select,a[href],iframe')) continue;
      e.setAttribute('data-preserve-promo', ''); n++; if (overDrop(e)) dialogs++;
    }
    // (Not the veil of the page's own menu or cart, open at that moment: LeTAO's "NavDrawerOverlay" went with a sign-up
    // sheet, and the page beside the copy's open phone menu was not veiled, 2026-12-27.)
    if (dialogs && !drop.closest('[data-preserve-promo]') && (window.__pvNoRoleMenu || !(/nav|menu|drawer|cart/i.test(`${drop.id} ${drop.getAttribute('class') || ''}`) || menuVeil(drop)))) { drop.setAttribute('data-preserve-promo', ''); n++; }
  }
  // A notice bar across the very top of the page that visitors can close (Lantern's "It's official" bar with its "Close
  // Notification" button, 2026-12-09, gap 158: kept in the Preserve, page pushed down by its height). Squarespace's own
  // announcement bar is in OVERLAY_SELECTORS, and its header sums count it, so Squarespace pages are left to that. The
  // bar is pressed closed as a visitor would, so the site's own code takes it away and gives back the space it pushed
  // the page down by (Lantern's script pads <main> and the header by the bar's height); marked too, in case it only hides.
  if (!window.Static?.SQUARESPACE_CONTEXT && !document.querySelector('.sqs-announcement-bar-dropzone,#siteWrapper,.sqs-layout')) {
    const CLOSER = /^(close|dismiss|hide)\b/i, MARKS = /^\s*(x|×|✕|✖|close)\s*$/i;
    for (const b of document.querySelectorAll('button,[role="button"]')) {
      const lab = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '')).trim();
      if (!(lab ? CLOSER.test(lab) : MARKS.test(b.textContent || ''))) continue;
      const br = b.getBoundingClientRect(); if (!br.width || !br.height || b.closest('[role="dialog"],[aria-modal="true"],[data-preserve-promo]')) continue;
      // The bar: the outermost box around the button that starts at the very top of the page, is (nearly) as wide as
      // the window, is no taller than four tenths of it, and is a notice, not the site's header (no menu, no more than
      // three links, some words of its own).
      let bar = null;
      for (let a = b.parentElement; a && a !== document.body; a = a.parentElement) {
        const r = a.getBoundingClientRect();
        if (r.height > innerHeight * 0.4) break;
        if (a.querySelector('nav,[role="navigation"],input,select,textarea,iframe,video') || a.querySelectorAll('a[href]').length > 3) break;
        if (r.top + scrollY <= 2 && r.width >= innerWidth * 0.9 && (a.innerText || '').replace(b.innerText || '', '').trim().length >= 15) bar = a;
      }
      if (!bar) continue;
      bar.setAttribute('data-preserve-promo', ''); n++;
      try { b.click(); } catch {}
    }
  }
  const SQS = !!(window.Static && window.Static.SQUARESPACE_CONTEXT) || !!document.querySelector('.sqs-announcement-bar-dropzone,#siteWrapper,.sqs-layout');
  const COOKIES = /\bcookies?\b/i, CONSENT = /accept|agree|consent|privacy|preferences|decline|reject|got it|allow|manage|akzeptier|ablehn|zustimm|einverstanden|datenschutz|refuser|aceptar|rechazar|accetta|rifiuta|weiger|akkoord|toestaan|godkänn|afvis|tillad/i;
  // The veil of the page's own menu or cart while that stands open is no modal's: Minimad Things' "NavDrawerOverlay" was
  // marked when pop-ups were looked for with the phone menu open, and was gone beside the copy's menu (Shopify,
  // 2026-12-28). Named as one, and with a panel of links or a cart open in the window. Not on Squarespace.
  function menuVeil(e) {
    const named = /nav|menu|drawer|cart/i; if (window.__pvNoRoleMenu || e.querySelector('a,button,input,iframe')) return false;
    // One that is not named so (Yellowbox's "page-shade") is the menu's when the panel stands clear above it: a pop-up's
    // dimmer lies over the menu too.
    const own = named.test(`${e.id} ${e.getAttribute('class') || ''}`); if (!own && window.__pvNoShadeBeside) return false;
    return [...document.querySelectorAll('[id*="nav" i],[id*="menu" i],[id*="drawer" i],[id*="cart" i],[class*="drawer" i],[class*="menu" i]')].some((m) => {
      if (m === e || m.contains(e) || !/fixed|absolute/.test(getComputedStyle(m).position) || m.querySelectorAll('a[href]').length < 3 || !m.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
      const b = m.getBoundingClientRect(), w = Math.min(b.right, innerWidth) - Math.max(b.left, 0), h = Math.min(b.bottom, innerHeight) - Math.max(b.top, 0); if (!(w >= Math.min(200, innerWidth * 0.4) && h >= innerHeight * 0.4)) return false;
      if (own) return true;
      // (Something else may cover part of the panel, a loyalty app's prompt say; the dimmer itself may not.)
      const pts = [0.25, 0.5, 0.75].map((f) => document.elementFromPoint(Math.max(b.left, 0) + w / 2, Math.max(b.top, 0) + h * f));
      return pts.some((x) => m.contains(x)) && !pts.includes(e);
    });
  }
  // The box such a layer dims the page for, where the two stand side by side: an owner's own offer pop-up, written as an
  // empty dimmed layer and a dialog beside it, lost only the layer, and its dialog stood at the foot of the copy as
  // plain content, 285 px of it (cause list, 2026-12-30). A pinned box above the layer that calls itself a dialog, can be
  // closed and holds no way around the site goes with its layer. Every platform. window.__pvNoDimDialog
  function dialogOver(dim, z) {
    if (window.__pvNoDimDialog) return 0;
    let k = 0;
    for (const d of document.querySelectorAll('[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog')) {
      const c = getComputedStyle(d), r = d.getBoundingClientRect();
      if (d.closest('[data-preserve-promo],header,#header,nav') || c.position !== 'fixed' || c.display === 'none' || c.visibility === 'hidden' || !r.width || !r.height || (+c.zIndex || 0) < z) continue;
      if (d.contains(dim) || inMenu(d) || holdsSiteWays(d)) continue;
      if (![...d.querySelectorAll('button,[role="button"],a')].some((x) => CLOSE.test(x.textContent || '') || /close|dismiss/i.test((x.getAttribute('aria-label') || '') + ' ' + (x.getAttribute('class') || '')))) continue;
      d.setAttribute('data-preserve-promo', ''); k++;
    }
    return k;
  }
  for (const e of document.querySelectorAll('body *')) {
    const s = getComputedStyle(e);
    if (s.position !== 'fixed' || s.display === 'none' || e.closest('header,#header,[data-preserve-promo]') || inMenu(e)) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // A layer over the whole window that dims the page behind it is a modal someone has to dismiss: a signup or
    // rewards popup (Borrachito's, whose content is a frame from another host) or an age check (Dreamsake). It is
    // the site's way in, not its design.
    const bg = s.backgroundColor.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
    // The browser reports some colours in the newer notation (color(srgb 0 0 0 / 0.3), where the theme mixes colours):
    // read too, or the backdrop of a theme's own pop-up was no dimmed layer to us. Not on Squarespace until a site check.
    const bgNew = !bg && !SQS ? s.backgroundColor.match(/^color\(\s*[\w-]+\s+[^/)]+(?:\/\s*([\d.]+)(%?))?\s*\)$/) : null;
    const alpha = bg ? (bg[4] === undefined ? 1 : +bg[4]) * +s.opacity : bgNew ? (bgNew[1] === undefined ? 1 : +bgNew[1] * (bgNew[2] ? 0.01 : 1)) * +s.opacity : 0;
    if (r.width * r.height >= innerWidth * innerHeight * 0.8 && alpha >= 0.3 && alpha <= 0.95 && !(!SQS && menuVeil(e))) { e.setAttribute('data-preserve-promo', ''); n++; if (!e.children.length) n += dialogOver(e, +s.zIndex || 0); continue; }
    // A layer over the whole window that holds nothing but a consent app's boxes is that app's holder: dimmed more
    // lightly than the modal rule above asks, it stayed in the live reference pictures after the notice inside it was
    // hidden by name, and Eddie Rocket's copy read as differing over the whole first screen (consent.studio, 2026-12-15).
    if (r.width * r.height >= innerWidth * innerHeight * 0.8 && e.children.length) {
      const shown = [...e.children].filter((c) => { const b = c.getBoundingClientRect(); return b.width && b.height && getComputedStyle(c).visibility !== 'hidden'; });
      if (shown.length && shown.every((c) => c.hasAttribute('data-preserve-promo') || (/cookie|consent/i.test(c.className?.toString?.() || '') && COOKIES.test(c.innerText || '') && c.querySelector('button,[role="button"],a')))) { e.setAttribute('data-preserve-promo', ''); n++; continue; }
    }
    // A pinned layer over the whole window that lets taps through itself and only places a box inside it (a consent
    // box held in a window-sized, see-through holder: flora.ai's "Cookie preferences", gap row 190, kept on every
    // screen of the copy) is as big as what it shows, not as big as its holder.
    let area = r.width * r.height;
    if (area > innerWidth * innerHeight * 0.5 && s.pointerEvents === 'none' && e.children.length) {
      const boxes = [...e.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width && b.height);
      if (boxes.length) area = (Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left))) * (Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.top)));
    }
    if (area > innerWidth * innerHeight * 0.5) continue;
    // A notice that keeps its words inside a sealed part of its own (a consent app's box whose element is empty to the
    // page: route.com's "Cookie Settings" box stayed in the live reference pictures, and the copy, rightly without it,
    // was held for a first screen that differs; 2026-12-13). Its words and buttons are read from inside.
    const inner = e.shadowRoot && !e.children.length ? e.shadowRoot : null;
    const innerText = () => { let t = ''; const w = document.createTreeWalker(inner, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (!/^(STYLE|SCRIPT|OPTION)$/.test(n.parentElement?.tagName || '')) t += n.nodeValue + ' '; return t.replace(/\s+/g, ' '); };
    const text = (inner ? innerText() : e.innerText || '').trim();
    // A cookie notice from a consent app we have no name for: pinned, under half the window, says "cookies" and has a
    // button (Avada's bar across a third of Besame Cosmetics' phone page, 2026-12-09).
    if (text && text.length < (inner ? 2000 : 800) && COOKIES.test(text) && CONSENT.test(text) && s.visibility !== 'hidden' && (inner || e).querySelector('button,[role="button"],a')) { e.setAttribute('data-preserve-promo', ''); n++; continue; }
    // The small pinned control a consent app leaves behind once its notice is answered or hidden: no words, only
    // buttons whose spoken labels are all about cookies or consent (consent.studio's two round buttons, "Open cookie
    // preferences" and "Open cookie overview", stayed in the corner of Eddie Rocket's copy; gap row 179). Pressing
    // one can only open the consent app's own windows, which the copy does not carry. Parts of the holder that are
    // not showing (the app's closed windows) don't count.
    if (!inner && !text && area < innerWidth * innerHeight * 0.03 && s.visibility !== 'hidden') {
      const btns = [...e.querySelectorAll('button,[role="button"],a')].filter((b) => b.getBoundingClientRect().width);
      const said = (b) => (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
      if (btns.length && btns.length <= 4 && btns.every((b) => /\bcookies?\b|\bconsent\b/i.test(said(b))) && ![...e.querySelectorAll('input,video,iframe,img')].some((x) => x.getBoundingClientRect().width)) { e.setAttribute('data-preserve-promo', ''); n++; continue; }
    }
    const closeBtn = () => [...e.querySelectorAll('*')].some((c) => CLOSE.test(c.textContent || '') || /close|dismiss/i.test(c.getAttribute('aria-label') || '') || /close|dismiss/i.test(c.className?.toString?.() || ''));
    // A pinned sign-up box: asks for an email address and has a way to close it (Escale Designs' "Get on our email
    // list", a third of the phone screen and so past the small-offer size below; Shopify round 1). A sign-up form
    // that is part of the page has no close button. Not on Squarespace for now, where its own pop-up is known by name.
    // (Not the site's header, see below: Primitive Skate's phone header, with a sign-up field in its shut menu drawer,
    // was still dropped whole by this rule; Shopify working set, 2026-12-23.)
    const siteHeader = () => !SQS && holdsSiteWays(e);
    if (!SQS && s.visibility !== 'hidden' && text && text.length < 600 && e.querySelector('input[type="email"],input[name*="email" i]') && closeBtn() && !siteHeader()) { e.setAttribute('data-preserve-promo', ''); n++; continue; }
    // The question a store asks by where the visitor sits, "you seem to be in the United States, go to our US site?":
    // pinned, a line or two, a link to the same name under another ending and a button that says no. It speaks to the
    // capture's own whereabouts, not to the page, and covered the header all the way down (Premiata, premiata.eu to
    // premiata.us, 2026-12-28). Any language: the addresses decide, not the words.
    if (!SQS && !window.__pvNoSisterStore && s.visibility !== 'hidden' && text && text.length < 300 && !siteHeader()) {
      const label = (h) => String(h || '').replace(/^www\d?\./, '').split('.')[0], here = location.hostname.replace(/^www\d?\./, '');
      const acts = [...e.querySelectorAll('a[href],button,[role="button"]')].filter((b) => b.getBoundingClientRect().width);
      const away = acts.filter((b) => b.tagName === 'A' && /^http/.test(b.protocol) && b.hostname.replace(/^www\d?\./, '') !== here && label(b.hostname) === label(here));
      const home = acts.some((b) => b.tagName === 'A' && b.hostname.replace(/^www\d?\./, '') === here && !/^#/.test(b.getAttribute('href') || ''));   // the site's own links: a header
      if (label(here).length > 2 && away.length && !home && acts.length <= 4 && acts.some((b) => b.tagName !== 'A')) { e.setAttribute('data-preserve-promo', ''); n++; continue; }
    }
    // An advert pinned near the bottom of the window, above everything else, that can be closed and leads only to other
    // sites: an ad service's card on Back to the Future's film pages changes with every visit, was no "offer" by its
    // words, and so stood in the live pictures and controls the copy was judged by (2026-12-29). Any platform. Its
    // links decide: one to a page of this site, a field to fill in, or a film, map or player makes it something else.
    if (!window.__pvNoAdCard && area <= innerWidth * innerHeight * 0.2 && area >= 2000 && +s.zIndex >= 1000 && s.visibility !== 'hidden' && r.top + r.height / 2 > innerHeight * 0.55 && r.top < innerHeight) {
      const to = [...e.querySelectorAll('a[href]')], host = location.hostname.replace(/^www\./, '');
      if (to.length && to.every((x) => /^https?:$/.test(x.protocol) && x.hostname.replace(/^www\./, '') !== host) && !e.querySelector('input,textarea,select,iframe,video,audio,nav') && closeBtn() && !holdsSiteWays(e)) { e.setAttribute('data-preserve-promo', ''); n++; continue; }
    }
    if (area > innerWidth * innerHeight * 0.2 || !text || text.length > 200 || !OFFER.test(text)) continue;
    if (!closeBtn()) continue;
    // A pinned box that holds the site's way around (its logo linked to the home page, a search field, a menu) is the
    // site's header, whatever its message strip says: one built from plain boxes, with "Free shipping on orders
    // $120+" in the strip and a close button in its shut menu drawer, was dropped whole from Primitive Skate's phone
    // copy (Shopify held-back stores, 2026-12-22). Not on Squarespace until a site check there.
    if (siteHeader()) continue;
    e.setAttribute('data-preserve-promo', ''); n++;
  }
  // A cookie notice drawn wholly inside a component we can look into, by an element of the page that is not pinned
  // itself (the pinned box is inside): the loop above, which goes by the page's own pinned elements, never meets it.
  // Axeptio's "Cookies Notice" stayed in the live pictures of Mackage's first screen (round 4, 2026-12-22). Same test
  // as for the others: pinned, under half the window, says "cookies", has a consent word and a button.
  // Not on Squarespace until a site check there.
  if (!SQS) for (const h of document.querySelectorAll('body *')) {
    const root = h.shadowRoot; if (!root || h.children.length || h.closest('header,#header,[data-preserve-promo]') || getComputedStyle(h).position === 'fixed') continue;
    const boxes = [...root.querySelectorAll('*')].filter((x) => { const xs = getComputedStyle(x); return xs.position === 'fixed' && xs.display !== 'none' && xs.visibility !== 'hidden'; });
    // As big as what it shows: a holder with no size of its own, or a window-sized one that lets taps through, counts
    // by the largest box inside it that takes taps.
    const area = (x) => { const q = x.getBoundingClientRect(); return q.width * q.height; };
    const size = (x) => (area(x) && (getComputedStyle(x).pointerEvents !== 'none' || !x.children.length)) ? area(x) : Math.max(0, ...[...x.querySelectorAll('*')].filter((c) => getComputedStyle(c).pointerEvents !== 'none' && getComputedStyle(c).visibility !== 'hidden').map(area));
    const sizes = boxes.map(size).filter((v) => v > 0);
    if (!sizes.length || Math.max(...sizes) > innerWidth * innerHeight * 0.5) continue;
    let t = ''; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let x = w.nextNode(); x; x = w.nextNode()) if (!/^(STYLE|SCRIPT|OPTION)$/.test(x.parentElement?.tagName || '')) t += x.nodeValue + ' ';
    t = t.replace(/\s+/g, ' ').trim();
    if (t && t.length < 2000 && COOKIES.test(t) && CONSENT.test(t) && root.querySelector('button,[role="button"],a')) { h.setAttribute('data-preserve-promo', ''); n++; }
  }
  // A chat service's bubble: a small box an add-on pins in a lower corner of the window, above everything, with
  // nothing in it but the service's own frame. It is no part of the design, it comes up when it likes (Landbot's
  // "proactive" message on WePropel showed some seconds in, so the live pictures lacked it and the copy had it), and
  // pinned over the page it takes the presses meant for what is under it: the copy was held for slideshow dots that
  // work, covered by the bubble (2026-12-23). Known by shape, not by name: pinned, under a fifth of the window, in a
  // lower corner, a very high layer, no words or pictures of the page's own, only frames, and none of them a film,
  // a map or a music player. Not on Squarespace until a site check there. PRESERVE_OFF=chatBubble (the capture sets
  // window.__pvNoChat, so the copy keeps the bubble as before)
  if (!SQS && !window.__pvNoChat) for (const f of document.querySelectorAll('iframe')) {
    let e = null; for (let a = f.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') e = a;
    if (!e && getComputedStyle(f).position === 'fixed') e = f;
    if (!e || e.hasAttribute('data-preserve-promo') || e.closest('header,#header,nav,main,[data-preserve-promo],[data-preserve-ui]') || inMenu(e)) continue;
    const s = getComputedStyle(e); let r = e.getBoundingClientRect(), area = r.width * r.height;
    // Pinned at a point with no size of its own, its frames hanging off it (Bambuser's chat on Mackage: a round button
    // and an "Ask our in-store team" box; the phone copy kept their empty outline): as big as the frames that show.
    if (area < 4 && !window.__pvNoChatPoint) {
      const q = (e === f ? [f] : [...e.querySelectorAll('iframe')]).filter((x) => getComputedStyle(x).visibility !== 'hidden').map((x) => x.getBoundingClientRect()).filter((x) => x.width > 4 && x.height > 4);
      if (q.length) { const l = Math.min(...q.map((x) => x.left)), t = Math.min(...q.map((x) => x.top)); r = new DOMRect(l, t, Math.max(...q.map((x) => x.right)) - l, Math.max(...q.map((x) => x.bottom)) - t); area = q.reduce((n2, x) => n2 + x.width * x.height, 0); }
    }
    if (s.display === 'none' || s.visibility === 'hidden' || area < 900 || area > innerWidth * innerHeight * 0.2 || !(+s.zIndex >= 10000)) continue;
    // In a lower corner: its middle in the lower part of the window, one side near a side of the window and the
    // other not (a strip across the whole bottom is something else).
    const near = innerWidth * 0.15, atL = r.left < near, atR = innerWidth - r.right < near;
    if (r.top + r.height / 2 < innerHeight * 0.55 || atL === atR) continue;
    const frames = e === f ? [f] : [...e.querySelectorAll('iframe')];
    if (frames.some((x) => /youtube|youtu\.be|vimeo|wistia|loom\.com|google\.[a-z.]+\/maps|maps\.google|spotify|soundcloud|mapbox/i.test(x.getAttribute('src') || ''))) continue;
    if (e !== f && ((e.innerText || '').trim() || e.querySelector('img,picture,video,svg,canvas,a[href],input,textarea,select'))) continue;
    e.setAttribute('data-preserve-promo', ''); n++;
    // (Where that service lives in the page: the part under <body> that holds its frames and nothing of the site's.)
    { let home = f; while (home.parentElement && home.parentElement !== document.body) home = home.parentElement; if (home !== f && home.parentElement === document.body && !(home.innerText || '').trim() && !home.querySelector('header,nav,main,img,a[href]')) (window.__pvChatHomes ||= new Set()).add(home); }
  }
  // The window that service opens later is the same thing, whatever its size: Guests on Earth's chat came up over the
  // whole phone page while we recorded, its bubble long set aside, every control at the top counted as covered, and the
  // copy's phone menu did nothing (Shopify working set, 2026-12-29). PRESERVE_OFF=chatWindow (window.__pvNoChatWin)
  if (!SQS && window.__pvChatHomes && !window.__pvNoChatWin) for (const home of window.__pvChatHomes) for (const f of home.isConnected ? home.querySelectorAll('iframe') : []) {
    if (f.closest('[data-preserve-promo]')) continue;
    let e = null; for (let a = f; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') e = a;
    const r = f.getBoundingClientRect(); if (!e || r.width * r.height < 900 || !f.checkVisibility({ visibilityProperty: true })) continue;
    e.setAttribute('data-preserve-promo', ''); n++;
  }
  // An add-on's floating button drawn in the page itself: a chat bubble, an accessibility tool's button, a loyalty
  // launcher, a "Reviews" tab on the window's side (Re:amaze on Yellowbox, iubenda on Premiata, Avada Joy on SoccerMaxx,
  // Judge.me on Glacier; Shopify working set). Each opens a panel the add-on fetches when pressed, so it can never work
  // in a copy, and a dead button pinned over every screen reads as broken; Jeremy decided 2026-12-24 that they are left
  // out like marketing pop-ups. Known by where it comes from, not by a list of services: a small pinned box at a side
  // or the bottom of the window, below the top of it, that is no part of the page's own layout (its place under <body>
  // takes no room, or the platform marks it as an add-on's block), is not a link to a page, holds none of the site's
  // ways around, and carries the name of a script the page loads from somewhere else (or says what such a tool says).
  // Not on Squarespace until a site check there. PRESERVE_OFF=appButtons (the capture sets window.__pvNoAppBtn)
  if (!SQS && !window.__pvNoAppBtn) {
    const PLAIN = new Set(['button', 'widget', 'float', 'floating', 'fixed', 'wrapper', 'container', 'icon', 'left', 'right', 'bottom', 'launcher', 'trigger', 'only', 'default', 'base', 'root', 'main', 'open', 'close', 'closed', 'show', 'hide', 'hidden', 'visible', 'active', 'theme', 'shop', 'store', 'static', 'assets', 'asset', 'cdn', 'www', 'app', 'apps', 'api', 'web', 'site', 'page', 'pages', 'files', 'file', 'image', 'images', 'media', 'video', 'script', 'scripts', 'style', 'styles', 'font', 'fonts', 'shopify', 'webflow', 'google', 'googleapis', 'gstatic', 'googletagmanager', 'facebook', 'cloudfront', 'cloudflare', 'amazonaws', 'jsdelivr', 'unpkg', 'akamai', 'fastly', 'azureedge', 'website', 'global', 'modal', 'alert', 'content', 'section', 'block', 'item', 'link', 'text', 'label', 'header', 'footer', 'body', 'html', 'true', 'false', 'none', 'auto', 'custom', 'click', 'data', 'anchored', 'position', 'desktop', 'mobile', 'bundle', 'index', 'loader', 'embed', 'core', 'vendor', 'vendors', 'runtime', 'chunk', 'polyfill', 'polyfills', 'jquery', 'slider', 'swiper', 'player', 'popup', 'analytics', 'pixel', 'tracking', 'init', 'config', 'common', 'module', 'modules', 'lazy', 'load', 'icons', 'cart', 'menu', 'search', 'scroll', 'toggle', 'sound', 'cookie', 'cookies', 'point', 'points', 'inline', 'calculator']);
    const words = (t) => String(t || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !PLAIN.has(w));
    const own = location.hostname.replace(/^www\./, '').split('.').slice(-2).join('.');
    let outside = null;
    const outsideNames = () => { if (outside) return outside; outside = new Set();
      const urls = [...document.querySelectorAll('script[src],iframe[src],link[rel~="stylesheet"][href]')].map((x) => x.src || x.href);
      try { for (const en of performance.getEntriesByType('resource')) if (/script|link|iframe|css/.test(en.initiatorType) || /\.(js|css)(\?|$)/.test(en.name)) urls.push(en.name); } catch { /* none */ }
      for (const raw of urls) { let u; try { u = new URL(raw, location.href); } catch { continue; } if (!/^https?:$/.test(u.protocol)) continue;
        const away = !(u.hostname === own || u.hostname.endsWith('.' + own));
        if (away) for (const w of u.hostname.split('.').slice(0, -1)) for (const x of words(w)) outside.add(x);
        // …and the file's own name, where the host's is too short to tell (static.joy.so/avada-joy.min.js, SoccerMaxx).
        if (away && /\.js$/i.test(u.pathname)) for (const x of words(u.pathname.split('/').pop().replace(/\.[a-f0-9]{8,}\./i, '.'))) outside.add(x);
        // The platform's own delivery network serves add-ons from a folder named for each (…/extensions/<id>/<name>/…).
        const m = u.pathname.match(/\/extensions\/[^/]+\/([^/]+)\//); if (m) for (const x of words(m[1])) outside.add(x);
      }
      return outside; };
    const SAYS = /\b(chat|live ?chat|messenger|accessibility|a11y|rewards?|loyalty)\b/i;
    for (const e of document.querySelectorAll('body *')) {
      const s = getComputedStyle(e); if (s.position !== 'fixed' || s.display === 'none') continue;
      // One still waiting to be shown (BotPenguin's chat launcher on a Webflow site stays visibility:hidden for its
      // first quarter minute, came in after the pop-ups were looked for and was saved as an entrance; Webflow working
      // set, 2026-12-25) counts only by the name of an outside script, below. window.__pvNoAppBtnUnseen
      const unseen = s.visibility === 'hidden' || +s.opacity < 0.1; if (unseen && window.__pvNoAppBtnUnseen) continue;
      const addOn = e.closest('.shopify-app-block,[id^="shopify-block-"]');   // a hint that adds: the platform's own mark on an add-on's block
      if (e.hasAttribute('data-preserve-promo') || e.closest('[data-preserve-promo],[data-preserve-ui]') || (!addOn && (e.closest('header,#header,nav,main,footer') || inMenu(e)))) continue;
      let r = e.getBoundingClientRect();
      // A holder that takes no room of its own, its button laid out inside it: as large as what shows in it. And the
      // field of a chat window still shut is none (Ivankyo's Messenger button, 2026-12-30). window.__pvNoAppBtnHolder
      const showing = (x) => x.checkVisibility({ visibilityProperty: true, opacityProperty: true }), holder = addOn && !window.__pvNoAppBtnHolder;
      if (holder && (r.width < 20 || r.height < 20)) {
        const b = [...e.querySelectorAll('*')].slice(0, 400).filter((x) => showing(x)).map((x) => x.getBoundingClientRect()).filter((q) => q.width >= 20 && q.height >= 20);
        if (b.length) { const l = Math.min(...b.map((q) => q.left)), t = Math.min(...b.map((q) => q.top)); r = new DOMRect(l, t, Math.max(...b.map((q) => q.right)) - l, Math.max(...b.map((q) => q.bottom)) - t); }
      }
      if (r.width < 20 || r.height < 20 || r.width > 240 || r.height > 240 || r.width * r.height > innerWidth * innerHeight * 0.05) continue;
      if (r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) continue;
      if (!(r.left < 48 || innerWidth - r.right < 48 || innerHeight - r.bottom < 48) || r.top + r.height / 2 < innerHeight * 0.3) continue;
      if ([...(e.matches('a[href]') ? [e] : []), ...e.querySelectorAll('a[href]')].some((a) => !/^(#|javascript:|$)/i.test(a.getAttribute('href').trim()))) continue;
      if ([...e.querySelectorAll('input,textarea,select,video,nav,form')].some((x) => !holder || showing(x)) || holdsSiteWays(e)) continue;
      if (!(e.matches('button,[role="button"]') || e.querySelector('button,[role="button"],svg,img,a') || s.cursor === 'pointer')) continue;
      let top = e; while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
      const ts = getComputedStyle(top);
      if (!addOn && !(top === e || ts.position === 'fixed' || ts.position === 'absolute' || top.getBoundingClientRect().height < 4)) continue;
      const names = new Set(); for (let a = e; a && a !== document.body; a = a.parentElement) for (const w of words((a.id || '') + ' ' + (a.getAttribute('class') || ''))) names.add(w);
      for (const c of [...e.querySelectorAll('[id],[class]')].slice(0, 12)) for (const w of words((c.id || '') + ' ' + (c.getAttribute('class') || ''))) names.add(w);
      const said = [e, ...e.querySelectorAll('[aria-label],[title]')].map((x) => (x.getAttribute('aria-label') || '') + ' ' + (x.getAttribute('title') || '')).join(' ') + ' ' + (e.innerText || '').slice(0, 80);
      const out = outsideNames();
      const named = [...names].some((w) => out.has(w));
      if (unseen ? !named : !(addOn || named || (SAYS.test(said) && (e.querySelector('iframe') || [...names].some((w) => SAYS.test(w)))))) continue;
      e.setAttribute('data-preserve-promo', ''); e.setAttribute('data-pv-appbtn', ''); n++;
    }
  }
  // A chat service's launcher drawn in the page itself, with no frame (Glia's "Let's talk!" tab on B1 Bank's phone page:
  // pinned in the lower right, in the highest layer; pressing it opens the service's chat on the live page, and the
  // check held the copy because the press did nothing there; custom-built sites, round 5, 2026-12-23). A small pinned
  // box in a lower corner, in a very high layer, around a control that opens a dialog and is named for talking, with
  // no link, field or film in it. Marked like a chat bubble. PRESERVE_OFF=chatBubble
  if (!SQS && !window.__pvNoChat) for (const b of document.querySelectorAll('[aria-haspopup="dialog"],[aria-haspopup="true"]')) {
    let e = null; for (let a = b; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') { e = a; break; }
    if (!e || e.hasAttribute('data-preserve-promo') || e.closest('header,#header,nav,main,[data-preserve-promo],[data-preserve-ui]') || inMenu(e)) continue;
    const lab = ((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '')).replace(/\s+/g, ' ').trim();
    if (!/\b(chat|talk|message|help|support|ask|question)/i.test(lab)) continue;
    const r = e.getBoundingClientRect(), area = r.width * r.height;
    if (area < 400 || area > innerWidth * innerHeight * 0.08) continue;
    const near = innerWidth * 0.15, atL = r.left < near, atR = innerWidth - r.right < near;
    if (r.top + r.height / 2 < innerHeight * 0.55 || atL === atR) continue;
    let z = 0; for (let a = e; a && a !== document.documentElement; a = a.parentElement) z = Math.max(z, +getComputedStyle(a).zIndex || 0);
    if (z < 1000 || e.querySelector('a[href],input,textarea,select,video,canvas')) continue;
    e.setAttribute('data-preserve-promo', ''); n++;
  }
  // A feedback service's tab: an add-on's own element put at the end of the page (a name with a dash, under <body>),
  // drawing a small control pinned to a side of the window inside its sealed part. New York Cares' live phone page
  // showed Usersnap's "Feedback" tab (<us-button>) on the right edge some visits and not others; the copy rightly had
  // none, and the check held two screens as "empty in the copy" where it stood (custom-built sites, round 4,
  // 2026-12-23). Marked like a chat bubble. Not on Squarespace until a site check there. PRESERVE_OFF=chatBubble
  if (!SQS && !window.__pvNoChat) for (const h of document.body.children) {
    if (!h.tagName.includes('-') || !h.shadowRoot || h.hasAttribute('data-preserve-promo')) continue;
    const pinned = [...h.shadowRoot.querySelectorAll('*')].filter((x) => { const s = getComputedStyle(x); return s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden'; });
    if (!pinned.length) continue;
    const at = (x) => { const r = x.getBoundingClientRect(); return r.width * r.height > 0 && r.width * r.height < innerWidth * innerHeight * 0.2 && (r.left < 4 || innerWidth - r.right < 4 || r.top + r.height / 2 > innerHeight * 0.55); };
    // (Only the pinned parts that take up room are weighed: Usersnap's tab also keeps an empty pinned holder, nothing by
    // nothing, and with it counted the tab was never marked; New York Cares, round 6, 2026-12-24.)
    const shown = pinned.filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    // (Or a sheet along the window's edge that asks for an address: larger than a tab, and no less a pop-up.)
    const asks = !window.__pvNoSealedSheet && !!h.shadowRoot.querySelector('input[type="email"],input[name*="email" i],input[placeholder*="email" i]');
    const sheet = (x) => { const r = x.getBoundingClientRect(); return r.width * r.height < innerWidth * innerHeight * 0.6 && (r.top < 4 || innerHeight - r.bottom < 24 || r.left < 4 || innerWidth - r.right < 4); };
    if (shown.length && shown.every((x) => at(x) || (asks && sheet(x)))) { h.setAttribute('data-preserve-promo', ''); n++; }
  }
  // A marked pop-up whose own style attribute outranks any stylesheet (Alias Mae's sign-up form: style="all: initial
  // !important") stays on screen however we hide marked ones: it covered the live page in the check's pictures and
  // every press at capture (Shopify round 1). Its own attribute is the one place that can hide it.
  for (const e of document.querySelectorAll('[data-preserve-promo]')) {
    const st = e.style; if (!st) continue;
    if (['all', 'display', 'visibility'].some((k) => st.getPropertyPriority(k) === 'important') && st.getPropertyValue('display') !== 'none') st.setProperty('display', 'none', 'important');
  }
  // What a window we set aside did to the rest of the page goes with it: while it is open its code marks everything beside
  // it as hidden and closed to the pointer (react-focus-on's data-focus-on-hidden with a rule of its own; Radix's
  // data-aria-hidden, and pointer-events on <body>). Guests on Earth's chat opened by itself in the middle of a capture:
  // the window was dropped, the header stayed closed to the pointer, seven of its buttons were tried and its menus and
  // search did nothing in the copy (Shopify working set, 2026-12-29). Left alone while a window of the site's own is open.
  // PRESERVE_OFF=promoHides (window.__pvNoPromoHides)
  if (!SQS && !window.__pvNoPromoHides) {
    const HID = '[data-focus-on-hidden],[data-aria-hidden="true"]', hid = document.querySelectorAll(HID), shut = document.body.style.pointerEvents === 'none';
    // (And the browser's own word for it, "inert", on each part beside the window: Almada Label's cookie window left the
    // header, the main part and the footer so, nothing on the phone page could be pressed while it was recorded, and
    // nothing in the copy; held-back stores, 2026-12-30. Told by the page's main part, which is never so at rest.
    // PRESERVE_OFF=promoInert, window.__pvNoPromoInert)
    const main = document.querySelector('main,[role="main"]'), off = !window.__pvNoPromoInert && main && main.closest('[inert]') ? [...document.querySelectorAll('[inert]')].filter((e) => !e.parentElement.closest('[inert]') && !e.closest('[data-preserve-promo]') && e.checkVisibility()) : [];
    const layer = (hid.length || shut || off.length) && [...document.querySelectorAll('[data-preserve-promo]')].some((e) => !e.closest(HID) && /^(IFRAME|DIALOG)$|-/.test(e.tagName) || !e.closest(HID) && (e.shadowRoot || e.querySelector('iframe,[role="dialog"],[aria-modal="true"]') || e.matches('[role="dialog"],[aria-modal="true"]')));
    const own = layer && [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')].some((e) => { if (e.closest('[data-preserve-promo]') || e.closest(HID) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false; const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 40 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; });
    if (layer && !own) {
      // (What stood hidden before keeps that: only a part that is drawn beside or below the window is given back to readers.)
      for (const e of hid) { e.removeAttribute('data-focus-on-hidden'); e.removeAttribute('data-aria-hidden'); const r = e.getBoundingClientRect(); if (/^(STYLE|SCRIPT|LINK|TEMPLATE)$/.test(e.tagName) || (r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) e.removeAttribute('aria-hidden'); }
      if (shut) document.body.style.removeProperty('pointer-events');
      for (const e of off) { e.removeAttribute('inert'); const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth) e.removeAttribute('aria-hidden'); }
    }
  }
  if (window.__pvPromoIds) for (const e of document.querySelectorAll('[data-preserve-promo][id]')) if (e.id) window.__pvPromoIds.add(e.id);
  return n;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Where the picture of a canvas drawing goes (export-static.mjs: the canvas's own style is carried over, this is added
// to it). Laid over its section (the usual background effect) it fills the box the canvas had, at any width, not the
// capture width's pixels. That box (data-preserve-cbox, in percent of the parent) was measured where the canvas stood on
// screen, after any shift its own style gives it ("top: 50%; left: 50%; transform: translate(-50%, -50%)", the usual
// way to centre a canvas over its section): left in place, the shift moved the picture a second time, half its size up
// and to the left, so a hero drawn on a canvas showed only its lower right corner on desktop and nothing on a phone
// (Mobility Lab, Webflow held-back run, 2026-12-11). A plain shift is taken off; any other transform stays.
export function canvasStillFill(style, cboxAttr, ptr) {
  if (ptr || !/position\s*:\s*absolute/.test(style || '')) return '';
  const cbox = (cboxAttr || '').split(',').map(Number);
  // (The picture is an <img> where the page had a <canvas>, so the site's rules for pictures now reach it. The usual
  // "img { max-width: 100% }" squeezed Mobility Lab's phone hero, a canvas nearly four times as wide as its section,
  // back to the section's width: the picture stood wholly off the left edge, and being loaded only when near the
  // window, never loaded at all, so the copy's first screen was white (Webflow held-back sites, 2026-12-25). The box
  // the canvas had is not held to those limits. PRESERVE_OFF=canvasStillLimits)
  const free = ruleOff('canvasStillLimits') ? '' : ';max-width:none;max-height:none';
  if (!(cbox.length === 4 && cbox.every(Number.isFinite))) return ';left:0;top:0;width:100%;height:100%' + free;
  const shift = /(^|;)\s*transform\s*:\s*(translate(3d|X|Y)?\([^()]*\)\s*)+(;|$)/i.test(style);
  return `;left:${cbox[0]}%;top:${cbox[1]}%;width:${cbox[2]}%;height:${cbox[3]}%${shift ? ';transform:none' : ''}${free}`;
}

// Is the page fetched before copying a lock screen asking for a password? Told by the lock screen's own marks, as
// whole names: "lock-screen" inside a product's address ("unblock-screen-50ml") turned Ultra Violette's store away
// as password-protected (its home page, like many themes', has no <main> or <article> either; Shopify measuring
// K16, 2026-12-10). A Shopify store's lock screen is always at /password, so there the address decides.
export function passwordPage(html, finalUrl, seen = []) {
  if (seen.includes('shopify') && !seen.includes('squarespace')) { try { return /\/password\/?$/.test(new URL(finalUrl).pathname); } catch { return false; } }
  return /(?<![\w-])(?:sqs-slide-container|squarespace-locked|lock-screen|password-page)(?![\w-])/i.test(html) && !/<main|<article/i.test(html);
}

// A whole-page picture as wide as the window, never wider. Something that sticks out past the right edge for a
// moment (State of Sage's spaced-out header title, 2026-11-27) made the picture of the live phone page four times
// as wide as the window; shrunk to the comparison width, the live page then looked a quarter as long as the copy
// and was held for "page length differs". A visitor reads the page in the window's width, so that is what is compared.
export async function fullPageShot(page, opts = {}) {
  // The window's set width, not innerWidth: a phone browser zooms out to fit what sticks out, and innerWidth grows with it.
  const w = page.viewportSize()?.width;
  const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0)).catch(() => 0);
  // The browser tells the page its window changed as it takes a photo taller than the window. A theme that sets
  // its rows up again on that message starts their entrance once more, and the photo caught them at their first,
  // unseen moment: both photos of Opro Mouthguards' live page showed its "Explore collections" section empty, the
  // copy showed it as visitors do, and it was held for 43% of the page differing (Shopify held-back stores,
  // 2026-12-22). While the photo is taken, an animation with an end that starts on that message is taken to its end
  // (the ones already running are left alone). Not on Squarespace until a site check.
  const guard = otherPlatform() && !ruleOff('photoResize');
  if (guard) await page.evaluate(() => {
    const had = new Set(document.getAnimations()), end = () => { for (const a of document.getAnimations()) { if (had.has(a)) continue; const t = a.effect && a.effect.getComputedTiming(); if (t && isFinite(t.endTime)) { try { a.finish(); } catch {} } had.add(a); } };
    const on = () => { end(); requestAnimationFrame(() => { end(); requestAnimationFrame(end); }); };
    addEventListener('resize', on); window.__pvPhotoOff = () => { removeEventListener('resize', on); delete window.__pvPhotoOff; };
  }).catch(() => {});
  // A picture marked to be decoded off the drawing path (decoding="async", which themes write on every picture) can be
  // left out of a photo this tall: the browser drops what it had decoded as the drawing area grows and the photo is
  // taken before the picture is ready again. One promo picture of Penny Skateboards' phone copy was blank in two
  // checks running and in two of six runs of the same step by hand, with the picture loaded and fully seen in the
  // page each time, and the copy was held for 14.7% of the page differing (Shopify round 5, 2026-12-25). For the
  // length of the photo the pictures are decoded as they are drawn; their marking is put back after.
  // The browser lays the page out one pixel wide for a moment as it takes a photo this tall. Dorina's theme takes that for
  // a phone, hides everything that comes in on scroll once more, and six of eight photos of its live page showed a hero
  // and nothing below; the copy, which shows what a visitor sees, was held for 23.5% of the page differing (Shopify
  // working set, 2026-12-29). For a photo of a live page (opts.still) its scripts are paused meanwhile. That ends the
  // page's own frame loops for good, so only where the page is done with after the photo. With scripts paused the browser
  // also draws what a page keeps for visitors without them (<noscript>), as plain code: Premiata's live photo had
  // "<img src=..." all down the page and stood 50 px too tall (the same day), so those stay hidden as they were.
  // PRESERVE_OFF=photoScriptsOff
  let hold = null; const { still, ...shot } = opts;
  if (still && otherPlatform() && !ruleOff('photoScriptsOff')) { await page.evaluate(() => { const s = document.createElement('style'); s.id = 'pv-photo-noscript'; s.textContent = 'noscript{display:none!important}'; document.head.append(s); }).catch(() => {}); try { hold = await page.context().newCDPSession(page); await hold.send('Emulation.setScriptExecutionDisabled', { value: true }); } catch { hold = null; } }
  try {
    if (!w || !h) return await page.screenshot({ ...shot, fullPage: true });
    return await page.screenshot({ ...shot, fullPage: true, clip: { x: 0, y: 0, width: w, height: h } });
  } finally {
    if (hold) { await hold.send('Emulation.setScriptExecutionDisabled', { value: false }).catch(() => {}); await hold.detach().catch(() => {}); }
    if (still) await page.evaluate(() => document.getElementById('pv-photo-noscript')?.remove()).catch(() => {});
    if (guard) await page.evaluate(() => window.__pvPhotoOff && window.__pvPhotoOff()).catch(() => {});
  }
}

// Galleries, carousels and slideshows, and their "next" / "previous" arrows (check.mjs probeGalleries, capture.mjs
// recordGalleries). Only buttons and links count: 7.1 fullscreen slideshows also mark slides data-next. Squarespace 7.0 gallery and summary blocks, 7.1 gallery and list sections, and generic names.
// The page a widget shows when its host's bot check stops our browser (Vercel's "Failed to verify your browser ... Security
// Checkpoint", Cloudflare's "Just a moment...").
// (And Vimeo's player: "We couldn't verify the security of your connection", shown to the check's browser where a
// visitor sees the film and the copy its cover: 23% of a first screen at two widths, 2026-12-29.)
export const BOT_CHECK_RE = /verif(?:y|ying) (?:you are human|your browser)|checking your browser|security checkpoint|are you (?:a )?(?:robot|human)|just a moment\.\.\.|captcha|verify the security of your connection/i;

// A page that is only a bot check ("Just a moment...", "Verify you are human"): a few words, nothing of the site.
// Cloudflare in front of Alabama Appliance's store gave our phone visit its wall, and the wall was saved, built and
// compared as the store's phone page (measuring batch a, K1). In the page: true while a wall is what is showing.
// The same for a store that turns our visit away by where it comes from (the Blockify app's "403" and "currently we
// are not available in your country" pages: Vintouch Jewels was saved as that page, and Sofas UK compared against it
// at other widths; Shopify round 2, 2026-12-10).
export function isBotWall() {
  const RE = /verif(?:y|ying) (?:you are human|your browser|your connection)|connection needs to be verified|checking your browser|security checkpoint|are you (?:a )?(?:robot|human)|just a moment\.\.\.|attention required|not available in your (?:country|region|location)/i;
  const text = (document.body ? document.body.innerText || '' : '').trim();
  const marks = !!document.querySelector('script[src*="challenge-platform"],script[src*="/cdn-cgi/challenge"],#challenge-form,#challenge-running,#cf-challenge-running,.cf-turnstile,iframe[src*="challenges.cloudflare.com"],iframe[src*="hcaptcha.com"],iframe[src*="recaptcha"],#blockify---container');
  if (text.length < 1500 && document.querySelectorAll('img,video,nav,footer').length < 4 && (RE.test(document.title + ' ' + text) || (marks && text.length < 400))) return true;
  // The same refusal laid over a page that did load: a blocking app's solid, window-filling pinned layer with a few
  // words saying we may not come in (Segafredo's store, Mida's "Access Denied ... restrictions that prevent you from
  // accessing the site", saved as the whole desktop copy while the phone copy got the store; 2026-12-22).
  const AWAY = /access (?:is |has been )?denied|prevent you from accessing|not available in your (?:country|region|location)|(?:site|store|page) is (?:blocked|restricted|not available) (?:in|for) your/i;
  const W = innerWidth, H = innerHeight;
  for (const e of document.elementsFromPoint(W / 2, H / 2)) {
    if (e === document.body || e === document.documentElement) break;
    const c = getComputedStyle(e); if (c.position !== 'fixed') continue;
    const r = e.getBoundingClientRect(); if (r.width < W * 0.95 || r.height < H * 0.95) continue;
    const m = /rgba?\(([^)]+)\)/.exec(c.backgroundColor), p = m ? m[1].split(/[ ,/]+/).map(Number) : [];
    const solid = m && (p.length < 4 || p[3] >= 0.95) && +c.opacity >= 0.95;
    const t = (e.innerText || '').trim();
    if (solid && t.length < 400 && AWAY.test(t)) return true;
  }
  return false;
}
// Opens an address for the quality check, and asks again when the site answers "busy, try later". A site that limits
// how often it answers gave one of the check's looks at the live page its "429 Too Many Requests" page; the check
// compared the copy with that page and held a copy that was right (the prover's ship check, 2026-12-25, gap row 293).
// Capture has asked again on these answers since 2026-12-18; the check's looks never did. An answer of 429 or 5xx is
// waited out and asked for again, three times at most (PRESERVE_ERROR_WAITS, as in capture); what the last try gave
// is returned either way. PRESERVE_OFF=liveErrorReload
export async function gotoSteady(page, url, opts = {}) {
  let resp = await page.goto(url, opts);
  if (ruleOff('liveErrorReload')) return resp;
  const bad = (r) => !!r && (r.status() === 429 || r.status() >= 500);
  const waits = process.env.PRESERVE_ERROR_WAITS ? process.env.PRESERVE_ERROR_WAITS.split(',').map(Number) : [5000, 15000, 30000];
  for (const w of waits) {
    if (!bad(resp)) break;
    await sleep(w);
    const r2 = await page.goto(url, opts).catch(() => null);
    if (r2) resp = r2;
  }
  return resp;
}
// Waits out a bot check that lets a real browser through by itself, then tries the address again, spaced out. False
// when the wall is still there: the caller must not save or compare what is on the page.
export async function pastBotWall(page, url, { waits = [8000, 20000, 45000] } = {}) {
  const wall = () => page.evaluate(isBotWall).catch(() => false);
  if (!(await wall())) return true;
  for (let i = 0; i < waits.length; i++) {
    await sleep(waits[i]);
    if (!(await wall())) { await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); return true; }
    if (i === waits.length - 1) break;
    await page.goto(url, { waitUntil: 'load', timeout: 90000 }).catch(() => null);
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    if (!(await wall())) return true;
  }
  return false;
}
export const BOT_WALL_MESSAGE = 'the site showed our browser a bot check instead of its page ("verify you are human"); nothing was copied';
// The page itself is never a gallery, even when its own class names say "carousel" (One Mag and Caylon Hackwith's
// site settings, 58-site run m7 2026-11-30): taken as one, every moving thing made it "play by itself".
// Shopify themes name their arrows and carousels every which way (slider__button--next, carousel__navigation-button--forward,
// <slideshow-component>): there a button counts as an arrow by any such name, and a box as a carousel by "slider" too.
// Webflow's own slider (.w-slider) has arrows that are boxes with a button's role, named by side (w-slider-arrow-right,
// "next slide"): none of the names above fit, so its sliders were recorded as having no way to move (Volatus, Kintsugi
// Health, Linker; Webflow round 1, 2026-12-10).
// And a plain box that takes the keyboard and is named as the row's "next" part ("carousel--next"): Homebred's five product
// rows have no other arrows, were recorded by dragging them, and their arrows did nothing in the copy (Shopify held-back
// stores, 2026-12-30). Not a slide marked as the next one.
// What is found this way is only ever a candidate: the capture and the check go by what happens when it is pressed.
// Every platform but Squarespace for now (PRESERVE_PLATFORM), until a Squarespace site check shows the wider names change nothing there.
const SHOP = otherPlatform();
const SHOP_NEXT = ', button[class*="next" i]:not([class*="next-section" i]), [role="button"][class*="next" i], button[name="next"], button[class*="forward" i], button[aria-label*="forward" i], [role="button"][aria-label*="next" i], .w-slider-arrow-right, :is(div, span)[tabindex][class*="--next" i]:not([class*="slide--next" i], [class*="item--next" i], [class*="block--next" i])';
const SHOP_PREV = ', button[class*="prev" i], [role="button"][class*="prev" i], button[name="previous"], button[name="prev"], button[class*="--back" i], button[aria-label*="back" i], [role="button"][aria-label*="prev" i], .w-slider-arrow-left, :is(div, span)[tabindex][class*="--prev" i]:not([class*="slide--prev" i], [class*="item--prev" i], [class*="block--prev" i])';
const SHOP_GAL = ', .splide, .glide, .keen-slider, .embla, .owl-carousel, :not(html, body)[class*="slideshow" i], :not(html, body)[class*="carousel" i], :not(html, body, input)[class*="slider" i]';
export const GALLERY_SEL = '.sqs-gallery-container, .gallery-slideshow, .gallery-reel, .gallery-fullscreen-slideshow, .gallery-strips, .user-items-list-carousel, .user-items-list-banner-slideshow, .user-items-list-simple, .summary-carousel, .sqs-gallery-block-slideshow, .sqs-gallery-block-carousel, .swiper, .ps-gallery, :not(html, body)[class*="slideshow" i], :not(html, body)[class*="carousel" i]' + (SHOP ? ', .flickity-enabled, .slick-slider.slick-initialized, .splide, .glide, .keen-slider, :not(html, body, input)[class*="slider" i]' : '');
export const NEXT_SEL = '.gallery-slideshow-control-btn[data-next], button[data-next], a[data-next], [role="button"][data-next], .user-items-list-carousel__arrow-button--right, .gallery-reel-control-btn[data-next], .sqs-gallery-controls .next, .ps-gallery-controls .next, .summary-carousel-pager-next, .swiper-button-next, button[aria-label*="next" i]' + (SHOP ? SHOP_NEXT : '');
export const PREV_SEL = '.gallery-slideshow-control-btn[data-previous], button[data-previous], a[data-previous], [role="button"][data-previous], button[data-prev], .user-items-list-carousel__arrow-button--left, .gallery-reel-control-btn[data-previous], .sqs-gallery-controls .previous, .ps-gallery-controls .previous, .summary-carousel-pager-prev, .swiper-button-prev, button[aria-label*="prev" i]' + (SHOP ? SHOP_PREV : '');
// The galleries capture.mjs records for the copy's player: Squarespace's own, and carousels a site's own code builds
// with Flickity (elahousestudio's "recent work" carousel never advanced in a Preserve; recorded like any other since
// 2026-11-14: the steps are what the page looked like, none of the site's code is kept).
export const SQS_GALLERY_SEL = '.sqs-gallery-container, .gallery-slideshow, .gallery-reel, .gallery-fullscreen-slideshow, .gallery-strips, .user-items-list-carousel, .user-items-list-banner-slideshow, .summary-carousel, .summary-block-wrapper, .sqs-gallery-block-slideshow, .sqs-gallery-block-carousel, .flickity-enabled, .slick-slider.slick-initialized' + (SHOP ? SHOP_GAL : '');

// Puts each animated picture on the page on its first frame (ImageDecoder), as a still in its place.
export const FREEZE_ANIMATED_IMAGES = async () => {
  if (!('ImageDecoder' in window)) return 0;
  const TYPES = { webp: 'image/webp', gif: 'image/gif', png: 'image/png', apng: 'image/apng', avif: 'image/avif' };
  let n = 0;
  // Each picture gets 15 seconds, so one that never answers can't hold the page's pictures, or the check, up.
  const capped = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 15000))]);
  await Promise.all([...document.images].map((i) => capped((async () => {
    const u = i.currentSrc || i.src; const ext = (u.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    if (!TYPES[ext]) return;
    try {
      const r = await fetch(u); const type = /^image\//.test(r.headers.get('content-type') || '') ? r.headers.get('content-type').split(';')[0] : TYPES[ext];
      const d = new ImageDecoder({ data: r.body, type }); await d.tracks.ready;
      if (!d.tracks.selectedTrack || !d.tracks.selectedTrack.animated) { d.close(); return; }
      const { image } = await d.decode({ frameIndex: 0 });
      const c = document.createElement('canvas'); c.width = image.displayWidth; c.height = image.displayHeight; c.getContext('2d').drawImage(image, 0, 0); image.close(); d.close();
      const blob = await new Promise((res) => c.toBlob(res));
      const pic = i.parentElement && i.parentElement.tagName === 'PICTURE' ? i.parentElement : null;
      if (pic) pic.querySelectorAll('source').forEach((s) => s.remove());
      // Waits a moment at most for the new picture to draw: a picture marked to load only when scrolled near, out of
      // view, never finishes decoding, and waiting on it held hello-world-kosa's size check until the job's time cap,
      // twice (2026-12-04). It shows its first frame whenever it does load.
      i.removeAttribute('srcset'); i.src = URL.createObjectURL(blob); await Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); n++;
    } catch {}
  })())));
  return n;
};

// Where animated pictures (a GIF, an animated WebP) show on the page, in page coordinates. Which frame a photo of one
// catches depends on when it loaded, so picture comparisons leave them out the way they leave out videos (check.mjs
// videoMask): Gucha Gucha's moving hero read as 22.6% of the phone's first screen differing (58-site run m7, 2026-11-30).
export const ANIMATED_IMAGE_RECTS = async () => {
  if (!('ImageDecoder' in window)) return [];
  const TYPES = { webp: 'image/webp', gif: 'image/gif', png: 'image/png', apng: 'image/apng', avif: 'image/avif' };
  const out = [];
  await Promise.all([...document.images].map(async (i) => {
    const r = i.getBoundingClientRect(); if (r.width <= 20 || r.height <= 20) return;
    const u = i.currentSrc || i.src; const ext = (u.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    if (!TYPES[ext]) return;
    try {
      const res = await fetch(u); const type = /^image\//.test(res.headers.get('content-type') || '') ? res.headers.get('content-type').split(';')[0] : TYPES[ext];
      const d = new ImageDecoder({ data: res.body, type }); await d.tracks.ready;
      // A GIF counts as animated even with one frame: the frame count, once the file is read, settles it.
      if (d.tracks.selectedTrack?.animated) await d.completed.catch(() => {});
      const t = d.tracks.selectedTrack, animated = !!(t && t.animated && t.frameCount > 1); d.close();
      if (animated) out.push({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
    } catch {}
  }));
  return out;
};

// Where a video shows: left out of picture comparisons (check.mjs videoMask), because the capture browser cannot play
// most of them and one look shows the film, the next a blank box or the still. The page's own video elements, an
// embed given the provider's still (data-pv-embed), and a background video box: ours in the copy (data-pv-bgvideo),
// the template's on the live page.
// And the still of a film whose player will not play away from the site's own address (embed-still.mjs, data-pv-film):
// the live page plays the film, or in the capture browser shows its player's empty box, where the copy shows the
// still; a tenth of wepropel.org's page read as differing on that alone (Dec 23).
export const VIDEO_AREAS = 'video, [data-pv-embed], [data-pv-film], [data-pv-bgvideo], .sqs-video-background[data-config-url], .ps-video-background[data-config-url], iframe[src*="player.vimeo.com/video/"], iframe[src*="youtube.com/embed/"], iframe[src*="youtube-nocookie.com/embed/"]';
// Where parts that an endless animation of the page's own styles keeps moving show on the page, in page coordinates.
// Like a video or an animated picture, what a photo of one catches depends on the moment it is taken, so picture
// comparisons leave them out (check.mjs videoMask); whether such a part moves in the copy as on the live page is for
// the motion check. A wall of small photos gliding sideways behind a heading filled a site's first screen: two photos
// of the live page were 28% apart, the copy, which looks and moves the same, 47% from the reference, and it was held
// (Jubilee Housing, Dec 15, gap row 226). Only an animation that never ends and changes where the part is drawn or
// how much of it shows counts; the box is everywhere the part gets to in one round, inside whatever clips it.
export const ENDLESS_MOTION_RECTS = (only) => {
  const out = [], MOVES = /^(transform|translate|rotate|scale|left|right|top|bottom|margin|opacity|clip-path|background-position|offset-distance)/;
  // only 'drawn': just the drawings below, for a reader that holds the styles' own loops at their start itself
  // (resize.mjs).
  for (const a of only !== 'drawn' && document.getAnimations ? document.getAnimations() : []) {
    try {
      const fx = a.effect, e = fx && fx.target; if (!e || !e.isConnected || !/running|paused/.test(a.playState)) continue;
      const t = fx.getComputedTiming(); if (t.iterations !== Infinity || !(t.duration > 0)) continue;
      if (!fx.getKeyframes().some((k) => Object.keys(k).some((p) => MOVES.test(p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()))))) continue;
      // Everywhere the part gets to in one round, not only where it is now: looked at along the round and put back.
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const at = a.currentTime;
      const see = () => { const r = e.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); };
      see();
      if (typeof at === 'number') { try { const base = at - (at % t.duration); for (let i = 0; i <= 8; i++) { a.currentTime = base + t.duration * Math.min(i / 8, 0.999); see(); } } finally { a.currentTime = at; } }
      for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const cs = getComputedStyle(p); if (!/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) continue;
        const q = p.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom);
      }
      x0 = Math.max(x0, 0); x1 = Math.min(x1, document.documentElement.clientWidth);
      if (x1 - x0 > 20 && y1 - y0 > 20) out.push({ x: x0 + scrollX, y: y0 + scrollY, w: x1 - x0, h: y1 - y0 });
    } catch {}
  }
  // And a drawing an animation player keeps redrawing (lottie.mjs): the page's code moves it, so no animation of
  // the page's styles shows it, and a photo catches whatever frame it is at.
  for (const s of document.querySelectorAll('svg')) {
    try {
      if (!s.querySelector('[id^="__lottie_element_"]') || s.closest('svg svg')) continue;
      const r = s.getBoundingClientRect(); if (r.width > 20 && r.height > 20) out.push({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
    } catch {}
  }
  return out;
};

// Where a row that the copy's own player keeps drifting sideways without rest shows (build.mjs GALLERY_SCRIPT, a strip
// with "drift": a ticker the live page's code moved, so no animation of its styles shows it). Like a part an endless
// animation moves, a photo catches it wherever it has got to, so picture comparisons leave it out (check.mjs
// videoMask, own-css.mjs); that it moves as on the live page is for the motion check. Three such rows, a services
// row and two rows of photos, made up nearly all of the 10.7% by which a copy that looked and moved like the live
// page differed from it, and it was held on that alone (crreo.fr, Dec 23). The box is what shows of the row.
export const DRIFT_STRIP_RECTS = () => {
  const out = [];
  for (const e of document.querySelectorAll('[data-pv-gal]')) {
    try {
      const c = JSON.parse(e.getAttribute('data-pv-gal')); if (!(c && c.strip && c.strip.drift)) continue;
      const r = e.getBoundingClientRect(); let x0 = r.left, y0 = r.top, x1 = r.right, y1 = r.bottom;
      for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
        const cs = getComputedStyle(p); if (!/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) continue;
        const q = p.getBoundingClientRect(); x0 = Math.max(x0, q.left); y0 = Math.max(y0, q.top); x1 = Math.min(x1, q.right); y1 = Math.min(y1, q.bottom);
      }
      x0 = Math.max(x0, 0); x1 = Math.min(x1, document.documentElement.clientWidth);
      if (x1 - x0 > 20 && y1 - y0 > 20) out.push({ x: x0 + scrollX, y: y0 + scrollY, w: x1 - x0, h: y1 - y0 });
    } catch {}
  }
  return out;
};

// Blocks holding a picture that is itself animated (a GIF, an animated WebP): ids of the innermost blocks, as the motion
// check names them. Such a picture moves by design, whatever moment two photos of it happen to catch: one that holds a
// frame for a few seconds read as still on one look and moving on the next (Ken Edits, Jamesy World, Nov 28 re-run).
export const ANIMATED_IMAGE_BLOCKS = async () => {
  if (!('ImageDecoder' in window)) return [];
  const TYPES = { webp: 'image/webp', gif: 'image/gif', png: 'image/png', apng: 'image/apng', avif: 'image/avif' };
  const sel = '[id^="block-"],[data-block-id]', ids = new Set();
  await Promise.all([...document.images].map(async (i) => {
    const b = i.closest(sel); if (!b) return;
    const u = i.currentSrc || i.src; const ext = (u.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    if (!TYPES[ext]) return;
    try {
      const r = await fetch(u); const type = /^image\//.test(r.headers.get('content-type') || '') ? r.headers.get('content-type').split(';')[0] : TYPES[ext];
      const d = new ImageDecoder({ data: r.body, type }); await d.tracks.ready;
      const animated = !!(d.tracks.selectedTrack && d.tracks.selectedTrack.animated); d.close();
      if (animated) ids.add(b.id || b.getAttribute('data-block-id'));
    } catch {}
  }));
  // And the blocks laid over one of those (Jamesy World's sticker on its moving hero picture): what changes in their
  // box is the picture behind them.
  const box = (e) => { const r = e.getBoundingClientRect(); return { x0: r.left + scrollX, y0: r.top + scrollY, x1: r.right + scrollX, y1: r.bottom + scrollY }; };
  const moving = [...ids].map((id) => document.getElementById(id) || document.querySelector('[data-block-id="' + id + '"]')).filter(Boolean).map(box);
  for (const b of document.querySelectorAll(sel)) {
    if (b.querySelector(sel)) continue;
    const r = box(b), area = Math.max(1, (r.x1 - r.x0) * (r.y1 - r.y0));
    if (moving.some((m) => Math.max(0, Math.min(r.x1, m.x1) - Math.max(r.x0, m.x0)) * Math.max(0, Math.min(r.y1, m.y1) - Math.max(r.y0, m.y0)) > area * 0.3)) ids.add(b.id || b.getAttribute('data-block-id'));
  }
  return [...ids];
};

// Animations that play forever (a strip of pictures sliding along, a spinning badge) paused, so two photos of a page
// don't catch them at different moments: at their start ('start'), at given moments (one per animation, in the order
// the page lists them), or where they are now. Returns the moments they were paused at. Entrance animations, which
// end, are left to finish.
export const PAUSE_LOOPS = (at) => {
  const out = []; let i = 0;
  for (const a of document.getAnimations()) {
    const t = a.effect && a.effect.getTiming && a.effect.getTiming();
    if (!t || t.iterations !== Infinity) continue;
    try { a.pause(); if (at === 'start') a.currentTime = 0; else if (Array.isArray(at) && at[i] != null) a.currentTime = at[i]; out.push(a.currentTime); } catch { out.push(null); }
    i++;
  }
  return out;
};

// The live site's font files that the copy shows a substitute for (google-fonts.py writes fonts-google.json), each with
// the substitute's file. Checks show the live page with the same substitutes where the font isn't what they judge: which
// font a Preserve shows is the owner's choice in the Fonts step (a licensed upload, Adobe Fonts, or the substitute).
export function fontSwapsFor(siteDir) {
  const out = {};
  try {
    const gf = JSON.parse(fs.readFileSync(path.join(siteDir, 'fonts-google.json'), 'utf8'));
    for (const [u, f] of Object.entries(gf.fonts || {})) if (f.lookalike_for && f.file && fs.existsSync(path.join(siteDir, 'fonts-google', f.file))) out[u] = path.join(siteDir, 'fonts-google', f.file);
  } catch {}
  return out;
}
export async function routeFontSwaps(ctx, fontSwaps = {}) {
  if (!Object.keys(fontSwaps).length) return;
  const swap = new Map(Object.entries(fontSwaps).map(([u, f]) => [u.split('?')[0], f]));
  await ctx.route((u) => swap.has(u.href.split('?')[0]), (r) => {
    const f = swap.get(r.request().url().split('?')[0]);
    try { return r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' } }); } catch { return r.continue(); }
  });
}

// A copy must ask for nothing outside itself. Every check that opens a copy (served from this machine) uses this: a
// request to anywhere else is stopped, and its host is noted in `seen` when one is given (the outside-requests check).
export const copyOnly = (ctx, seen = null) => ctx.route('**/*', (r) => {
  const u = new URL(r.request().url());
  if (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) || !/^http/.test(u.protocol)) return r.continue();
  if (seen) seen.add(u.hostname);
  return r.abort();
});

// The addresses a stylesheet names in url(...). One in quotes can hold brackets of its own: Linker's background is
// "...features section (1).avif", and reading every address up to the first closing bracket left it out, so the copy
// kept an address it has no file for and showed the section without its picture (second Webflow round, 2026-12-10).
// One without quotes writes its brackets with a backslash before each ("section%20\\(1\\).avif"): returned as written;
// cssUnescape gives the address itself.
export const cssUnescape = (u) => String(u).replace(/\\(.)/g, '$1');
export function cssUrlRefs(css) {
  return [...String(css).matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|((?:[^'")\s\\]|\\.)(?:[^'")\\]|\\.)*))\s*\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
}

// What a step that stopped had to say: the error's own message when it threw one (the lines after it only say where in
// our code), else its last lines. A capture stopped by a bot check read "at async capbuild.mjs:11:106", a crash, with
// the reason ("the site showed our browser a bot check") cut off above it (measuring thread, 2026-12-11).
export function lastWords(text) {
  const lines = String(text).trim().split('\n');
  const i = lines.findIndex((l) => /^\s*(Uncaught )?\w*Error: /.test(l));
  return (i >= 0 ? [lines[i].trim(), ...lines.slice(i + 1).filter((l) => l.trim() && !/^\s+at |^Node\.js v/.test(l)).slice(0, 1).map((l) => l.trim())] : lines.slice(-3)).join(' | ').slice(0, 400);
}

// An address of a saved file named in owner code, quotes included: group 1 is the quote (with its backslash when the
// code sits inside a string of its own), group 2 the address. export-static.mjs swaps group 2 for the copy's file.
export const ownerRef = (variant) => new RegExp(`(\\\\?['"\`])(/${variant}/x/[^'"\`\\s\\\\]+)\\1`, 'g');
// The same code with each address swapped for its exported file (to: { address: file }). A picture, font, film or sound
// that was not saved, because nothing on the page uses it (an icon named in an add-on's settings), becomes an empty file:
// left as it was, the address of the site's host stayed in the copy and the copy was held for it (2027-01-01). A folder
// or a script is left alone. PRESERVE_OFF=ownerRefGone
export const swapOwnerRefs = (code, variant, to, blank = !ruleOff('ownerRefGone')) => code.replace(ownerRef(variant), (m, q, local) => (to[local] ? q + to[local] + q : blank && /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|mp4|webm|mov|mp3|m4a|wav)(?:\?|$)/i.test(local) ? `${q}data:,${q}` : m));
// Rules for parts kept for other window widths (capture.mjs widthVariants): each shows only in its range of widths.
export function wbandCss(bands) {
  return [...new Set(bands)].map((b) => {
    const [from, to] = b.split(','), sel = `[data-pv-wband="${b}"]`, out = [];
    if (+from > 0) out.push(`@media (max-width:${+from - 0.02}px){${sel}{display:none!important}}`);
    if (to !== '' && to !== undefined) out.push(`@media (min-width:${+to}px){${sel}{display:none!important}}`);
    return out.join('');
  }).join('');
}

// Stylesheets the copy loads after its first screen (export-static.mjs): the ones our first-screen step set to load
// late (atf.mjs, they carry its onload) become stylesheets that switch on once fetched. With `ours`, a fetch-ahead
// hint the site wrote itself, still not applied to the page when it was saved, is taken out instead of switched on.
// What is left of a data- attribute's words once the addresses of captured files are taken out (export-static.mjs).
// An attribute that only held addresses (a loader's data-src, a list of picture sizes) comes back empty, as it always
// has. One that holds settings as well keeps them: a section's data-current-styles names its background picture, and
// with the whole attribute emptied, a rule of the site's own keyed on another setting in it (content in the right-hand
// half of the section) stopped matching, and a newsletter section was laid out full width (60-site test, 2026-12-27).
export function withoutAddresses(v, marker, keepRest = true) {
  if (!keepRest) return '';
  const rest = String(v).replace(new RegExp('[^\\s"\'(),]*' + marker.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '[^\\s"\'(),]*', 'g'), '');
  return /[a-zA-Z]{3}/.test(rest.replace(/\b\d+(\.\d+)?[wx]\b/g, '')) ? rest : '';
}

export function lateStyles($, ours) {
  $('link[rel=preload][as=style]').each((_, el) => {
    if (ours && !/this\.rel\s*=\s*['"]stylesheet/.test($(el).attr('onload') || '')) { $(el).remove(); return; }
    $(el).attr('rel', 'stylesheet').attr('media', 'print').attr('onload', "this.media='all'");
  });
}

// One whose tree cannot be kept, but which shows nothing of its own: only the page's content, put in a slot, with
// the rest unseen (Shopify's <shopify-account>, its account button on every newer store: the theme's own icon and
// "Account" in a plain button, and a sign-in window that stays shut). The slot is kept in a box laid out like the
// one it stands in. Photographed, it came out blank, and SoccerMaxx's phone bar had a gap where "Account" is
// (Shopify working set, 2026-12-26).
// (Put on the page once; used by capture.mjs shadowStills and, for what a press opens, interact.mjs.)
export function slottedHelper() {
  window.__pvSlotted = (el) => {
    const sr = el.shadowRoot; if (!sr) return null;
    const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().height > 1;
    const shown = [], own = (root) => {
      for (const e of root.querySelectorAll('*')) {
        if (e.tagName === 'SLOT' && root === sr && e.assignedElements().some(seen)) { shown.push(e); continue; }
        if (e.tagName === 'SLOT' || /^(STYLE|SCRIPT|LINK|TEMPLATE)$/.test(e.tagName)) continue;
        if (e.parentElement && e.parentElement.closest('slot') && shown.includes(e.parentElement.closest('slot'))) continue;
        const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if ((text || /^(IMG|SVG|VIDEO|CANVAS|IFRAME|INPUT|TEXTAREA|SELECT|OBJECT|EMBED)$/i.test(e.tagName)) && seen(e)) return true;
        if (e.shadowRoot && seen(e) && own(e.shadowRoot)) return true;
      }
      return false;
    };
    if (own(sr) || !shown.length) return null;
    // The element's own display is often set in there too (:host{display:inline-block}); a page rule still wins over it.
    const host = getComputedStyle(el).display, self = /^(inline-block|inline-flex|flex|grid|inline-grid|block)$/.test(host) ? `<style>:host{display:${host}}</style>` : '';
    const P = ['display', 'flex-direction', 'align-items', 'justify-content', 'gap', 'padding', 'margin', 'border', 'border-radius', 'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-align', 'white-space', 'cursor'];
    return self + shown.map((sl) => {
      const box = sl.parentElement, slot = `<slot${sl.name ? ` name="${sl.name.replace(/[&"<]/g, '')}"` : ''}></slot>`; if (!box) return slot;
      const cs = getComputedStyle(box), r = box.getBoundingClientRect();
      return `<div style="${P.map((k) => `${k}:${cs.getPropertyValue(k)}`).join(';').replace(/"/g, "'")};box-sizing:border-box;min-width:${+r.width.toFixed(2)}px;min-height:${+r.height.toFixed(2)}px">${slot}</div>`;
    }).join('');
  };
}

// Brings a part into the window without waiting long for it to hold still. Playwright's own call waits until the part
// has stood still for two frames, thirty seconds by default, and a ticket shop's cards that never stop moving used all
// of it before every press, two waits a button: one page's check took 49 minutes, two others ran out of their hour, and
// a six-page copy was lost (2026-12-29). After three seconds it is scrolled there as it is.
// PRESERVE_OFF=intoViewBrief
export async function intoView(h, ms = 3000) {
  if (ruleOff('intoViewBrief')) return h.scrollIntoViewIfNeeded().catch(() => {});
  // (A part that is not drawn at all has nothing to hold still: half a second, in case it is just being shown. The same
  // shop hides 78 of its buttons once its first slide has gone by.)
  const drawn = await h.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility === 'visible'; }).catch(() => true);
  await h.scrollIntoViewIfNeeded({ timeout: drawn ? ms : Math.min(ms, 500) }).catch(() => h.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })).catch(() => {}));
}
