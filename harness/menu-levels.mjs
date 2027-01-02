// The second level of a menu a press opens. interact.mjs presses every control that shows on the page at rest; the rows
// inside a menu show only once it is open, so "Women >" in a phone menu was never pressed, and in the copy it did
// nothing (11 of 11 Shopify stores whose rows open live, 2026-12-28). With the presses recorded and the page at rest,
// each menu a kept press opens is opened again on the live page; each row in it that holds more is pressed once; the
// class names, attributes and inline styles that press changes are kept as a state of its own that hangs from the
// menu's (script#preserve-acts-data, k:'n', `in` the id of the state it opens inside), with the way back: a second
// press on the row (`again`) or a control the opened level shows (`by`). A row inside an opened level is pressed too.
// Afterwards every part is put back as it was, whatever the menu's own way of closing left behind.
// build.mjs ACT_SCRIPT replays them, own-css.mjs writes their looks. Other platforms only. PRESERVE_OFF=menuLevels
import { splitChange, LAZY_ATTR, fillsCart } from './interact.mjs';
import { ruleOff } from './rules.mjs';
import { layersNow } from './header-menus.mjs';
import { OVERLAY_SELECTORS, markPromos } from './lib.mjs';

const MAX_ROWS = 24, TWIN_ROWS = 44, MAX_MENUS = 3, BUDGET = 210000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// What the page says of itself: every part's attributes, and the controls a visitor could press now.
export const LEVELS_INIT = () => {
  if (window.__pvLv) return;
  const OURS = /^(data-pv-|data-preserve)/, CTRL = 'a,button,summary,[role=button],[aria-expanded],[aria-controls]';
  // An element of the site's own making that is a control in all but name: it takes the focus, shows the hand and holds
  // no other control (Little Big Bikes' <drawer-menu-page-link tabindex="0">; its Back is a bare arrow with tabindex -1, 2026-12-28).
  const homemade = (e) => !e.matches(CTRL) && (e.localName === 'label' && e.control && tick(e.control) ? !shows(e.control) && !e.closest('form') : true) && !e.querySelector(CTRL) && (e.localName === 'label' ? !!e.control && tick(e.control) : e.localName.includes('-') ? e.hasAttribute('tabindex') : e.getAttribute('tabindex') === '0' && getComputedStyle(e).cursor === 'pointer') && (text(e).length > 0 || !!e.querySelector('svg,img'));
  // (A menu can hang from hidden tick boxes, its rows their labels and its looks from :checked, with no script at all:
  // DLG International, 2026-12-28. A tick is written as the mark it is.)
  const tick = (e) => e.localName === 'input' && /^(checkbox|radio)$/.test(e.type);
  const attrs = (e) => { const o = {}; for (const a of e.attributes) if (!OURS.test(a.name)) o[a.name] = a.value; if (tick(e)) { if (e.checked) o.checked = ''; else delete o.checked; } return o; };
  const text = (e) => ((e.innerText || '').trim() || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 60);
  // A button whose own box has no height is seen, and pressed, by the sign drawn in it: Girlfriend's rows inside "Shop"
  // each have such a "+", and none of them opened in the copy (2026-12-28). PRESERVE_OFF=levelsFlatButton
  const box = (e) => { const r = e.getBoundingClientRect(); if ((r.width >= 4 && r.height >= 4) || window.__pvNoLvFlat || !e.matches('button,summary,[role=button]')) return r;
    return [...e.querySelectorAll('svg,img')].filter((x) => x.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((x) => x.getBoundingClientRect()).find((q) => q.width >= 4 && q.height >= 4) || r; };
  const shows = (e) => {
    const r = box(e); if (r.width < 4 || r.height < 4 || r.right < 4 || r.left > innerWidth - 4) return false;
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    // Cut away by a box around it (a level folded to no height).
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') { if (s.position === 'fixed') break; continue; }
      const q = p.getBoundingClientRect(); if (q.height < 2 || q.width < 2) return false;
      if (s.overflowY !== 'auto' && s.overflowY !== 'scroll' && (r.top >= q.bottom - 2 || r.bottom <= q.top + 2)) return false;
      if (r.left >= q.right - 2 || r.right <= q.left + 2) return false;
      if (s.position === 'fixed') break;
    }
    return true;
  };
  // A title with a sign beside its words, straight before a block of links that is out of sight, with nothing that says
  // it can be pressed (Sharge's third level: a <div> the page's code hears from the top; Shopify, 2026-12-29). Once seen
  // so it stays one, as its block comes into view. PRESERVE_OFF=levelsTitles
  const titles = new Set();
  const title = (e) => { if (titles.has(e)) return true; const n = e.nextElementSibling;
    if (window.__pvNoLvTitles || !n || !/^(div|p|span|h[1-6]|dt|strong)$/.test(e.localName) || !/^(div|ul|ol|dd|section|nav)$/.test(n.localName) || e.closest(CTRL) || e.querySelector(CTRL)) return false;
    if (!n.querySelector('a[href],button') || !e.querySelector('svg,img,i,[class*=icon],[class*=arrow]') || !text(e) || (e.innerText || '').trim().length > 60 || !shows(e) || [...n.querySelectorAll('a[href],button')].some(shows)) return false;
    titles.add(e); return true; };
  const point = (e) => { const r = box(e); return [Math.min(innerWidth - 3, Math.max(3, r.left + r.width / 2)), Math.min(innerHeight - 3, Math.max(3, r.top + r.height / 2))]; };
  const hit = (e) => { const h = document.elementFromPoint(...point(e)); return !!h && (h === e || e.contains(h) || (h.contains(e) && !!h.closest(CTRL))); };
  const L = window.__pvLv = {
    els: new Map(), n: 0,
    // A menu the site's code draws from nothing each time it opens (Primitive Skate; the page keeps the copy
    // interact.mjs took of it, hidden) and a level drawn the same way: each time one stands in the page again, its
    // parts are paired with those of the kept copy, and the numbers given to the block before go to the new one.
    // PRESERVE_OFF=menuDrawn (2026-12-28)
    roots: [], live: new Map(),
    words(e) { return (e.textContent || '').replace(/\s+/g, ''); },
    pair(e, c) { L.twin.set(e, c); L.live.set(c, e); const a = [...e.children].filter((x) => x.localName !== 'script'), b = [...c.children].filter((x) => x.localName !== 'script'); a.forEach((x, i) => { if (b[i] && b[i].localName === x.localName) L.pair(x, b[i]); }); },
    follow() {
      const kept = [...L.roots, ...[...L.kept.values()].flat()]; if (!kept.length) return;
      for (const { c, par } of kept) {
        if (L.live.get(c)?.isConnected || !par) continue;
        const home = [par, L.live.get(par), L.live.get(L.twin.get(par))].find((x) => x && x.isConnected); if (!home) continue;
        const w = L.words(c), e = w && [...home.children].find((x) => x !== c && x.localName === c.localName && !L.rest?.has(x) && !x.hasAttribute('data-pv-hide') && !L.twin.get(x) && L.words(x) === w); if (e) L.pair(e, c);
      }
      for (const [k, e] of L.els) if (!e.isConnected) { const n = L.live.get(L.twin.get(e)); if (n && n.isConnected) L.els.set(k, n); }
    },
    // (Little Big Bikes empties the drawer as it opens, our kept copy with it: that goes back where it stood.)
    mend() { for (const { c, par, next } of L.roots) if (!c.isConnected && par.isConnected) par.insertBefore(c, next && next.parentNode === par ? next : null); },
    // Where a part stands in the page as it is saved.
    // (A level two rows open, a line's words and the arrow beside them, is copied for each. Where the two are kept as one row
    // only the first copy comes into the page, and a part noted on the second stands for the same part of the first: Aruwant's
    // "Back" did nothing, 2026-12-29. PRESERVE_OFF=levelsSharedBack)
    first: new Map(),
    saved(e) { let c = L.twin.get(e); while (c && !c.isConnected && !window.__pvNoShared && L.first.has(c)) c = L.first.get(c); return c && c.isConnected ? c : e && e.isConnected ? e : null; },
    // Before a row is pressed: the page as it is, and the part of it the row belongs to (the press can take the row away).
    mind(k) { L.follow(); const row = L.els.get(k); L.a = L.snap(); L.sc = L.scope(row); L.win = L.window(row); L.over = new Set(); for (let p = row; p; p = p.parentElement) L.over.add(p); },
    // The window a country or language opener names, where it holds that form: it may leave the menu for the end of the page
    // as it opens (Aglaiaco's "USD $", a theme's <x-popover>, 2026-12-30). PRESERVE_OFF=levelsPicker
    window(row) { const w = !window.__pvNoLvPick && row && document.getElementById(row.getAttribute('aria-controls') || ''); return w && !w.contains(row) && w.querySelector('form[action*="/localization"]') ? w : null; },
    ref(e) { for (const [k, x] of L.els) if (x === e) return k; L.els.set(++L.n, e); return L.n; },
    // The words of a part with nothing but words in it count too: Yellowbox has one heading over all its levels and writes
    // the row's name in it at each press, so every level in the copy stood under the last one's, "Sale" (2026-12-28).
    // PRESERVE_OFF=levelWords
    snap() { const m = new Map(); for (const e of document.querySelectorAll('*')) { const o = attrs(e); if (!window.__pvNoLvWords && !e.childElementCount && !/^(script|style|link|meta|title|textarea|option|noscript|template|iframe)$/.test(e.localName) && e.textContent.length <= 80) o['::words'] = e.textContent; m.set(e, o); e.__pvPar = e.parentElement; } return m; },
    worded: new Set(),
    // The part of the page a row belongs to: the highest box around it that does not hold the page's own content.
    scope(e) { let s = e; for (let p = e.parentElement; p && p !== document.body && !p.querySelector('main,#main,#MainContent,[role=main]'); p = p.parentElement) s = p; return s; },
    diff(a, b) {
      const s = L.sc, out = [];
      for (const [e, now] of b) {
        const was = a.get(e); if (!was || !(s.contains(e) || L.over.has(e) || L.win?.contains(e))) continue;
        const d = {}; for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) if (was[k] !== now[k]) d[k] = [was[k] ?? null, now[k] ?? null];
        if (Object.keys(d).length) out.push([L.ref(e), d, e.localName]);
        if (d['::words']) L.worded.add(e);
      }
      // (Words that happened to stand there already, from the same row before, are this level's all the same.)
      if (out.length) for (const e of L.worded) { const w = b.get(e)?.['::words']; if (w !== undefined && !out.some(([k]) => L.els.get(k) === e)) out.push([L.ref(e), { '::words': [w, w] }, e.localName]); }
      // What the press took out of the page (the list a drawn level stands in for) is hidden while the level is open.
      for (const [e, was] of a) if (!b.has(e) && b.has(e.__pvPar) && s.contains(e.__pvPar) && (e.textContent || '').trim() && !/^(script|style|link)$/.test(e.localName)) out.push([L.ref(e), { style: [was.style ?? null, `${was.style ? was.style.replace(/;?\s*$/, ';') : ''}display:none !important`] }, e.localName]);
      return out;
    },
    fresh(a) { return [...L.sc.querySelectorAll('*')].filter((e) => !a.has(e) && a.has(e.parentElement) && !/^(script|style|link)$/.test(e.localName) && (e.innerText || '').trim()); },
    // A level the site's code draws as the row is pressed and takes away again on the way back (Aruwant: a new block
    // beside the menu's own, 2026-12-28) is copied while it stands, with where it stood; `twin` says which part of the
    // copy stands for which part of the page.
    twin: new Map(), kept: new Map(),
    keep(k) {
      L.follow(); const had = L.kept.get(k); if (had?.length && had.every((x) => L.live.get(x.c)?.isConnected)) return;
      L.kept.set(k, L.fresh(L.a).map((e) => {
        const c = e.cloneNode(true), from = [e, ...e.querySelectorAll('*')], to = [c, ...c.querySelectorAll('*')];
        from.forEach((x, i) => { if (L.twin.has(x)) L.first.set(to[i], L.twin.get(x)); L.twin.set(x, to[i]); L.live.set(to[i], x); for (const a of [...to[i].attributes]) if (/^data-pv-/.test(a.name)) to[i].removeAttribute(a.name); });
        for (const x of c.querySelectorAll('script')) x.remove();
        return { e, c, par: e.parentElement, next: e.nextElementSibling };
      }));
    },
    // Into the page at the end, hidden as interact.mjs hides what a press adds. -> the parts
    place(k) {
      return (L.kept.get(k) || []).map((x) => ({ ...x, par: L.saved(x.par), next: x.next && L.saved(x.next) })).filter((x) => x.par).map((x) => {
        const n = x.e.isConnected ? x.e : x.c; if (n === x.c) x.par.insertBefore(n, x.next && x.next.parentNode === x.par ? x.next : null);
        if (!n.hasAttribute('data-pv-hide')) n.setAttribute('data-pv-hide', n.style.getPropertyValue('display') + (n.style.getPropertyPriority('display') ? '!' : ''));
        n.style.setProperty('display', 'none', 'important'); return n;
      });
    },
    // Controls showing now, those further down a menu that scrolls too.
    now(root) { L.follow(); return [...(root || document).querySelectorAll(CTRL + ',[tabindex],label,div,p,span,h1,h2,h3,h4,h5,h6,dt,strong')].filter((e) => (e.matches(CTRL) || homemade(e) || title(e)) && shows(e)).map((e) => [L.ref(e), text(e)]); },
    menuOf(trigger, before) {
      const had = new Set(before), l = L.now().map(([k]) => L.els.get(k)).filter((e) => !had.has(L.ref(e)) && !trigger.contains(e) && !e.closest('main,#main,#MainContent,[role=main]'));
      return l.length >= 3 ? l : null;
    },
    // The arrow on a line whose list is folded away: often the arrow alone opens it, while the words lead to a page
    // (My Cure Store: an <li aria-controls> round a link with an arrow in it, 2026-12-28).
    arrow(e) {
      const li = e.closest('li') || e; if (!li.querySelector('ul,ol')) return null;
      const own = [...li.querySelectorAll('svg,img,[class*=icon],[class*=arrow],[class*=chevron],[class*=caret],[class*=toggle]')].filter((x) => shows(x) && x.closest('li') === li && !(x.closest('ul,ol') && li.contains(x.closest('ul,ol'))) && x.getBoundingClientRect().width < 60 && !(x.innerText || '').trim());
      if (!own.length || own.some((x) => x.closest('button,summary,[role=button]'))) return null; // (a button of its own is a row already)
      // (The small photo that stands before the words is no arrow: a sign named for one goes first, else the one furthest
      // along the line. And a line can hold a second link of its own that leads nowhere and lies over the arrow:
      // Kidznbaby's rows, with both, opened nothing in the copy; 2026-12-29. PRESERVE_OFF=levelsRowLink)
      if (!window.__pvNoLvLink) {
        if (L.nowhere(li)) return null;
        const signs = own.filter((x) => /arrow|chevron|caret|toggle|plus|expand/i.test([x.getAttribute('class'), x.querySelector?.('use')?.getAttribute('href'), x.id].join(' '))), l = signs.length ? signs : own;
        own.splice(0, own.length, l.reduce((a, b) => (b.getBoundingClientRect().right > a.getBoundingClientRect().right ? b : a)));
      }
      const x = own[0].closest('svg') || own[0]; return x.parentElement !== li && x.parentElement.getBoundingClientRect().width < 60 && !(x.parentElement.innerText || '').trim() ? x.parentElement : x;
    },
    // A line's own second link that leads to this very page ("./", with no place named), beside its list: a button by another name.
    // (A copy's page has a file name, so "./" there is its folder: the check found no arrow in Kidznbaby's copy and called a
    // working row dead; 2026-12-29.)
    nowhere(li) { return [...li.querySelectorAll('a[href]')].find((x) => x.closest('li') === li && shows(x) && !x.getAttribute('href').includes('#') && [location.href.split(/[?#]/)[0], location.href.split(/[?#]/)[0].replace(document.getElementById('pv-css') || document.getElementById('preserve-acts-data') ? /[^/]*$/ : /[^/]*\.html$/, '')].includes(x.href.split(/[?#]/)[0]) && [...li.querySelectorAll('a')].some((y) => y !== x && y.closest('li') === li && shows(y))) || null; },
    rows(ids) {
      const arrows = ids.map((k) => { const e = L.els.get(k); return e && e.isConnected && shows(e) && (e.localName === 'li' || e.localName === 'a') ? L.arrow(e) : null; }).filter(Boolean).map((e) => L.ref(e));
      const plain = ids.filter((k) => { const e = L.els.get(k); if (!e || !e.isConnected || !shows(e) || (e.localName === 'li' && L.arrow(e))) return false;
        const n = [text(e), e.getAttribute('aria-label'), e.id, e.getAttribute('class'), e.getAttribute('aria-controls')].join(' ');
        // (The opener of a country or language picker is a row like another: its list folds out under it. Dos Foxes' "EN" and
        // "USD $" opened nothing in the copy, 2026-12-30. The choices in the list, which send the form, are not pressed.)
        // It may also stand beside the form, naming the window that holds it (Aglaiaco's "USD $").
        const PICK = 'form[action*="/localization"]', named = document.getElementById(e.getAttribute('aria-controls') || '');
        if (!window.__pvNoLvPick && (e.closest(PICK) || (named && !named.contains(e) && named.querySelectorAll('a,button:not([type="submit"])').length < 4 && named.querySelector(PICK)))) return e.matches('summary,button[type="button"][aria-controls],button[type="button"][aria-expanded]');
        if (/close|cart|search|\bbag\b|log ?in|account|country|currency|language|locali[sz]|subscribe|sign ?up|wishlist|(?<![a-z])back/i.test(n)) return false;
        // Every row that says it holds more, a bare button, a link to nowhere, or a link whose list item holds a list.
        if (e.matches('summary,[aria-expanded],[aria-controls],[aria-haspopup]') || ((homemade(e) || title(e)) && text(e))) return true;
        if (e.localName === 'button' || e.getAttribute('role') === 'button') return !e.closest('form');
        const h = e.getAttribute('href'); return e.localName === 'a' && (h === null || /^(#|javascript:)/.test(h.trim()) || (!window.__pvNoLvLink && !!e.closest('li')?.querySelector('ul,ol') && L.nowhere(e.closest('li')) === e));
      });
      // A box that says it is open or shut is not a row when the control for it stands inside: a <details> with a
      // <summary>, or the menu's own box with its rows (Murs du Temps, 2026-12-28).
      const boxes = window.__pvNoLvAgain ? [] : plain.filter((k) => { const e = L.els.get(k); return e.localName === 'details' ? !!e.querySelector(':scope > summary') : !e.matches('button,a,summary,[role=button]') && plain.filter((x) => x !== k && e.contains(L.els.get(x))).length > 1; });
      // Those that say they hold more come first.
      const says = (k) => (arrows.includes(k) || L.els.get(k).matches('summary,[aria-expanded],[aria-controls],[aria-haspopup]') || L.els.get(k).closest('li')?.querySelector('ul,ol') ? 0 : 1);
      return [...new Set([...arrows, ...plain.filter((k) => !boxes.includes(k))])].sort((a, b) => says(a) - says(b));
    },
    bring(k) { L.follow(); const e = L.els.get(k); if (!e || !e.isConnected || !shows(e)) return null; const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: 'center', behavior: 'instant' }); return hit(e) ? point(e) : null; },
  };
  // A press never leaves the page, whatever the row links to; the site's own code has answered by now.
  L.stay = (ev) => { const a = ev.composedPath().find((x) => x.localName === 'a' && x.hasAttribute('href')); if (a && !/^(#|javascript:)/.test(a.getAttribute('href').trim())) ev.preventDefault(); };
  L.noSend = (ev) => ev.preventDefault();
  addEventListener('click', L.stay); addEventListener('submit', L.noSend, true);
};

export async function recordMenuLevels(page, { budget = BUDGET } = {}) {
  const out = { menus: 0, rows: 0, kept: 0, skipped: {} }, t0 = Date.now(), late = () => Date.now() - t0 > budget;
  const skip = (w) => { out.skipped[w] = (out.skipped[w] || 0) + 1; };
  const at = (u) => u.split('#')[0], url0 = page.url(), y0 = await page.evaluate(() => scrollY);
  const acts = await page.evaluate(() => { try { return JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch { return []; } });
  if (!acts.some((d) => d.k === 'c')) return out;
  await page.evaluate(LEVELS_INIT);
  // Pop-ups that came up since the presses were recorded are put out of the way, as interact.mjs does: Mackage's own
  // window and a sign-up form open five seconds after load, took the tap meant for the menu button, and no menu was
  // tried (2026-12-28). Looked for only while no menu of ours is open, so a menu is never taken for one.
  // PRESERVE_OFF=levelsPopups
  const popups = !ruleOff('levelsPopups'), again = !ruleOff('levelsAgain');
  if (!again) await page.evaluate(() => { window.__pvNoLvAgain = 1; });
  if (ruleOff('levelsFlatButton')) await page.evaluate(() => { window.__pvNoLvFlat = 1; });
  if (ruleOff('levelsTitles')) await page.evaluate(() => { window.__pvNoLvTitles = 1; });
  if (ruleOff('levelsRowLink')) await page.evaluate(() => { window.__pvNoLvLink = 1; });
  if (ruleOff('levelsPicker')) await page.evaluate(() => { window.__pvNoLvPick = 1; });
  if (ruleOff('levelsSharedBack')) await page.evaluate(() => { window.__pvNoShared = 1; });
  if (ruleOff('levelWords')) await page.evaluate(() => { window.__pvNoLvWords = 1; });
  if (popups) await page.evaluate((sel) => { const st = document.createElement('style'); st.id = 'pv-levels-pass'; st.textContent = sel + '{visibility:hidden!important;pointer-events:none!important}'; document.head.appendChild(st); }, OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']).join(',')).catch(() => {});
  const clear = async () => { const n = popups ? await page.evaluate(markPromos).catch(() => 0) : 0; if (n) { out.popups = (out.popups || 0) + n; await sleep(200); } return n; };
  await clear();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await sleep(300);
  await page.evaluate(() => { window.__pvLv.rest = window.__pvLv.snap(); });
  // Whether links or buttons of the menu are still coming in, by the page's own running animations. Dorina's "Bras" list
  // brings its rows in one after another over three seconds: looked at after one, three of them were not there yet and
  // stayed dead in the copy (Shopify working set, 2026-12-29). At most 40 s in all. PRESERVE_OFF=levelsCascade
  let waited = 0;
  const arriving = () => page.evaluate(() => { const L = window.__pvLv, s = L.sc; return !!s && document.getAnimations().some((x) => { const e = x.effect?.target, m = x.effect?.getComputedTiming?.();
    return e && m && x.playState === 'running' && m.endTime < 6000 && s.contains(e) && (e.closest('a,button') || e.querySelector('a,button')); }); }).catch(() => false);
  const settle = async () => { await sleep(700); let last = null; for (let i = 0; i < 8; i++) { const s = await page.evaluate(() => { const l = window.__pvLv.now(); return l.length + '|' + l.map((x) => x[0]).join(','); }); if (s === last) break; last = s; await sleep(250); }
    if (!ruleOff('levelsCascade')) for (let i = 0; i < 16 && waited < 40000 && await arriving(); i++) { waited += 250; await sleep(250); } };
  const press = async (k) => { const p = await page.evaluate((k) => window.__pvLv.bring(k), k); if (!p) return false; await page.mouse.click(p[0], p[1]); await settle(); return at(page.url()) === at(url0); };
  const showing = () => page.evaluate(() => window.__pvLv.now().map((x) => x[0]));
  // The same controls showing, but for a few: a slideshow turning beside the menu brings its own in and out.
  const same = (a, b) => { const s = new Set(a), n = b.filter((x) => s.has(x)).length, most = Math.max(a.length, b.length); return most - n <= Math.max(2, most * 0.08); };
  // (One stray of five or more is something else on the page, a slideshow's dot.)
  // Back from a level: what it brought is gone and what stood there before shows.
  const wentBack = (now, at0, more) => { const s = new Set(now); return more.filter((x) => s.has(x)).length <= Math.max(more.length >= 5 ? 1 : 0, more.length * 0.1) && at0.filter((x) => s.has(x)).length >= at0.length * 0.9; };
  // Everything as it was at rest, by hand: the menu's own closing can leave a level open inside it.
  const putBack = () => page.evaluate(([src, fl, off]) => {
    window.__pvLv.mend();
    const L = window.__pvLv, LAZY = new RegExp(src, fl);
    for (const [e, was] of L.rest) { if (!e.isConnected) continue; for (const a of [...e.attributes]) if (!/^(data-pv-|data-preserve)/.test(a.name) && !(a.name in was) && !(LAZY.test(a.name) && /^(img|source)$/.test(e.localName))) e.removeAttribute(a.name);
      for (const a in was) if (a !== '::words' && e.getAttribute(a) !== was[a] && !(LAZY.test(a) && /^(img|source)$/.test(e.localName))) e.setAttribute(a, was[a]);
      if (e.localName === 'input' && /^(checkbox|radio)$/.test(e.type) && e.checked !== ('checked' in was)) e.checked = 'checked' in was; }
    // (Words a row's press wrote too: Penny's menu said "Z-Flex", the last brand tab tried, over the Penny tab each time it
    // was opened in the copy; Shopify working set, 2026-12-29. PRESERVE_OFF=levelsWordsBack)
    if (!off) for (const e of L.worded) { const w = L.rest.get(e)?.['::words']; if (w !== undefined && e.isConnected && !e.childElementCount && e.textContent !== w) e.textContent = w; }
  }, [LAZY_ATTR.source, LAZY_ATTR.flags, ruleOff('levelsWordsBack')]);
  // A press the site answers by going to another page is held back at the request, and the page stays.
  let went = 0;
  const stay = (r) => { const q = r.request(); if (!ruleOff('cartStays') && fillsCart(q)) return r.abort(); let main = q.isNavigationRequest(); if (main) try { main = q.frame() === page.mainFrame(); } catch {} if (main) went++; return main ? r.abort('aborted') : r.fallback(); };
  const found = [];
  await page.route('**/*', stay).catch(() => {});
  try {
    for (let i = 0; i < acts.length && out.menus < MAX_MENUS && !late(); i++) {
      const d = acts[i]; if (d.k !== 'c' || ((d.add || []).length && ruleOff('menuDrawn'))) continue;
      await page.evaluate((ids) => { const L = window.__pvLv; for (const id of ids) { const c = document.querySelector(`[data-pv-at="${id}"]`); if (c && !L.roots.some((x) => x.c === c)) L.roots.push({ c, par: c.parentElement, next: c.nextElementSibling }); } }, d.add || []);
      // (A menu button is near the window's top, or further down where the header itself stands there: Little Amps' phone
      // header is at the foot of the first screen, and its menu's "Shop" and "About" were dead; 2026-12-30.
      // PRESERVE_OFF=levelsLowHeader)
      const trig = await page.evaluate(([id, low]) => { const e = document.querySelector(`[data-pv-at="${id}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.top >= -5 && (r.top < 220 || (low && r.bottom <= innerHeight && !!e.closest('header,[role=banner]') && /menu|burger|\bnav/i.test([e.className, e.id, e.getAttribute('aria-label'), e.getAttribute('aria-controls')].join(' ')))) && r.width < innerWidth * 0.5 ? window.__pvLv.ref(e) : null; }, [d.t[0], !ruleOff('levelsLowHeader')]);
      if (!trig) continue;
      await clear();
      let before = await showing();
      const look = () => page.evaluate(([k, b]) => { const L = window.__pvLv, l = L.menuOf(L.els.get(k), b); return l && l.map((e) => L.ref(e)); }, [trig, before]);
      // Where the press shows nothing, the site may have brought out the very list our recording of the first press left in
      // the page, hidden: our hiding is taken off while the menu stands (putBack writes it again). Primitive Skate's
      // phone menu was passed over, its "Shop" and "Collections" dead (Shopify, 2026-12-28). PRESERVE_OFF=levelsUnhide
      const unhide = (own) => page.evaluate(([ids, own]) => { const L = window.__pvLv; let n = 0; for (const id of ids) { const e = document.querySelector(`[data-pv-at="${id}"][data-pv-hide]`); if (!e || e.style.getPropertyPriority('display') !== 'important') continue;
        if (own && (L.live.get(e)?.isConnected || [...(e.parentElement?.children || [])].some((x) => x !== e && x.localName === e.localName && x.className === e.className && !x.hasAttribute('data-pv-hide') && !x.hasAttribute('data-pv-at')))) continue;
        const [v, i] = [e.getAttribute('data-pv-hide').replace(/!$/, ''), /!$/.test(e.getAttribute('data-pv-hide'))]; e.style.removeProperty('display'); if (v) e.style.setProperty('display', v, i ? 'important' : ''); n++; } return n; }, [d.add || [], !!own]);
      const open = async () => {
        if (!(await press(trig))) return null;
        let l = await look();
        if (!l && (d.add || []).length && !ruleOff('levelsUnhide') && await unhide()) { await sleep(250); l = await look(); if (l) out.unhid = (out.unhid || 0) + 1; }
        // And where it does show, the lists the site filled its levels with at the first opening, and keeps, are in the page
        // under our hiding: Sharge's seven levels stood empty while they were recorded, and the rows inside were never
        // seen. Not one the site has drawn anew beside ours (SoccerMaxx). 2026-12-29. PRESERVE_OFF=levelsFilled
        else if (l && (d.add || []).length && !ruleOff('levelsFilled') && await unhide(true)) { await sleep(250); l = await look() || l; out.filled = (out.filled || 0) + 1; }
        return l;
      };
      // Before the menu is shut whole, any level still open is left by its own way back. On a busy machine one of Dorina's
      // levels was still sliding away as the next row was pressed; the menu was shut over it, the site's count of how deep
      // it stands was wrong from then on, and eight rows were never reached (Shopify working set, 2026-12-29). The row
      // itself is given a moment and pressed again first. PRESERVE_OFF=levelsStepOut
      let top = null; const stepOut = async () => { if (!top || ruleOff('levelsStepOut')) return;
        for (let n = 0; n < 3; n++) { const now = await showing(); if (same(now, top)) return;
          const k = found.filter((f) => f.i === i && f.u?.by?.length && now.includes(f.u.by[0])).sort((x, y) => y.path.length - x.path.length)[0]?.u.by[0]; if (k === undefined) return;
          if (!(await press(k))) { await sleep(800); if (!(await press(k))) return; } } };
      const shut = async () => { await stepOut(); await page.keyboard.press('Escape').catch(() => {}); await sleep(500); if (!same(await showing(), before)) { await press(trig); } await putBack(); await sleep(300); };
      // The menu does not always come again at the first press once it was shut with a level open in it: Aglaiaco's desktop
      // drawer gave up after its first row or its third, and the other rows were dead in the copy (Shopify held-back
      // stores, 2027-01-01). Shut and pressed again, twice at most. PRESERVE_OFF=levelsReopen
      const reopen = async () => { let m = await open(); for (let n = 0; !m && n < 2 && !ruleOff('levelsReopen') && !late(); n++) { await shut(); await sleep(500); m = await open(); if (m) out.reopened = (out.reopened || 0) + 1; } return m; };
      const only = new Map();
      let menu = await open();
      // Nothing came: pressed once more. The page was put back by hand after the presses were recorded, and the site's own
      // code can still take its menu for open, so the first press only shuts it (Mackage's "Women" and "Men" were dead in
      // the copy on both layouts; Shopify working set, 2026-12-29). PRESERVE_OFF=levelsMenuAgain
      if (!menu) { await shut(); if (await clear() || !ruleOff('levelsMenuAgain')) { before = await showing(); menu = await open(); if (menu) out.menuAgain = (out.menuAgain || 0) + 1; else await shut(); } }
      if (!menu) continue;
      const shown = await showing();
      top = shown;
      out.menus++;
      // Each level once: the rows of the menu, then the rows of what each of them opened.
      const queue = (await page.evaluate((l) => window.__pvLv.rows(l), menu)).map((row) => ({ row, path: [] }));
      const seen = new Set(queue.map((q) => q.row));
      // A row's words and the arrow drawn in them open the same level. Kept as two states, the rows inside hung from the
      // arrow's alone, so in Premiata's copy a third level never opened from the words, and the pairs used up the rows a
      // menu may have (Shopify working set, 2026-12-29). Once one such pair was seen to do the same, the next is one
      // row with two places to press, where the words lead nowhere else. PRESERVE_OFF=levelsPairs
      // (In whatever order a press set its marks: Sharge's title marked a row open and then shown, the row itself the other
      // way round, and the third level did not open from the title.)
      const pairs = !ruleOff('levelsPairs'); let paired = 0;
      const does = (f) => JSON.stringify([f.ch.map(([k, d]) => [k, Object.entries(d).map(([a, v]) => [a, v[1]]).sort((x, y) => (x[0] < y[0] ? -1 : 1))]).sort((x, y) => x[0] - y[0]), f.u.by || null, !!f.u.again]);
      const inOne = (a, b) => page.evaluate(([a, b]) => { const L = window.__pvLv, x = L.els.get(a), y = L.els.get(b); if (!x || !y || !(x.contains(y) || y.contains(x))) return null; const o = x.contains(y) ? x : y; return /^(#.*)?$/.test(o.getAttribute('href') || '') ? 'here' : 'link'; }, [a, b]).catch(() => null);
      while (queue.length && out.rows < (pairs ? TWIN_ROWS : MAX_ROWS) && !late()) {
        const q = queue.shift();
        if (pairs && paired) { let one = null; for (const f of found) if (f.i === i && f.path.join() === q.path.join() && await inOne(f.row, q.row) === 'here') { one = f; break; } if (one) { (one.also ||= []).push(q.row); out.pairs = (out.pairs || 0) + 1; continue; } }
        // Pressed twice where the first press opened nothing: a theme that ends a level's shutting only when the next one
        // opens takes that one away as it comes (Murs du Temps' "Horloges murales" row, right after the menu was opened
        // again, was marked open and shut in the same moment; the next press held, 2026-12-28). PRESERVE_OFF=levelsAgain
        const reach = async () => {
          for (let n = 0; n < q.path.length; n++) {
            const next = q.path[n + 1] ?? q.row, there = () => page.evaluate((k) => !!window.__pvLv.bring(k), next);
            if (!(await press(q.path[n]))) return false;
            if (again && !(await there()) && (!(await press(q.path[n])) || !(await there()))) return false;
          }
          return true;
        };
        if (!(await reach())) { if (again && !q.twice) queue.unshift({ ...q, twice: true }); else skip('not reached'); await shut(); if (!(menu = await reopen())) break; continue; }
        const at0 = await showing();
        await page.evaluate((k) => window.__pvLv.mind(k), q.row);
        out.rows++;
        const went0 = went;
        if (!(await press(q.row)) && (ruleOff('levelsStepOut') || at(page.url()) !== at(url0) || (await sleep(1000), !(await press(q.row))))) { skip('covered or left the page'); if (at(page.url()) !== at(url0)) throw new Error(`left the page: ${page.url().slice(0, 120)}`); await shut(); if (!q.tried && await clear()) { before = await showing(); queue.unshift({ ...q, tried: true }); } if (!(menu = await reopen())) break; continue; } // (Covered by a pop-up that came up meanwhile: tried once more.)
        if (again && (await showing()).every((x) => at0.includes(x)) && await page.evaluate(() => { const L = window.__pvLv; return L.diff(L.a, L.snap()).length > 0 && !L.fresh(L.a).length; })) await press(q.row);
        const r = await page.evaluate(() => { const L = window.__pvLv, b = L.snap(); return { ch: L.diff(L.a, b), fresh: L.fresh(L.a).length }; });
        // What an earlier row's press left standing on a part this level shows belongs to this row as well: a site that
        // sets a level's place the first time only (Yellowbox: "top: 51px" by the arrow, then nothing by the words
        // beside it) had the list 4 px too high from the words; Shopify round 5, 2026-12-28. PRESERVE_OFF=levelsStanding
        if (r.ch.length && !ruleOff('levelsStanding')) {
          const old = found.filter((f) => f.i === i && f.path.join() === q.path.join()).flatMap((f) => f.ch.flatMap(([k, d, tag]) => Object.entries(d).filter(([a]) => a === 'style').map(([a, v]) => [k, a, v, tag])));
          // (The same where this press changes that part again: counted from how the part stood before any row was pressed.
          // Premiata's arrow showed the level and moved it in, and the words beside it, pressed next, only moved it, so in the
          // copy the words opened a level still hidden; 2026-12-29. PRESERVE_OFF=levelsFromRest)
          if (!ruleOff('levelsFromRest')) for (const x of r.ch) { const first = x[1].style && old.find((o) => String(o[0]) === String(x[0]) && o[2][0] !== x[1].style[0]); if (first && first[2][0] !== x[1].style[1]) { x[1].style = [first[2][0], x[1].style[1]]; out.standing = (out.standing || 0) + 1; } }
          const has = new Set(r.ch.map((x) => String(x[0])));
          const left = old.length ? await page.evaluate((l) => l.filter(([k, a, v]) => { const e = window.__pvLv.els.get(+k); return e && e.isConnected && v[1] !== null && e.getAttribute(a) === v[1] && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }); }), old) : [];
          for (const [k, a, v, tag] of left) if (!has.has(String(k))) { has.add(String(k)); r.ch.push([k, { [a]: v }, tag]); out.standing = (out.standing || 0) + 1; }
        }
        const keep = () => page.evaluate((k) => window.__pvLv.keep(k), q.row);
        const at1 = await showing(), more = await page.evaluate((l) => l.filter((k) => { const L = window.__pvLv, e = L.els.get(k); return L.sc.contains(e) || !!L.win?.contains(e); }), at1.filter((x) => !at0.includes(x))); // (A slideshow beside the menu brings its own.)
        const deeper = q.path.length ? [] : await page.evaluate(([l, off]) => { // (Of the menu, that is: a strip of quotes moving behind it brings its own buttons in. Tote Label, 2026-12-28.)
          const L = window.__pvLv, s = L.sc, drawn = off ? L.fresh(L.a) : [];
          return L.rows(l).filter((k) => s.contains(L.els.get(k)) && !drawn.some((e) => e.contains(L.els.get(k)))); }, [more, ruleOff('menuDrawn')]);
        let u = null;
        // (A row that leads to another page opens nothing, whatever turned beside it meanwhile: Spence's "Archive Sale" was kept
        // for the slideshow next to it; Shopify working set, 2026-12-29. PRESERVE_OFF=levelsLeads)
        if (went > went0 && !ruleOff('levelsLeads')) skip('goes to another page');
        else if (!more.length || !(r.ch.length || r.fresh)) skip('nothing opened'); else if (r.fresh > 4) skip('drawn anew');
        // Such a window lies over the menu: its choices send a form and are not pressed for a way back. Escape is; its own X
        // and the shade do the same in the copy. What is drawn round it in a sealed part is noted as it stands open.
        else if (await page.evaluate((l) => { const L = window.__pvLv, w = L.win; if (!w || !l.some((k) => w.contains(L.els.get(k))) || L.sc.contains(w)) return false;
          const sr = w.shadowRoot; if (sr && sr.querySelector('slot')) { w.__pvShOpen = sr.innerHTML; w.__pvShByOpen = w.hasAttribute('open'); } return true; }, more)) {
          await page.keyboard.press('Escape').catch(() => {}); await settle();
          found.push({ ...q, i, ch: r.ch, u: wentBack(await showing(), [], more) ? { esc: true } : {} }); out.windows = (out.windows || 0) + 1;
        } else {
          await keep();
          // The way back: the same row again, else the first of what the new level shows that leads back.
          if (await press(q.row) && wentBack(await showing(), at0, more)) u = { again: true };
          else {
            if (!same(await showing(), at1)) { await shut(); menu = await reopen(); if (!menu || !(await reach()) || !(await press(q.row))) { found.push({ ...q, i, ch: r.ch, u: {} }); break; } await keep(); }
            // (A link to this very page counts: Kidznbaby's way back is <a href="./" class="toggle-back">. Taken for one more level
            // instead, it left every row without a way back; Shopify working set, 2026-12-29. PRESERVE_OFF=levelsBackLink)
            // (And one that says "Back" and nothing else, wherever its address leads: the "Back" of Homebred's third level carries
            // the address of the row that opened it, which the site's script never follows; 2026-12-30. PRESERVE_OFF=levelsBackWord)
            const [says, back] = await page.evaluate(([more, off, word]) => { const L = window.__pvLv, here = (e) => { try { const u = new URL(e.getAttribute('href'), location.href); return !off && u.origin + u.pathname === location.origin + location.pathname; } catch { return false; } };
              const l = more.map((k) => [k, L.els.get(k)]).filter(([, e]) => e.localName !== 'a' || !e.getAttribute('href') || /^#/.test(e.getAttribute('href')) || here(e) || (word && /^[\s‹<←]*(go )?(back|return|zurück|retour|tilbage|terug|indietro|volver|atrás|voltar|戻る|返回|뒤로|назад)[\s›>]*$/i.test(e.innerText || '')));
              const says = l.filter(([, e]) => /back|return|previous|prev\b|‹|←|zurück|retour|tilbage|terug|indietro|volver|voltar|戻|返回|뒤로|назад/i.test([e.innerText, e.getAttribute('aria-label'), e.getAttribute('class')].join(' ')));
              return [says.map((x) => x[0]), [...says, ...l.filter((x) => !says.includes(x)).sort((x, y) => x[1].getBoundingClientRect().top - y[1].getBoundingClientRect().top)].slice(0, 3).map((x) => x[0])]; }, [more, ruleOff('levelsBackLink'), !ruleOff('levelsBackWord')]);
            // Tabs: a row that takes the lit look from the row beside it, and that one takes it back. Penny's brand tabs stood
            // open one over the other in the copy, and the first could not be gone back to (Shopify working set, 2026-12-29).
            // PRESERVE_OFF=levelsTabs
            if (!u && !says.length && !ruleOff('levelsTabs')) {
              const lost = await page.evaluate(([row, ch, saidOff]) => { const L = window.__pvLv, e = L.els.get(row), cls = (v) => String(v || '').split(/\s+/).filter(Boolean);
                const mine = ch.find((x) => x[0] === row)?.[1]; if (!e || !mine) return null;
                const got = mine.class ? cls(mine.class[1]).filter((c) => !cls(mine.class[0]).includes(c)) : [];
                // (Or only says so: "Explore" turns aria-expanded to true as "Shop" beside it turns to false, with no class
                // at all. Almada's first tab could not be gone back to, 2027-01-01. PRESERVE_OFF=levelsTabsSaid)
                const said = (d, way) => saidOff ? [] : ['aria-expanded', 'aria-selected', 'aria-current', 'aria-pressed'].filter((n) => d[n] && way.every((v, i) => (d[n][i] === 'true') === v));
                const won = said(mine, [false, true]);
                const l = ch.filter(([k, d]) => { const o = L.els.get(k); return k !== row && o && o.parentElement === e.parentElement && o.localName === e.localName && ((d.class && got.some((c) => cls(d.class[0]).includes(c) && !cls(d.class[1]).includes(c))) || said(d, [true, false]).some((n) => won.includes(n))); });
                return l.length === 1 ? l[0][0] : null; }, [q.row, r.ch, ruleOff('levelsTabsSaid')]);
              if (lost !== null && same(await showing(), at1) && await press(lost) && wentBack(await showing(), at0, more)) { u = { by: [lost], tab: 1 }; out.tabs = (out.tabs || 0) + 1; }
              else if (lost !== null) await press(q.row);
            }
            if (!u) for (const b of back) if (await press(b)) { { let at2 = await showing(); if (!wentBack(at2, at0, more) && !same(at2, at1)) { await sleep(1000); at2 = await showing(); } if (wentBack(at2, at0, more)) { u = { by: [b] }; break; } if (!same(at2, at1)) break; } }
            // (One with an address of its own only where it was seen to lead back, above.)
            if (!u) { const k = await page.evaluate((l) => l.find((k) => { const h = window.__pvLv.els.get(k)?.getAttribute('href'); try { return !h || /^#/.test(h) || new URL(h, location.href).pathname === location.pathname; } catch { return true; } }) ?? null, says); if (k !== null) u = { by: [k] }; } // it says it leads back
          }
          // No way back at all, but the row beside it puts its own level in this one's place: a drawer with a second panel
          // next to it (Aglaiaco's on desktop). One press on a neighbour says so for all the rows of that list; the copy
          // shuts the one as it opens the other. PRESERVE_OFF=levelsInTurn
          if (!u && !ruleOff('levelsInTurn')) { const list = q.path.join();
            if (!only.has(list)) { const beside = [...queue, ...found.filter((f) => f.i === i)].find((o) => o.row !== q.row && o.path.join() === list)?.row; let yes = false;
              if (beside !== undefined && same(await showing(), at1) && await press(beside)) { const now = new Set(await showing()); yes = more.filter((x) => now.has(x)).length <= more.length * 0.1 && at0.filter((x) => now.has(x)).length >= at0.length * 0.9; }
              only.set(list, yes); }
            if (only.get(list)) { u = { x: 1 }; out.inTurn = (out.inTurn || 0) + 1; } }
          let one = null; if (pairs) for (const f of found) if (f.i === i && f.path.join() === q.path.join() && does(f) === does({ ch: r.ch, u: u || {} }) && await inOne(f.row, q.row)) { one = f; break; }
          // A row that only holds another one opening the very same thing, and has no way back of its own (its middle moved as
          // it grew, and the second press landed on what it had opened), is no row: with the inner one open, a press found the
          // outer one still shut and opened it again. Guests on Earth's "Learn" never folded in (2026-12-30).
          // PRESERVE_OFF=levelsHolder
          const opens = (ch) => JSON.stringify(ch.map(([k, d]) => [String(k), Object.entries(d).filter(([a]) => !/tab-?index/i.test(a)).map(([a, v]) => [a, v[1]]).sort()]).filter(([, l]) => l.length).sort());
          const twin = !one && !ruleOff('levelsHolder') && found.filter((f) => f.i === i && f.path.join() === q.path.join() && !!f.u.again !== !!u?.again && !f.u.by && !u?.by && opens(f.ch) === opens(r.ch));
          let holder = null; for (const f of twin || []) { const [o, n] = u?.again ? [f.row, q.row] : [q.row, f.row]; if (await page.evaluate(([o, n]) => { const L = window.__pvLv, x = L.els.get(o), y = L.els.get(n); return !!x && !!y && x !== y && x.contains(y); }, [o, n]).catch(() => false)) { holder = u?.again ? f : q; break; } }
          if (holder) { skip('holds the row'); if (holder !== q) found.splice(found.indexOf(holder), 1); }
          if (holder === q) { /* the inner row is kept already */ }
          else if (one) { (one.also ||= []).push(q.row); paired++; out.pairs = (out.pairs || 0) + 1; }
          else found.push({ ...q, i, ch: r.ch, u: u || {} });
          // The words round an arrow, a link with an address of its own: whether they open the level too is seen by pressing
          // them, after all the arrows (Premiata's "Sneakers" does, its "Zaini" goes to a page).
          if (pairs && !one) { const k = await page.evaluate((k) => { const L = window.__pvLv, e = L.els.get(k), a = e && !e.matches('a,button') && e.closest('a[href],button'); return a && (a.innerText || '').trim() && a.getBoundingClientRect().width > 3 * e.getBoundingClientRect().width ? L.ref(a) : null; }, q.row).catch(() => null);
            if (k !== null && !seen.has(k)) { seen.add(k); queue.push({ row: k, path: q.path, words: true }); } }
          for (const k of deeper) if (!seen.has(k) && !(u?.by || []).includes(k)) { seen.add(k); const at = queue.findIndex((x) => x.words); queue.splice(at < 0 ? queue.length : at, 0, { row: k, path: [q.row], deep: true }); }
        }
        // Back to the menu as it opened, for the next row.
        // (From a row inside a level by the rows that lead there, where they shut what they open. Girlfriend's menu, shut
        // whole with "Shop" open in it, did not open again, and only the first of its four inner rows was recorded;
        // 2026-12-28. PRESERVE_OFF=levelsStepBack)
        // (And by the level's own way back where it has one. Dorina's site counts how deep the menu stands, and a menu shut
        // whole from its third level left the count one too high: each level after that opened a panel's width too far to
        // the left, and five rows were never reached; Shopify working set, 2026-12-29. PRESERVE_OFF=levelsBackOut)
        if (q.path.length && !ruleOff('levelsStepBack')) for (const k of [...q.path].reverse()) { if (same(await showing(), shown)) break; const f = found.find((f) => f.i === i && f.row === k), by = f?.u?.again ? k : ruleOff('levelsBackOut') ? null : f?.u?.by?.[0]; if (by == null || !(await press(by))) break; }
        if (!same(await showing(), shown)) { await shut(); if (!(menu = await reopen())) break; }
      }
      // A row that leads to a place on this very page: whether the site shuts the menu as it goes there. Contour & Kin's
      // "On-Body" does; in the copy the page went to the section with the menu still open over it (2026-12-28). One such
      // row is pressed. PRESERVE_OFF=menuJump
      if (menu && !ruleOff('menuJump') && !late()) {
        const leads = (l) => page.evaluate((l) => l.find((k) => { const e = window.__pvLv.els.get(k); if (!e || e.localName !== 'a' || !e.hasAttribute('href')) return false;
          const u = e.href.split('#'); if (u.length !== 2 || u[1].length < 1 || u[0] !== location.href.split('#')[0]) return false;
          let to; try { to = document.getElementById(decodeURIComponent(u[1])); } catch {} return !!to && !to.closest('header,nav,dialog,[role=dialog]') && !to.contains(e) && to.checkVisibility(); }) ?? null, l);
        const k = await leads(menu);
        if (k !== null && await press(k)) {
          const left = await showing(); if (menu.filter((x) => left.includes(x)).length <= menu.length * 0.2) out.jumps = [...(out.jumps || []), i];
          await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await sleep(200);
        }
      }
      await shut();
    }
  } catch (e) { out.error = String(e.message).split('\n')[0]; }
  await page.unroute('**/*', stay).catch(() => {});
  // Into the page's list of states, each hanging from the one it opens inside.
  out.kept = await page.evaluate(async ([found, url0, jumps, othersOff]) => {
    const L = window.__pvLv, el = document.getElementById('preserve-acts-data'); if (location.href.split('#')[0] !== url0.split('#')[0] || !L) return 0;
    L.mend();
    const D = JSON.parse(el.textContent); let n = 0, top = 0; for (const e of document.querySelectorAll('[data-pv-at]')) top = Math.max(top, +e.getAttribute('data-pv-at') || 0);
    const S = window.__pvActs; if (S) S.n = Math.max(S.n, top + 1);
    const mark = (e) => { if (!e.hasAttribute('data-pv-at')) e.setAttribute('data-pv-at', String(S ? S.n++ : ++top)); return e.getAttribute('data-pv-at'); };
    const id = (k) => { const e = L.els.get(k) && L.saved(L.els.get(k)); return e ? mark(e) : null; };
    for (const i of jumps) (D[i].u ||= {}).jump = 1;
    const byRow = {};
    for (const f of found) {
      const up = f.path.length ? byRow[`${f.i}|${f.path[f.path.length - 1]}`] : D[f.i]; if (!up || !(Object.keys(f.changes).length || (L.kept.get(f.row) || []).length)) continue;
      const t = id(f.row); if (t === null) continue;
      // (Words that stand on another row's own control are that control's, not this row's doing: Premiata's language box, a
      // row that opens a list, said the last language tried after any other row was pressed; Shopify, 2026-12-29.
      // PRESERVE_OFF=levelsOthersWords)
      const row = L.els.get(f.row), others = othersOff ? [] : found.filter((g) => g.row !== f.row && !g.u.tab && !(f.also || []).includes(g.row)).map((g) => L.els.get(g.row)).filter((e) => e && !e.contains(row));
      const ch = {}; for (const k in f.changes) { let c = f.changes[k]; const el = L.els.get(+k);
        if (c.w && el && !othersOff && (row?.contains(el) ? c.w[0] === c.w[1] && !f.u.tab : others.some((e) => e.contains(el)))) { const { w, ...rest } = c; if (!Object.keys(rest).length) continue; c = rest; }
        const x = id(+k); if (x === null) continue; ch[x] = c;
        // Words on the row itself ("more", "less") go back when it shuts; a heading keeps them while the level slides away, as live.
        if (ch[x].w && f.u.tab) { const w = L.rest.get(L.els.get(+k))?.['::words']; if (w !== undefined) ch[x] = { ...ch[x], w: [w, ch[x].w[1]] }; }
        else if (ch[x].w && !L.els.get(f.row)?.contains(L.els.get(+k))) ch[x] = { ...ch[x], w: [null, ch[x].w[1]] }; }
      const add = L.place(f.row).map(mark);
      const u = f.u.by ? { ...f.u, by: f.u.by.map(id).filter((x) => x !== null) } : f.u;
      const s = { k: 'n', id: `n${n}`, in: (up.id ||= `p${f.i}`), t: [t, ...(f.also || []).map(id).filter((x) => x !== null)], ch, add, u }; D.push(s); byRow[`${f.i}|${f.row}`] = s; n++;
    }
    el.textContent = JSON.stringify(D); return n;
  }, [found.map((f) => {
    const changes = {};
    for (const [k, d, tag] of f.ch) for (const [attr, [ov, nv]] of Object.entries(d)) {
      if (attr === '::words') { if (ov !== null && nv !== null) (changes[k] ||= {}).w = [ov, nv]; continue; }
      if (LAZY_ATTR.test(attr) && /^(img|source|video|picture)$/.test(tag)) continue;
      if (/https?:|url\(/i.test(nv || '') || /https?:|url\(/i.test(ov || '')) continue;
      const x = splitChange(attr, ov, nv); if (!x) continue;
      const o = (changes[k] ||= {}); if (x.c) o.c = x.c; if (x.s) o.s = x.s; if (x.a) o.a = { ...(o.a || {}), ...x.a };
    }
    return { i: f.i, row: f.row, also: f.also, path: f.path, u: f.u, changes };
  }), url0, out.jumps || [], ruleOff('levelsOthersWords')]).catch((e) => { out.error = String(e.message).split('\n')[0]; return 0; });
  await putBack().catch(() => {});
  // The menu opened again for its rows can draw its lists anew and keep them: SoccerMaxx's submenus put a fresh list in
  // place of the old each time the menu opens and shuts. The press recorder had hidden the one left beside the list its
  // state holds (its LEFTOVERS), but the opening here swapped that one for another, unhidden, and each submenu showed
  // its rows twice in the copy (Shopify, 2026-12-28). Such a twin of a state's part, in a holder that is out of sight,
  // is hidden the same way; one that a state speaks of stays. PRESERVE_OFF=levelsTwins
  if (!ruleOff('levelsTwins')) out.twins = await page.evaluate(() => {
    let n = 0; const kind = (e) => e.tagName + '|' + e.id + '|' + [...e.classList].join(' ');
    for (const e of document.querySelectorAll('[data-pv-hide][data-pv-at]:not([data-pv-left])')) {
      const p = e.parentElement; if (!p || p === document.body || p.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      for (const c of p.children) { if (c === e || c.hasAttribute('data-pv-hide') || c.hasAttribute('data-pv-at') || c.querySelector('[data-pv-at]') || kind(c) !== kind(e)) continue;
        c.setAttribute('data-pv-hide', c.style.getPropertyValue('display')); c.setAttribute('data-pv-left', ''); c.style.setProperty('display', 'none', 'important'); n++; }
    }
    return n;
  }).catch(() => 0);
  await page.evaluate((y) => { document.getElementById('pv-levels-pass')?.remove(); const L = window.__pvLv; if (L) { removeEventListener('click', L.stay); removeEventListener('submit', L.noSend, true); delete window.__pvLv; } document.activeElement?.blur?.(); scrollTo({ top: y, behavior: 'instant' }); }, y0).catch(() => {});
  await page.mouse.move(-2, 300).catch(() => {});
  out.ms = Date.now() - t0;
  return out;
}

// The check's side: with the phone menu open, one of its rows that hold more is pressed, and what new controls show is
// counted. `row` is a number (that row, counted from the top) or the name of the row the other side pressed.
// Read by gate.mjs on the live page first, then on the copy for the rows that open more there.
export async function pressMenuRow(page, openMenu, row = 0, deeper = null, prof = 'mobile') {
  const tap = (x, y) => (prof === 'mobile' ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await page.evaluate(LEVELS_INIT);
  const before = await page.evaluate(() => window.__pvLv.now().map((x) => x[0]));
  if (!(await openMenu())) return { state: 'shut' };
  await sleep(900);
  const find = (before, row) => page.evaluate(([before, row]) => {
    const L = window.__pvLv, had = new Set(before), open = L.now().filter(([k]) => !had.has(k) && !L.els.get(k).closest('main,#main,#MainContent,[role=main]')).map((x) => x[0]);
    // A row's name: its own words, else those of the line it stands on (a bare arrow beside "Women", or one that says only
    // "See more" to a screen reader, as all of Girlfriend's do).
    const name = (k) => { let e = L.els.get(k), t = ''; for (let i = 0; e && i < 4 && !t; i++, e = e.parentElement) t = (e.innerText || '').split('\n').map((x) => x.trim()).find((x) => x && !/^((see|show|view|open|expand|toggle|close) ?(more|less|all|(sub)? ?-?menu|navigation)?|more|less|sub ?-?menu|[+\u2212\u203a>-])$/i.test(x)) || ''; return t.replace(/\s+/g, ' ').slice(0, 40).toLowerCase(); };
    // (A line with a link and an arrow of the same name is one row: its button, not its link.)
    const btn = (k) => (L.els.get(k).matches('a,li') ? 0 : 1), all = L.rows(open).map((k) => [k, name(k)]).filter((x) => x[1]);
    // (Rows on different lines that all say the same, "All collections", go by their line.)
    const li = (k) => L.els.get(k).closest('li'), same = all.map((x) => all.some((y) => y !== x && y[1] === x[1] && li(y[0]) && li(x[0]) && li(y[0]) !== li(x[0])));
    all.forEach((x, i) => { if (same[i]) x[1] = ((li(x[0]).innerText || '').split('\n').map((t) => t.trim()).find(Boolean) || x[1]).replace(/\s+/g, ' ').slice(0, 40).toLowerCase(); });
    const rows = [...new Set(all.map((x) => x[1]))].map((n) => all.filter((x) => x[1] === n).sort((a, b) => btn(b[0]) - btn(a[0]))[0]), hit = typeof row === 'number' ? rows[row] : rows.find((x) => x[1] === row);
    if (!hit) return { rows: rows.length }; const p = L.bring(hit[0]); return { rows: rows.length, name: hit[1], p, id: hit[0], was: L.now().map((x) => x[0]) };
  }, [before, row]);
  const r = await find(before, row);
  if (!r.p) return { state: r.name ? 'covered' : 'no row', rows: r.rows, name: r.name };
  const shows = (was) => page.evaluate((was) => { const s = new Set(was); return window.__pvLv.now().filter((x) => !s.has(x[0]) && x[1] && !window.__pvLv.els.get(x[0]).closest('main,#main,#MainContent,[role=main]')).length; }, was);
  await tap(r.p[0], r.p[1]); await sleep(1200);
  const out = { state: 'pressed', rows: r.rows, name: r.name, opened: await shows(r.was) };
  // The level it opened can hold rows that hold more: the first of those (or the one the other side pressed) is pressed
  // too. Girlfriend's "Shop, Leggings" opened nothing in the copy while "Shop" did, and the check passed it (Shopify,
  // 2026-12-28). PRESERVE_OFF=menuRowsDeeper
  if (out.opened >= 2 && deeper !== false && !ruleOff('menuRowsDeeper')) {
    const q = await find(r.was, deeper ?? 0).catch(() => null);
    if (q?.p && q.name !== r.name) { await tap(q.p[0], q.p[1]); await sleep(1200); out.inner = { name: q.name, opened: await shows(q.was) }; }
  }
  // Tapped once more, a row that folds out folds in again, with the menu still open. Guests on Earth's "Learn" stayed open in
  // the copy and nothing said so (Shopify, 2026-12-30). PRESERVE_OFF=menuRowsFold
  if (out.opened >= 2 && !ruleOff('menuRowsFold')) {
    await tap(r.p[0], r.p[1]); await sleep(1200);
    out.folds = await page.evaluate((was) => { const s = new Set(was), l = window.__pvLv.now().map((x) => x[0]); return was.filter((k) => l.includes(k)).length >= was.length * 0.9; }, r.was).then(async (there) => there && (await shows(r.was)) === 0).catch(() => null);
    // One that does not fold in can be a tab: the one beside it brings back what stood there. Almada's "Shop" did nothing in
    // the copy once "Explore" was open, and the check passed it (2027-01-01). PRESERVE_OFF=menuTabsBack
    if (out.folds === false && !ruleOff('menuTabsBack')) {
      const beside = await page.evaluate(([id, was]) => { const L = window.__pvLv, e = L.els.get(id), text = (x) => (x.innerText || '').trim();
        return [...(e?.parentElement?.children || [])].filter((x) => x !== e && x.localName === e.localName && text(x) && text(x).length < 40 && !/^(?!#|javascript:)./.test(x.getAttribute('href') || '') && was.includes(L.ref(x))).slice(0, 2).map((x) => { const r = x.getBoundingClientRect(), x0 = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x0, y); return h && (x.contains(h) || h.contains(x)) ? { name: text(x).toLowerCase(), at: [x0, y] } : null; }).filter(Boolean); }, [r.id, r.was]).catch(() => []);
      for (const t of beside) { await tap(...t.at); await sleep(1200); const ok = await page.evaluate((was) => { const l = window.__pvLv.now().map((x) => x[0]); return was.filter((k) => l.includes(k)).length >= was.length * 0.9; }, r.was).catch(() => false); out.back = { name: t.name, ok: ok && (await shows(r.was)) === 0 }; if (out.back.ok) break; }
    }
  }
  return out;
}

// Rows that open at least two more controls on the live page and none in the copy.
export const deadRows = (live, copy) => (live || []).filter((l) => l.state === 'pressed' && l.opened >= 2).map((l) => {
  const c = (copy || []).find((x) => x.name === l.name); if (!c || c.state !== 'pressed') return null;
  if (c.opened === 0) return l.name;
  if (l.back?.ok && c.back && !c.back.ok) return `${l.name} \u203a ${l.back.name}`;
  return l.inner?.opened >= 2 && c.inner?.name === l.inner.name && c.inner.opened === 0 ? `${l.name} \u203a ${l.inner.name}` : null;
}).filter(Boolean);

// Rows that a second tap folds in on the live page and leaves open in the copy.
export const stuckRows = (live, copy) => (live || []).filter((l) => l.folds === true && (copy || []).some((c) => c.name === l.name && c.opened >= 2 && c.folds === false)).map((l) => l.name);

// The check's side again: with the phone menu open, the small signs in its upper part (an X) are pressed one after the
// other until the menu has gone, and failing those the place its button stood. Premiata's menu shut by its X on the live
// page and not in the copy, on a phone, where there is no Escape key (Shopify working set, 2026-12-29).
export async function pressMenuShut(page, openMenu) {
  await page.evaluate(LEVELS_INIT);
  const before = await page.evaluate(() => window.__pvLv.now().map((x) => x[0]));
  await page.evaluate(() => addEventListener('pointerdown', (e) => { window.__pvTap = [Math.round(e.clientX), Math.round(e.clientY)]; window.__pvTapOn = e.target.closest('button,a,summary,label,[role=button]') || e.target; }, true));
  const bare = ruleOff('menuBackdrop') ? null : await page.evaluate(layersNow).catch(() => null);
  if (!(await openMenu())) return { state: 'shut' };
  const from = page.url().split('#')[0], opener = await page.evaluate(() => window.__pvTap || null);
  await sleep(900);
  const now = () => page.evaluate(() => window.__pvLv.now().map((x) => x[0]));
  const open = (await now()).filter((k) => !before.includes(k));
  // (How many of them stand on the screen: a menu opened part way down the page can hang above it, see pressMenuDown.)
  const seen = await page.evaluate((open) => open.filter((k) => { const r = window.__pvLv.els.get(k).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x > 0 && x < innerWidth && y > 0 && y < innerHeight; }).length, open);
  if (open.length < 3) return { state: 'few', open: open.length, seen };
  // What the menu does to the page behind it (header-menus.mjs layersNow).
  const behind = bare && { rest: bare, open: await page.evaluate(layersNow).catch(() => null) };
  const signs = await page.evaluate((open) => { const L = window.__pvLv;
    return open.map((k) => { const e = L.els.get(k), r = e.getBoundingClientRect(), says = ['aria-label', 'title', 'class', 'id'].map((a) => e.getAttribute(a)).join(' ') + ' ' + e.getAttributeNames().join(' ');
      const named = /close|dismiss|chiud|ferme|schlie|cerrar|fechar|sluit|閉じる/i.test(says), bare = !!e.querySelector('svg,img,i') && (e.innerText || '').trim().length < 3, l = e.closest('a[href]') || e.querySelector('a[href]'), away = !!l && !/^(#.*|javascript:.*)?$/.test(l.getAttribute('href'));
      const x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y);
      return { k, named, ok: !away && (named || bare) && r.width <= 100 && r.height <= 100 && r.top < innerHeight * 0.4 && !!h && (e.contains(h) || h.contains(e)), at: [Math.round(x), Math.round(y)] }; })
      .filter((x) => x.ok).sort((a, b) => b.named - a.named || a.at[1] - b.at[1]).slice(0, 3).map(({ named, at }) => ({ named, at })); }, open);
  // An X that is no button to the browser, only an element of the site's own shown as something to press and called "close"
  // (Homebred's), is pressed first; and the spot the menu's button stood on is left alone where a link that goes elsewhere
  // has come to lie there, which said "shuts" of the live page and "stays" of the copy (2027-01-01). PRESERVE_OFF=menuSignPlain
  if (!ruleOff('menuSignPlain')) {
    const more = await page.evaluate(() => [...document.querySelectorAll('[aria-label*="close" i],[title*="close" i],[class*="close" i],[id*="close" i]')].map((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = r.width > 4 && r.height > 4 && document.elementFromPoint(x, y), l = e.closest('a[href]');
      return h && (e === h || e.contains(h)) && r.width <= 100 && r.height <= 100 && y < innerHeight * 0.4 && getComputedStyle(e).cursor === 'pointer' && !(l && !/^(#.*|javascript:.*)?$/.test(l.getAttribute('href'))) ? { named: true, at: [Math.round(x), Math.round(y)] } : null; }).filter(Boolean).slice(0, 2));
    signs.unshift(...more.filter((m) => !signs.some((s) => s.named && Math.hypot(s.at[0] - m.at[0], s.at[1] - m.at[1]) < 12)));
  }
  const goes = !!opener && !ruleOff('menuSignPlain') && await page.evaluate(([x, y]) => { const l = document.elementFromPoint(x, y)?.closest('a[href]'); return !!l && !/^(#.*|javascript:.*)?$/.test(l.getAttribute('href')); }, opener);
  // (The menu's own button may have moved as the menu opened: Primitive Skate's header slides up over its announcement bar,
  // and the spot pressed first then lies under the menu's first row, which read as a menu that cannot be closed; 2027-01-02.
  // PRESERVE_OFF=menuButtonMoved)
  const moved = opener && !ruleOff('menuButtonMoved') ? await page.evaluate(([x, y]) => { const e = window.__pvTapOn; if (!e || !e.isConnected) return null;
    const r = e.getBoundingClientRect(), a = Math.round(r.left + r.width / 2), b = Math.round(r.top + r.height / 2), h = r.width > 4 && r.height > 4 && document.elementFromPoint(a, b), l = e.closest('a[href]');
    return h && (e === h || e.contains(h)) && Math.hypot(a - x, b - y) > 12 && r.width <= 100 && !(l && !/^(#.*|javascript:.*)?$/.test(l.getAttribute('href'))) ? [a, b] : null; }, opener) : null;
  if (moved) signs.push({ at: moved });
  if (opener && !goes) signs.push({ at: opener });
  for (const s of signs) {
    await page.touchscreen.tap(...s.at); await sleep(1100);
    if (page.url().split('#')[0] !== from) return { state: 'left the page' };
    // (Up to a third may be left: a slideshow beside the menu turned while it was open, and two of its links were counted as
    // the menu's, so Little Big Bikes' menu read as open when it had shut; 2027-01-02. PRESERVE_OFF=menuShutThird)
    const left = await now().catch(() => open); const swapped = !ruleOff('menuSwapped') && left.filter((k) => !before.includes(k) && !open.includes(k)).length >= 3;
    // (Another list in its place is no shut menu: a tab inside Penny Skateboards' menu swaps its whole list, and a press on
    // it read as the menu shutting, in a copy whose X did nothing; 2027-01-02. PRESERVE_OFF=menuSwapped)
    if (!swapped && open.filter((k) => left.includes(k)).length <= open.length * (ruleOff('menuShutThird') ? 0.2 : 0.34)) return { state: 'pressed', shut: true, at: s.at, open: open.length, seen, behind };
  }
  return { state: signs.length ? 'pressed' : 'no sign', shut: false, open: open.length, seen, behind };
}
// Shuts on the live page and stays here.
export const menuStays = (live, copy) => !!(live?.shut && copy && copy.open >= 3 && copy.shut === false);
// The same press and close part way down the page, where a visitor reading on opens the menu from a header that came along:
// the menu is to come on the screen there too, and the page to stand where it stood once it is shut. Ecostrong's and
// Hazlewood's menus hung above the screen, and closing Little Big Bikes' put the visitor back at the top; the check passed
// all three, pressing at the top only (Shopify working set, 2027-01-01). { from, tapped, after } are places on the page.
export async function pressMenuDown(page, openMenu, y = 600) {
  const at = () => page.evaluate(() => Math.round(scrollY)), go = async () => { for (const t of [y * 0.5, y, y * 1.5, y * 1.2, y]) { await page.evaluate((t) => scrollTo({ top: t, behavior: 'instant' }), t); await sleep(160); } await sleep(700); return at(); };
  let from = await go();
  // (A store's own pop-up holds its page still while it is up, hidden by us or not: shut as a visitor can shut it.)
  if (from < y * 0.6) { await page.keyboard.press('Escape'); await sleep(900); from = await go(); }
  if (from < y * 0.6) return { state: 'does not scroll' };
  await page.evaluate(() => addEventListener('pointerdown', () => { window.__pvTapY ??= Math.round(scrollY); }, true));
  const r = await pressMenuShut(page, openMenu); await sleep(400);
  return { ...r, from, tapped: await page.evaluate(() => window.__pvTapY ?? null).catch(() => null), after: await at().catch(() => null) };
}
// What goes wrong there on the copy alone: 'gone' (the menu is not on the screen), 'place' (the visitor's place is lost).
// Only where the live page's button was pressed without the page moving, its menu came and shut, and the page stayed.
export const menuDownFault = (live, copy) => {
  const still = (r) => r && r.tapped !== null && Math.abs(r.tapped - r.from) < 40;
  if (!still(live) || !live.shut || !(live.seen >= 3) || Math.abs(live.after - live.from) > 40 || !still(copy)) return null;
  if (!(copy.seen >= Math.max(1, live.seen * 0.34))) return 'gone';
  // (Also where the press brought the page to its top and something else there counts as still open: Yellowbox's closing
  // went to the top, its announcement bar came back with it, and the check passed it; 2027-01-02. PRESERVE_OFF=menuPlaceAnyway)
  return (copy.shut || (copy.state === 'pressed' && !ruleOff('menuPlaceAnyway'))) && Math.abs(copy.after - copy.from) > 40 ? 'place' : null;
};

// A style a press sets can be written with a variable of the theme's stylesheet, which the copy does not carry: Aglaiaco's
// second menu panel goes to "translateX(calc(var(--transform-logical-flip) * 100%)" and lay hidden under the first one
// in the copy (Shopify held-back stores, 2027-01-01). Such a variable is written out as it stands on that element, unless an
// element around it holds it in its own style: those come along. Run in the page over its list of states.
export function actsVars() {
  const el = document.getElementById('preserve-acts-data'); if (!el) return 0; let D; try { D = JSON.parse(el.textContent); } catch { return 0; } let n = 0;
  const own = (e, name) => { for (let x = e; x; x = x.parentElement) if (x.style && x.style.getPropertyValue(name)) return true; return false; };
  const lit = (e, v) => { if (typeof v !== 'string' || !/var\(/.test(v)) return v; let t = v, done = true; const cs = getComputedStyle(e);
    for (let k = 0; k < 12; k++) { const m = /var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/.exec(t); if (!m) break; const val = own(e, m[1]) ? '' : cs.getPropertyValue(m[1]).trim() || (m[2] || '').trim(); if (!val || val.length > 200 || /url\(/.test(val)) { done = false; break; } t = t.slice(0, m.index) + val + t.slice(m.index + m[0].length); }
    if (!done || /var\(/.test(t)) return v; const open = (t.match(/\(/g) || []).length - (t.match(/\)/g) || []).length; n++; return open > 0 ? t + ')'.repeat(open) : t; };
  for (const d of D) for (const id in d.ch || {}) { const s = d.ch[id].s, e = s && document.querySelector(`[data-pv-at="${id}"]`); if (e) for (const k in s) if (!k.startsWith('--')) s[k] = s[k].map((v) => lit(e, v)); }
  if (n) el.textContent = JSON.stringify(D); return n;
}
