// Runs inside the copy page (own-css.mjs injects it). Works out, for every element marked data-pz, which declarations
// win the cascade from the page's stylesheets right now, with every var() replaced by its value on that element.
// Doing the cascade here, in one pass over the rules, takes about a second a page; asking DevTools element by element
// (the first probe) took two to three minutes.
//
// window.__oc.capture() -> { [pz]: { '': [[prop, value, important], ...], '::before': [...], ... } }
// window.__oc.hoverTargets(cap), captureHover(pz): the same for hover, one hovered element at a time.
// window.__oc.keyframes(names), fontFaces(), inlineVars(), inlineVarDecls(), breakpoints()
(() => {
  const PSEUDO_EL = /::?(before|after|first-line|first-letter|placeholder|marker|selection|backdrop|file-selector-button|-webkit-[\w-]+|-moz-[\w-]+)(?![\w-])/i;
  const DYNAMIC = /:(hover|active|focus|focus-visible|focus-within|visited|target)(?![\w-])/;
  const DYNAMIC_G = new RegExp(DYNAMIC.source, 'g');
  // At rest nothing is hovered, focused or active: those parts never match (so ":not(:hover)" always does).
  const atRest = (sel) => sel.replace(DYNAMIC_G, '[data-pzn]');
  const hovered = (sel) => atRest(sel.replace(/:hover(?![\w-])/g, '[data-pzh]'));

  // Split at top-level commas (not inside parentheses, brackets or quotes).
  function splitTop(s, sep) {
    const out = []; let depth = 0, q = null, cur = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { cur += ch; if (ch === '\\') { cur += s[++i] || ''; } else if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === '(' || ch === '[') depth++;
      if (ch === ')' || ch === ']') depth--;
      if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map((x) => x.trim()).filter(Boolean);
  }

  // Selector specificity [ids, classes, types].
  function spec(sel) {
    // An escaped character is part of a name, never a sign: ".xl\\:text-lg" is one class, not a class and a
    // pseudo-class, and ".top-\\[10px\\]" holds no attribute test (SoccerMaxx's menu links took the line height of
    // ".xl\\:text-lg" over ".mega-menu__nav ul a", every menu grew, and the page came out 36 px taller: held for
    // own-stylesheet-mismatch, Shopify round 2, 2026-12-10).
    let a = 0, b = 0, c = 0, s = sel.replace(/\\(?:[0-9a-fA-F]{1,6}\s?|[\s\S])/g, 'x');
    // (":where(…)" counts for nothing, whatever it holds, so it goes first: with a ":has(…)" inside, that one was
    // counted, and Cranks and Coffee's rule that greys the other header links also greyed the one pointed at;
    // Shopify, 2026-12-29. window.__ocWhereLast)
    if (!window.__ocWhereLast) for (let i; (i = s.indexOf(':where(')) >= 0;) { let k = i + 7; for (let d = 1; k < s.length && d; k++) d += s[k] === '(' ? 1 : s[k] === ')' ? -1 : 0; s = s.slice(0, i) + ' ' + s.slice(k); }
    s = s.replace(/:(not|is|has|matches|-webkit-any)\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/g, (_, fn, inner) => {
      let best = [0, 0, 0];
      for (const x of splitTop(inner, ',')) { const t = spec(x); if (t[0] > best[0] || (t[0] === best[0] && (t[1] > best[1] || (t[1] === best[1] && t[2] > best[2])))) best = t; }
      a += best[0]; b += best[1]; c += best[2]; return ' ';
    });
    s = s.replace(/:where\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, ' ');
    s = s.replace(/\[[^\]]*\]/g, () => { b++; return ' '; });
    s = s.replace(/"[^"]*"|'[^']*'/g, ' ');
    s = s.replace(/#[\w-]+/g, () => { a++; return ' '; });
    s = s.replace(/::[\w-]+(\([^)]*\))?/g, () => { c++; return ' '; });
    s = s.replace(/:(before|after|first-line|first-letter)(?![\w-])/g, () => { c++; return ' '; });
    s = s.replace(/:[\w-]+(\([^)]*\))?/g, () => { b++; return ' '; });
    s = s.replace(/\.[\w-]+/g, () => { b++; return ' '; });
    s = s.replace(/(^|[\s>+~(])([a-zA-Z][\w-]*)/g, (_, p) => { c++; return p; });
    return [a, b, c];
  }
  const specNum = (t) => t[0] * 1e6 + t[1] * 1e3 + t[2];

  // The browser writes a rule's numbers back with six digits, which is not enough for a size that scales with the
  // window: cim.io's root size, written 0.5208333333333333vw, came back 0.520833vw, and at a 1920-wide window, where
  // it is a whole 18px, the root came out a hair under, boxes rounded down and the page was 3px shorter (Webflow,
  // 2026-12-22). A value that holds a number of six digits or more is read again as numbers (CSS Typed OM) and
  // written with all of them; anything that reading does not give as plain arithmetic stays as the browser wrote it.
  const LONG_NUM = /(?:\d*\.\d+|\d+)/g;
  const sixDigits = (v) => (v.match(LONG_NUM) || []).some((x) => x.replace('.', '').replace(/^0+/, '').length >= 6 && x.includes('.'));
  function exactMath(m, top) {
    const wrap = (t) => (top ? 'calc(' + t + ')' : '(' + t + ')');
    try {
      if (typeof CSSUnitValue !== 'undefined' && m instanceof CSSUnitValue) { if (!isFinite(m.value)) return null; const n = String(m.value); if (/e/i.test(n)) return null; return n + (m.unit === 'number' ? '' : m.unit === 'percent' ? '%' : m.unit); }
      const each = (vs) => { const o = [...vs].map((x) => exactMath(x, false)); return o.some((x) => x == null) ? null : o; };
      if (m instanceof CSSMathSum) { const o = each(m.values); return o && wrap(o.join(' + ')); }
      if (m instanceof CSSMathProduct) { const o = each(m.values); return o && wrap(o.join(' * ')); }
      if (m instanceof CSSMathNegate) { const o = exactMath(m.value, false); return o && wrap('-1 * ' + o); }
      if (m instanceof CSSMathInvert) { const o = exactMath(m.value, false); return o && wrap('1 / ' + o); }
      if (m instanceof CSSMathMin || m instanceof CSSMathMax) { const o = each(m.values); return o && (m instanceof CSSMathMin ? 'min(' : 'max(') + o.join(', ') + ')'; }
      if (typeof CSSMathClamp !== 'undefined' && m instanceof CSSMathClamp) { const o = each([m.lower, m.value, m.upper]); return o && 'clamp(' + o.join(', ') + ')'; }
    } catch {}
    return null;
  }
  function exact(style, name, v) {
    if (window.__ocNoExact || !sixDigits(v) || /var\(|url\(|env\(/.test(v)) return v;
    let m = null; try { const map = style.parentRule && style.parentRule.styleMap; m = map ? map.get(name) : null; } catch { return v; }
    return (m && exactMath(m, true)) || v;
  }
  // Declarations as written in a rule (shorthands kept, so var() inside shorthands survives).
  // (A style attribute is read as written. The browser's own text for it cannot write a shorthand that holds a
  // variable once a longhand of it follows: Billow's button, "background: linear-gradient(var(--token…), …)" then
  // "background-color: transparent", came back as "background-image: ;" and the other longhands with no value, and
  // the copy's button had no colour at all. Framer sites, 2026-12-22.)
  function decls(style, text) {
    const out = [];
    for (const d of splitTop(text != null ? text : style.cssText, ';')) {
      const i = d.indexOf(':'); if (i < 0) continue;
      const name = d.slice(0, i).trim().toLowerCase(); let v = d.slice(i + 1).trim();
      if (!name || name.startsWith('--')) continue;
      const imp = /!\s*important\s*$/i.test(v); if (imp) v = v.replace(/\s*!\s*important\s*$/i, '');
      v = exact(style, name, v);
      out.push([name, v, imp]);
    }
    return out;
  }

  // url(...) relative to its stylesheet -> absolute.
  const absUrls = (v, base) => v.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => { if (/^(data:|#)/.test(u)) return m; try { return `url("${new URL(u, base).href}")`; } catch { return m; } });

  // Every style rule in order, with its conditions (media/supports), layer and parsed selectors.
  let RULES = null, KEYFRAMES = [], FONTFACES = [], MEDIA = [];
  function collect() {
    RULES = []; KEYFRAMES = []; FONTFACES = []; MEDIA = [];
    let order = 0; const layerRank = new Map();
    // parent: the enclosing style rule's selector, for CSS nesting (rules written inside a rule, as plugins do).
    const nest = (sel, parent) => {
      if (!parent) return sel;
      if (sel.includes('&')) return sel.replace(/&/g, `:is(${parent})`);
      return `:is(${parent}) ${sel}`;
    };
    const walk = (rules, base, conds, layer, parent = null) => {
      for (const r of rules) {
        const t = r.constructor.name;
        if (t === 'CSSImportRule') { if (r.styleSheet) { try { walk(r.styleSheet.cssRules, r.styleSheet.href || base, r.media && r.media.mediaText ? [...conds, ['media', r.media.mediaText]] : conds, layer); } catch {} } continue; }
        if (t === 'CSSMediaRule') { MEDIA.push(r.media.mediaText); walk(r.cssRules, base, [...conds, ['media', r.media.mediaText]], layer, parent); continue; }
        if (t === 'CSSSupportsRule') { if (CSS.supports(r.conditionText)) walk(r.cssRules, base, conds, layer, parent); continue; }
        if (t === 'CSSLayerBlockRule') { const n = (layer ? layer + '.' : '') + (r.name || '#' + order); if (!layerRank.has(n)) layerRank.set(n, layerRank.size); walk(r.cssRules, base, conds, n, parent); continue; }
        if (t === 'CSSLayerStatementRule') { for (const n of r.nameList) if (!layerRank.has(n)) layerRank.set(n, layerRank.size); continue; }
        if (t === 'CSSKeyframesRule') { KEYFRAMES.push({ name: r.name, text: absUrls(r.cssText, base), conds }); continue; }
        if (t === 'CSSFontFaceRule') { FONTFACES.push(absUrls(r.cssText, base)); continue; }
        if (t === 'CSSContainerRule') { walk(r.cssRules, base, [...conds, ['container', r.containerName || '', r.containerQuery || '']], layer, parent); continue; }
        if (t !== 'CSSStyleRule' && t !== 'CSSNestedDeclarations') continue;
        const ds = decls(r.style).map(([n, v, i]) => [n, absUrls(v, base), i]);
        // (Variables a rule sets, kept for parts drawn through <use> only: see spriteParts.)
        const cs = window.__ocSpriteVars ? customs(r.style) : [];
        const pos = order++;
        // Declarations after nested rules (or inside a nested @media) belong to the enclosing rule's selector.
        const own = t === 'CSSNestedDeclarations' ? (parent ? [parent] : []) : splitTop(r.selectorText, ',').map((x) => nest(x, parent));
        if (t === 'CSSStyleRule' && r.cssRules && r.cssRules.length) walk(r.cssRules, base, conds, layer, own.join(', '));
        if (!ds.length && !cs.length) continue;
        for (const sel of own) {
          const pm = sel.match(PSEUDO_EL);
          let pseudo = '', baseSel = sel;
          // A pseudo-element after a space belongs to every descendant (".plyr--full-ui ::-webkit-media-controls": Pilates
          // Fireside, Nov 19, where the phone's own video buttons showed over the player's).
          if (pm) { pseudo = '::' + pm[1].toLowerCase(); baseSel = sel.slice(0, pm.index) + (/\s$/.test(sel.slice(0, pm.index)) ? '*' : '') + sel.slice(pm.index + pm[0].length); }
          baseSel = baseSel.trim() || '*';
          if (/[>+~]\s*$/.test(baseSel)) baseSel += '*';
          const dynamic = DYNAMIC.test(baseSel);
          RULES.push({ sel: dynamic ? atRest(baseSel) : baseSel, raw: baseSel, pseudo, spec: specNum(spec(sel)), order: pos, layer, ds, cs, conds, dynamic, hover: /:hover(?![\w-])/.test(baseSel) });
        }
      }
    };
    for (const s of document.styleSheets) { let rs; try { rs = s.cssRules; } catch { continue; } walk(rs, s.href || document.baseURI, s.media && s.media.mediaText ? [['media', s.media.mediaText]] : [], null); }
    for (const r of RULES) r.lrank = r.layer == null ? 1e9 : layerRank.get(r.layer);
    return { rules: RULES.length, keyframes: KEYFRAMES.length, fontFaces: FONTFACES.length };
  }
  const active = (conds) => conds.every(([k, v]) => k !== 'media' || matchMedia(v).matches);
  // Container queries (@container) hold for an element when its nearest container (an ancestor with container-type,
  // and the name if one is given) is the size the query asks for. They were taken as always holding, so The Dial's
  // book box took its narrow layout (written for boxes under 900px) on a 1320px-wide desktop, 2026-11-18. Width and
  // height in px, em or rem, with and / or / not; anything else is taken as holding, as before.
  function containerOk(e, conds) {
    for (const c of conds) {
      if (c[0] !== 'container') continue;
      const name = c[1], q = c[2];
      let box = null;
      for (let a = e.parentElement; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (!cs.containerType || cs.containerType === 'normal') continue;
        if (name && !cs.containerName.split(/\s+/).includes(name)) continue;
        box = a; break;
      }
      if (!box) { if (/width|height|inline-size|block-size/.test(q)) return false; continue; }
      const bs = getComputedStyle(box), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, em = parseFloat(bs.fontSize) || 16;
      const W = box.clientWidth - parseFloat(bs.paddingLeft) - parseFloat(bs.paddingRight), H = box.clientHeight - parseFloat(bs.paddingTop) - parseFloat(bs.paddingBottom);
      const px = (n, u) => +n * (u === 'em' ? em : u === 'rem' ? rem : 1);
      let bad = false;
      const expr = q.replace(/\(\s*(min-|max-)?(width|height|inline-size|block-size)\s*(:|<=|>=|<|>|=)\s*([\d.]+)(px|em|rem)\s*\)/g, (m, mm, f, op, n, u) => {
        const v = /width|inline/.test(f) ? W : H, x = px(n, u);
        if (mm === 'min-') return String(v >= x); if (mm === 'max-') return String(v <= x);
        return String(op === '<=' ? v <= x : op === '>=' ? v >= x : op === '<' ? v < x : op === '>' ? v > x : v === x);
      }).replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b/g, '!');
      if (!/^[\s()!&|truefals]*$/.test(expr)) bad = true;
      let ok = true; if (!bad) { try { ok = !!Function('return (' + expr + ')')(); } catch { ok = true; } }
      if (!ok) return false;
    }
    return true;
  }

  // Cascade one element's matched rules (already sorted) into its winning declarations, in cascade order.
  // Properties whose names start like a shorthand's but that the shorthand doesn't set. (`flex` wiped out a later
  // `flex-flow: wrap` on margaret rajic's centred header, so the logo and links fell out of place, 2026-11-13; and
  // `transform` wiped out `transform-origin`, so her turned captions turned about their middle and sat on the pictures,
  // 2026-11-18.)
  const SH_KEEP = {
    border: ['border-radius', 'border-collapse', 'border-spacing', 'border-image'],
    flex: ['flex-flow', 'flex-direction', 'flex-wrap'],
    overflow: ['overflow-wrap', 'overflow-anchor', 'overflow-clip-margin'],
    outline: ['outline-offset'],
    background: ['background-blend-mode'],
    grid: ['grid-row', 'grid-column', 'grid-area', 'grid-gap', 'grid-row-gap', 'grid-column-gap'],
    mask: ['mask-type'],
    'text-decoration': ['text-decoration-skip'],
    transform: ['transform-origin', 'transform-style', 'transform-box'],
  };
  // A border side (border-top, border-bottom) sets that side's width, style and colour, never its rounded corners:
  // border-top wiped out an earlier border-top-left-radius, so Marine Federal's slide-out cards lost their rounded
  // corners on desktop (2026-12-05). It showed only in the copying service's browser, which writes that rule's
  // border-top after its corners where a newer one writes border-width.
  const cornerKept = (name, k) => /^border-/.test(name) && !/radius/.test(name) && /-radius$/.test(k);
  // Longhands a shorthand sets whose names don't begin with its own. A longhand a later shorthand has overruled is
  // dead, and must not come back: SoccerMaxx's menu had "column-gap: var(--header-nav-gap)" overruled by a more
  // specific "gap: 0"; both were written out, harmless at the width captured, but where the variable changes at
  // another width only "column-gap" was written again, after the "gap", and the menu wrapped onto two lines
  // (own-stylesheet-mismatch, 7% at 1280 px, Shopify round 2, 2026-12-10).
  const SH_ALSO = {
    gap: ['row-gap', 'column-gap'], 'grid-gap': ['row-gap', 'column-gap', 'grid-row-gap', 'grid-column-gap'],
    inset: ['top', 'right', 'bottom', 'left'], font: ['line-height'], columns: ['column-width', 'column-count'],
    'flex-flow': ['flex-direction', 'flex-wrap'],
    'place-items': ['align-items', 'justify-items'], 'place-content': ['align-content', 'justify-content'], 'place-self': ['align-self', 'justify-self'],
    'border-width': ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'],
    'border-style': ['border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style'],
    'border-color': ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color'],
    'border-radius': ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'],
  };
  // What a shorthand sets is asked of the browser, not guessed from names: "stroke" is no shorthand, yet as a name
  // "stroke-width" begins with it, so a theme's "stroke-width: var(--iconWeight); stroke: currentColor" lost its
  // width, and Penny Skateboards' menu, search and cart icons were drawn a fifth as heavy as on the live page (Shopify
  // round 3, 2026-12-11; the same goes for fill and fill-opacity, clip and clip-path, content and content-visibility,
  // color and color-scheme). A name the browser doesn't know keeps the old rule of names.
  const LONGHANDS = new Map();
  function longhands(name) {
    if (!LONGHANDS.has(name)) {
      const st = document.createElement('div').style;
      st.setProperty(name, 'initial');
      LONGHANDS.set(name, st.length ? new Set([...st].filter((k) => k !== name)) : null);
    }
    return LONGHANDS.get(name);
  }
  // A "both sides" setting written by direction (padding-inline, margin-block, inset-inline and their -start and -end)
  // is dead once a later declaration sets both of the sides it stands for: the browser does not list the sides among
  // what "padding" sets by name, so "padding-inline: var(--page-padding)" stayed beside the more specific
  // "padding: 0 12.5px" that overrules it. Harmless at the width captured, but where the variable changes at another
  // width only the dead one was written again, after the live one: Hikeep's Deals banner stood 960 px wide in a
  // 1920 px window where the live store's is 1375 (own-stylesheet-mismatch 1.9% at 1920 on four copies running,
  // Shopify working set, 2026-12-26). Other platforms (window.__ocSidesOver, set by own-css.mjs).
  const BY_DIR = /^(padding|margin|inset)-(inline|block)(-start|-end)?$/;
  function sidesOf(k) {
    const m = BY_DIR.exec(k); if (!m) return null;
    const pair = m[2] === 'inline' ? ['left', 'right'] : ['top', 'bottom'];
    return m[1] === 'inset' ? pair : pair.map((x) => `${m[1]}-${x}`);
  }
  function cascade(list) {
    const m = new Map(), imp = new Map();
    for (const r of list) for (const [name, v, important] of r.ds) {
      const tgt = important ? imp : m;
      if (SH_ALSO[name]) for (const k of SH_ALSO[name]) tgt.delete(k);
      const ls = longhands(name);
      if (window.__ocSidesOver && ls) for (const k of [...tgt.keys()]) { const sd = sidesOf(k); if (sd && sd.every((x) => ls.has(x))) tgt.delete(k); }
      for (const k of [...tgt.keys()]) if ((ls ? ls.has(k) : k.startsWith(name + '-')) && !(SH_KEEP[name] || []).some((x) => k.startsWith(x)) && !cornerKept(name, k)) tgt.delete(k);
      tgt.delete(name); tgt.set(name, v);
    }
    for (const k of imp.keys()) m.delete(k);
    return [...m].map(([k, v]) => [k, v, false]).concat([...imp].map(([k, v]) => [k, v, true]));
  }
  const cmpNormal = (x, y) => x.lrank - y.lrank || x.spec - y.spec || x.order - y.order;

  // A shorthand written with var() and followed by one of its own longhands (animation: var(--duration) var(--easing)
  // zoomOut; animation-fill-mode: forwards) can't be read back as written: the browser lists the shorthand's other
  // longhands with nothing after the colon. Left like that they are no declaration at all, so Girlfriend
  // Collective's hero stayed at the zoomed-in start of an animation that was no longer there (first Shopify round,
  // 2026-12-09). Each empty one takes the value the browser worked out for that element.
  function filled(el, pseudo, ds) {
    if (!ds.some(([, v]) => v === '')) return ds;
    // Read at rest in the state it is in: an element part-way through a transition (just hovered) would give the
    // value it is leaving, not the one the rule sets.
    const had = el.hasAttribute('style'), tr = el.style.getPropertyValue('transition'), pr = el.style.getPropertyPriority('transition');
    // (Its own transition settings are read first: switched off here, they would read as "none".)
    const cs = getComputedStyle(el, pseudo || null), tv = {};
    for (const [k, v] of ds) if (v === '' && /^transition/.test(k)) tv[k] = cs.getPropertyValue(k).trim();
    el.style.setProperty('transition', 'none', 'important');
    const out = ds.map(([k, v, i]) => (v === '' ? [k, k in tv ? tv[k] : cs.getPropertyValue(k).trim(), i] : [k, v, i])).filter(([, v]) => v !== '');
    if (tr) el.style.setProperty('transition', tr, pr); else el.style.removeProperty('transition');
    if (!had) el.removeAttribute('style');
    return out;
  }

  // Heights the copy measures again for itself (build.mjs MEASURED_VARS_SCRIPT): a rule that uses one names it, and holds
  // the number at the width we measured in to fall back on. With the number alone, "the window less the header" was 9 px
  // short on a narrower phone, whose header is lower (Skinolift's first photo, 2026-12-30). The name is one of ours,
  // which the script sets at other widths only: the theme's own is measured again whenever the header changes, and the
  // page would move with it. Only where the part reads the page's own value. Other platforms (own-css.mjs sets the
  // switch). PRESERVE_OFF=measuredKept
  let measured = null;
  const measuredNames = () => { if (measured) return measured; measured = new Map(); if (window.__pvMeasuredKept) try { for (const b of JSON.parse(document.documentElement.getAttribute('data-pv-mvars')) || []) { const on = b.o === 'b' ? document.body : document.documentElement, v = on.style.getPropertyValue(b.n).trim(); if (b.t === 'e' && /^[\d.]+px$/.test(v) && parseFloat(v) > 0) measured.set(b.n, { on, v }); } } catch { /* none */ } return measured; };

  function resolveVars(el, pseudo, v, prop) {
    let cs = null, map = null;
    // A variable set to nothing ("--tw-backdrop-sepia: ;") is not one that was never set, though both read as no words at
    // all: it stands for nothing, like an empty fallback. Tailwind 3 writes every filter as a row of them, so a blur
    // came out as "blur(4px) unset unset …", which is no value: the page behind Little Cup Coffee's open menu was sharp
    // in the copy (Shopify, 2027-01-02). Other platforms (own-css.mjs sets the switch). PRESERVE_OFF=hollowVars
    const hollow = (n) => { if (!window.__pvHollowVars) return false; try { map = map || el.computedStyleMap(); return map.has(n); } catch { return false; } };
    // What is inside a url() is an address, not CSS: a var() there is text the browser never fills in. Framer writes
    // its logos as a mask whose SVG says fill="var(--…)"; filled in, the address broke, the picture failed to load, and
    // the copy's logo was blank (Billow, Framer sites, 2026-12-22). Set aside while the rest is filled in.
    const urls = [];
    v = v.replace(/url\(\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^)"']*)\s*\)/g, (m) => { urls.push(m); return `\u0000${urls.length - 1}\u0000`; });
    const back = (x) => x.replace(/\u0000(\d+)\u0000/g, (_, i) => urls[+i]);
    for (let g = 0; g < 500 && v.includes('var('); g++) {
      // A name may hold escaped characters: Webflow writes a variable whose source was deleted as
      // "--…medium\<deleted\|variable-d524…\>". Not read as a name, its var() stayed in our rule with nothing to
      // define it, and every spacer using it lost its space (Greater Studio's copy came out 250 shorter with a quarter
      // of the page different; Webflow round 2, 2026-12-10). The browser knows the name without its escapes.
      v = v.replace(/var\(\s*(--(?:[\w-]|[^\x00-\x7f]|\\[0-9a-fA-F]{1,6}\s?|\\[^\n])+)\s*(?:,((?:[^()]|\((?:[^()]|\([^()]*\))*\))*))?\)/, (m, n, fb, at, all) => {
        cs = cs || getComputedStyle(el, pseudo || null);
        const x = cs.getPropertyValue(n.replace(/\\([0-9a-fA-F]{1,6})\s?|\\([^\n])/g, (_, h, c) => (h ? String.fromCodePoint(parseInt(h, 16)) : c))).trim();
        const from = prop && !prop.startsWith('--') && measuredNames().get(n);
        if (from && x && from.on.style.getPropertyValue(n).trim() === x) { urls.push(`var(--pvm${n.slice(1)}, ${from.v})`); return `\u0000${urls.length - 1}\u0000`; }
        // A value stays a word of its own. Webflow's stylesheets are written without the space ("var(--yellow)99%"),
        // and the value run into its neighbour ("#fecb0099%") is no value at all: the browser threw the whole
        // declaration away, and a section lost its background (Innovators Uncensored, Webflow round 0, 2026-12-10).
        // An empty fallback ("var(--x,)") stands for nothing at all, and is no fault: Tailwind writes a backdrop filter
        // as a row of them, one per effect, and ramp.com's menu bar lost its blur to "unset" (2026-12-12).
        const before = all[at - 1], after = all[at + m.length];
        return (before && !/[\s,(/]/.test(before) ? ' ' : '') + (x || (fb != null ? fb.trim() : hollow(n) ? '' : 'unset')) + (after && !/[\s,)/;]/.test(after) ? ' ' : '');
      });
    }
    // A value the variables make into no value at all ("rgb(#0d1e35)" from a colour variable a theme wraps in rgb()):
    // the browser, which only finds out once the variable is filled in, treats the declaration as "unset": the
    // inherited value, or the starting one. Written out filled in, it is thrown away as it is read instead, and
    // whatever the browser gives that kind of element shows: Goondiwindi Cotton's account, search and cart icons took
    // the page's dark blue on the live page and a link's bright blue in the copy (Shopify round 2, 2026-12-11).
    v = back(v);
    if (prop && !prop.startsWith('--') && !v.includes('var(') && CSS.supports(prop, 'unset') && !CSS.supports(prop, v)) return 'unset';
    return v;
  }

  // Lengths a script worked out arrive with a dozen decimals, and the last few differ from one run to the next (asc,
  // 2026-12-04: a picture box 104.19861042664037px tall in one build of a capture and 104.19862365292951px in the
  // next). A thousandth of a pixel is far finer than a browser places anything, and two builds of one capture then
  // come out as the same file.
  const steadyPx = (v) => v.replace(/(\d+\.\d{4,})px/g, (_, n) => +(+n).toFixed(3) + 'px');

  // Variables as a rule sets them ("--x: value"), as written.
  function customs(style) {
    const out = [];
    for (const d of splitTop(style.cssText, ';')) { const i = d.indexOf(':'); if (i < 0) continue; const name = d.slice(0, i).trim(); if (name.startsWith('--')) out.push([name, d.slice(i + 1).trim().replace(/\s*!\s*important\s*$/i, '')]); }
    return out;
  }
  // Parts that are drawn only where a <use> points at them (an icon sheet: <symbol>s, or a <g id> that <use
  // href="#id"> names). Such a part takes its variables from the place it is used, not from where it is written: Loox
  // draws each review star from one sheet, and "[data-lx-fill=full]{--lx-rating-percent:100%}" on the star that uses
  // it decides how much of the filled shape shows. Filled in where the sheet is written, the variable read as unset,
  // and every star in The Essential's copy was an empty outline (Shopify round 5, 2026-12-26). For these parts the
  // rules keep their var() and the variables they set themselves, and each place that uses the sheet is given the
  // values of the variables the sheet reads from outside. Other platforms (window.__ocSpriteVars, set by
  // own-css.mjs). -> Map(part -> the id'd part <use> names)
  function spriteParts() {
    const by = new Map(), uses = new Map();
    if (!window.__ocSpriteVars) return { by, uses };
    for (const u of document.querySelectorAll('use')) {
      const h = u.getAttribute('href') || u.getAttribute('xlink:href') || ''; if (h[0] !== '#' || h.length < 2) continue;
      const root = document.getElementById(h.slice(1)); if (!root || !root.namespaceURI || !/svg/.test(root.namespaceURI)) continue;
      if (!uses.has(root)) { uses.set(root, []); for (const e of [root, ...root.querySelectorAll('*')]) if (!by.has(e)) by.set(e, root); }
      uses.get(root).push(u);
    }
    return { by, uses };
  }
  const VAR_NAMES = /var\(\s*(--[\w-]+)/g;

  function capture() {
    if (!RULES) collect();
    const els = [...document.querySelectorAll('[data-pz]')];
    const byEl = new Map(els.map((e) => [e, {}]));
    for (const r of RULES) {
      if (!active(r.conds)) continue;
      const sel = r.sel;
      let hits; try { hits = document.querySelectorAll(sel); } catch { continue; }
      const cq = r.conds.some((c) => c[0] === 'container');
      for (const e of hits) { const o = byEl.get(e); if (!o || (cq && !containerOk(e, r.conds))) continue; (o[r.pseudo] ||= []).push(r); }
    }
    const out = {};
    const SP = spriteParts(), needs = new Map();
    for (const [e, o] of byEl) {
      const res = {};
      const root = SP.by.get(e);
      for (const ps in o) {
        const list = o[ps].sort(cmpNormal), d = cascade(list);
        // (A part of an icon sheet whose rules read variables: as written, with the variables it sets itself.)
        const own = root && !ps ? new Map(list.flatMap((r) => r.cs || [])) : null;
        if (own && (own.size || d.some(([, v]) => v.includes('var(')))) {
          const set = needs.get(root) || needs.set(root, [new Set(), new Set()]).get(root);
          for (const k of own.keys()) set[1].add(k);
          for (const v of [...d.map((x) => x[1]), ...own.values()]) for (const m of v.matchAll(VAR_NAMES)) set[0].add(m[1]);
          res[ps] = [...[...own].map(([k, v]) => [k, v, false]), ...filled(e, ps, d).map(([k, v, i]) => [k, steadyPx(v), i])];
          continue;
        }
        if (d.length) res[ps] = filled(e, ps, d).map(([k, v, i]) => [k, steadyPx(v.includes('var(') ? resolveVars(e, ps, v, k) : v), i]);
      }
      out[e.getAttribute('data-pz')] = res;
    }
    // Each place that uses such a sheet: the variables the sheet reads and does not set itself, at their values
    // there. (A sheet used only from inside another sheet hands its needs on to that one.)
    for (let g = 0, more = true; g < 4 && more; g++) { more = false;
      for (const [root, [want]] of needs) for (const u of SP.uses.get(root) || []) { const up = SP.by.get(u); if (!up || up === root) continue;
        const set = needs.get(up) || needs.set(up, [new Set(), new Set()]).get(up); for (const k of want) if (!set[0].has(k)) { set[0].add(k); more = true; } } }
    for (const [root, [want, has]] of needs) for (const u of SP.uses.get(root) || []) {
      if (SP.by.has(u) || !u.hasAttribute('data-pz')) continue;
      const cs = getComputedStyle(u), res = out[u.getAttribute('data-pz')] ||= {}, mine = (res[''] ||= []);
      for (const k of want) { if (has.has(k) || mine.some((x) => x[0] === k)) continue; const v = cs.getPropertyValue(k).trim(); if (v) mine.push([k, v, false]); }
    }
    return out;
  }

  // Where :hover can apply: for each :hover rule, the elements the hovered part of its selector picks out.
  function hoverTarget(sel) {
    sel = sel.replace(/:not\(\s*:hover\s*\)/g, '');
    const i = sel.search(/:hover(?![\w-])/); if (i < 0) return null;
    let depth = 0, end = sel.length;
    for (let k = i; k < sel.length; k++) { const ch = sel[k]; if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth--; else if (depth === 0 && /[\s>+~]/.test(ch)) { end = k; break; } }
    const t = sel.slice(0, end).replace(/:hover(?![\w-])/g, '').trim();
    if (!t || DYNAMIC.test(t)) return null;
    return /[>+~]\s*$/.test(t) ? t + '*' : t;
  }
  function hoverTargets(cap) {
    if (!RULES) collect();
    HOVER_INDEX = null;
    // Past the cap, the commonest hovers go first: each element ranks by the fewest elements any of its hover rules
    // reaches, so a rule the owner wrote for one block always makes it in and a colour change shared by hundreds of
    // links is what gets left out (ilovecreatives, manual review 2026-12-03: 890 elements, and the one block whose hover
    // shows a picture beside it was past the first 400).
    const reach = new Map();
    for (const r of RULES) {
      if (!r.hover || !active(r.conds)) continue;
      const t = hoverTarget(r.raw); if (!t) continue;
      let es = []; try { es = [...document.querySelectorAll(t)].filter((e) => e.hasAttribute('data-pz')); } catch {}
      for (const e of es) reach.set(e, Math.min(reach.get(e) ?? Infinity, es.length));
    }
    const all = [...reach.keys()];
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
    const byReach = (a, b) => reach.get(a) - reach.get(b);
    const list = all.filter(vis).sort(byReach).concat(all.filter((e) => !vis(e)).sort(byReach)).slice(0, cap).map((e) => +e.getAttribute('data-pz'));
    return { list, total: all.length };
  }
  // Everything about the page that pointing at a part cannot change, read once for all the parts: the rules that have
  // to do with :hover, what each matches at rest, and for every element the other rules it matches. Read again for each
  // part, Minimad Things' 16,700 rules cost about a second a part, 400 parts a layout, and the step ran out of its
  // twenty minutes (Shopify working set, 2026-12-28). PRESERVE_OFF=hoverIndex
  let HOVER_INDEX = null;
  function hoverIndex() {
    const on = RULES.filter((r) => active(r.conds)), base = new Map();
    for (const r of on) {
      if (r.hover) continue;
      let hits = []; try { hits = document.querySelectorAll(r.sel); } catch {}
      for (const e of hits) { const l = base.get(e); if (l) l.push(r); else base.set(e, [r]); }
    }
    const hover = on.filter((r) => r.hover).map((r) => { let was = []; try { was = [...document.querySelectorAll(r.sel)]; } catch {} return { r, now: { ...r, sel: hovered(r.raw) }, was: new Set(was) }; });
    return { base, hover };
  }
  // Declarations of the elements a hover on element t changes, with t (and so its ancestors) hovered.
  function captureHover(t) {
    const ix = window.__ocHoverIndex && window.__ocHoverChanged ? (HOVER_INDEX ||= hoverIndex()) : null;
    const el = document.querySelector(`[data-pz="${t}"]`);
    const marked = []; for (let x = el; x && x.nodeType === 1; x = x.parentElement) { x.setAttribute('data-pzh', ''); marked.push(x); }
    try {
      const all = ix ? null : RULES.filter((r) => active(r.conds)).map((r) => (r.hover ? { ...r, sel: hovered(r.raw) } : r));
      // Elements a hover can change: those a :hover rule now matches, or matched at rest (":not(:hover)").
      const affected = new Set();
      // (A rule inside @container counts for an element only where that element's own container is the size asked
      // for, as at rest: a theme hides its "add to cart" button when a card's picture is pointed at in cards under
      // 70 px wide, the rule was taken to hold for every card, and the button, which the live store shows on the
      // card being pointed at, vanished there in the copy; Vino Disco, Shopify round 4, 2026-12-22.)
      const cqOk = (r, e) => !r.conds.some((c) => c[0] === 'container') || containerOk(e, r.conds);
      // (Only what the hover changes: an element a rule matches both at rest and now keeps that rule, so nothing
      // about it is new. Taken with the rest, every ":not(:hover)" rule on the page brought all its elements along for
      // each part pointed at, three seconds a part on Dorina's phone page and 400 parts: the step ran out of its
      // twenty minutes twice, Shopify held-back set, 2026-12-27. Elements inside the part itself are always read, as a
      // variable set on it reaches them.)
      const only = window.__ocHoverChanged;
      if (ix) for (const { r, now, was } of ix.hover) { let hits = []; try { hits = document.querySelectorAll(now.sel); } catch {}
        const N = new Set(hits), take = (e) => { if (!affected.has(e) && e.hasAttribute('data-pz') && cqOk(r, e)) affected.add(e); };
        for (const e of N) if (!was.has(e) || el.contains(e)) take(e);
        for (const e of was) if (!N.has(e)) take(e); }
      else if (only) for (const r of RULES) { if (!r.hover || !active(r.conds)) continue; let now = [], was = []; try { now = [...document.querySelectorAll(hovered(r.raw))]; } catch {} try { was = [...document.querySelectorAll(r.sel)]; } catch {}
        const N = new Set(now), W = new Set(was); for (const e of new Set([...now, ...was])) if ((N.has(e) !== W.has(e) || el.contains(e)) && e.hasAttribute('data-pz') && cqOk(r, e)) affected.add(e); }
      else for (const r of RULES) if (r.hover && active(r.conds)) for (const sel of [hovered(r.raw), r.sel]) { try { for (const e of document.querySelectorAll(sel)) if (e.hasAttribute('data-pz') && cqOk(r, e)) affected.add(e); } catch {} }
      const out = {};
      for (const e of affected) {
        const o = {};
        if (ix) {
          for (const r of ix.base.get(e) || []) if (cqOk(r, e)) (o[r.pseudo] ||= []).push(r);
          for (const { now: r } of ix.hover) { let ok = false; try { ok = e.matches(r.sel) && cqOk(r, e); } catch {} if (ok) (o[r.pseudo] ||= []).push(r); }
        } else for (const r of all) { let ok = false; try { ok = e.matches(r.sel) && cqOk(r, e); } catch {} if (ok) (o[r.pseudo] ||= []).push(r); }
        const res = {};
        for (const ps in o) { const d = cascade(o[ps].sort(cmpNormal)); if (d.length) res[ps] = filled(e, ps, d).map(([k, v, i]) => [k, v.includes('var(') ? resolveVars(e, ps, v, k) : v, i]); }
        out[e.getAttribute('data-pz')] = res;
      }
      return out;
    } finally { for (const x of marked) x.removeAttribute('data-pzh'); }
  }

  // Keyframes used by name (the last definition for a name wins, as in the browser), conditions honoured.
  function keyframes(names) {
    const out = {};
    for (const k of KEYFRAMES) if (names.includes(k.name) && active(k.conds)) out[k.name] = k.text;
    return out;
  }

  // Inline style attributes that use var(): the same attribute with values resolved on that element.
  function inlineVars() {
    const out = {};
    for (const e of document.querySelectorAll('[data-pz][style*="var("]')) {
      const ds = decls(e.style, e.getAttribute('style'));
      out[e.getAttribute('data-pz')] = ds.map(([k, v, i]) => `${k}:${v.includes('var(') ? resolveVars(e, '', v, k) : v}${i ? '!important' : ''}`).join(';');
    }
    return out;
  }

  // The same, one resolved value per declaration, for comparing between window widths (own-css.mjs, width rules): a
  // variable a media rule changes gives the attribute another value at another width.
  function inlineVarDecls() {
    const out = {};
    for (const e of document.querySelectorAll('[data-pz][style*="var("]')) {
      const o = {};
      for (const [k, v, i] of decls(e.style, e.getAttribute('style'))) if (!i && !k.startsWith('--') && v.includes('var(')) o[k] = resolveVars(e, '', v, k);
      if (Object.keys(o).length) out[e.getAttribute('data-pz')] = o;
    }
    return out;
  }

  // Presentation attributes that use var() (an icon drawn with stroke-width="var(--icon-stroke-width)", Shopify's
  // Horizon): the variable is declared in a stylesheet of the site's, which the copy does not keep, so the attribute
  // is written with the value it has on that element. Arrow icons came out with a thinner line in the copy (Cranks and
  // Coffee, Vanna, Shopify round 4, 2026-12-22).
  function attrVars() {
    const out = {};
    for (const e of document.querySelectorAll('svg [data-pz], svg[data-pz]')) {
      let o = null, cs = null;
      for (const a of e.attributes) {
        if (!a.value.includes('var(') || /^(style|class|id|d|href|xlink:href|points|transform)$|^data-|^aria-/.test(a.name)) continue;
        cs = cs || getComputedStyle(e); const v = cs.getPropertyValue(a.name).trim(); if (v) (o = o || {})[a.name] = v;
      }
      if (o) out[e.getAttribute('data-pz')] = o;
    }
    return out;
  }

  window.__oc = { collect, capture, keyframes, hoverTargets, captureHover, fontFaces: () => [...new Set(FONTFACES)], inlineVars, inlineVarDecls, attrVars,
    // Breakpoints (px) any width media condition in the page's stylesheets uses.
    // Which @container rules hold on which elements: changes as the window widens even where no @media rule does.
    hasContainerRules: () => { if (!RULES) collect(); return RULES.some((r) => r.conds.some((c) => c[0] === 'container')); },
    containerSig: () => { if (!RULES) collect(); const out = []; RULES.forEach((r, i) => { if (!r.conds.some((c) => c[0] === 'container') || !active(r.conds)) return; let hits; try { hits = document.querySelectorAll(r.sel); } catch { return; } let n = 0; for (const e of hits) if (containerOk(e, r.conds)) n++; if (n) out.push(i + ':' + n); }); return out.join(','); },
    breakpoints: () => { if (!RULES) collect(); const s = new Set(); const px = (n, u) => +n * (u === 'px' ? 1 : 16);
      // The width at which each condition switches: written the old way (max-width: 991px, in px, em or rem; an em in a
      // media condition is always 16 px), as a comparison (width < 50em, 50em <= width), or as the window's shape
      // (max-aspect-ratio: 6 / 5, taken at this window's height). Kelly Agency's hero is laid out by shape and its
      // variables by "width < 50em"; neither was seen, so its hero at 1,024 wide took the wide layout (Webflow round 1, 2026-12-10).
      const add = (t) => {
        for (const m of t.matchAll(/(min|max)-width:\s*([\d.]+)(px|em|rem)/g)) s.add(m[1] === 'min' ? Math.ceil(px(m[2], m[3])) : Math.floor(px(m[2], m[3])) + 1);
        // The screen's width asked for by its old name (min-device-width: 370px): in the windows our looks are read in
        // and in a phone's browser it is the window's width, so it switches a rule just as min-width does. It was not
        // seen as a switch, 360 to 373 were read as one range from a window 373 wide, and Yellowbox's sale labels sat
        // 3 px higher in the copy than on the live store below 370 (5.4% of the page at 360, copy held; Shopify working
        // set, 2026-12-25). Other platforms (window.__ocDeviceWidth, set by own-css.mjs).
        if (window.__ocDeviceWidth) for (const m of t.matchAll(/(min|max)-device-width:\s*([\d.]+)(px|em|rem)/g)) s.add(m[1] === 'min' ? Math.ceil(px(m[2], m[3])) : Math.floor(px(m[2], m[3])) + 1);
        for (const m of t.matchAll(/(?<![\w-])width\s*(<=|>=|<|>)\s*([\d.]+)(px|em|rem)/g)) s.add(m[1] === '<' || m[1] === '>=' ? Math.ceil(px(m[2], m[3])) : Math.floor(px(m[2], m[3])) + 1);
        for (const m of t.matchAll(/([\d.]+)(px|em|rem)\s*(<=|>=|<|>)\s*width(?![\w-])/g)) s.add(m[3] === '>' || m[3] === '<=' ? Math.ceil(px(m[1], m[2])) : Math.floor(px(m[1], m[2])) + 1);
        for (const m of t.matchAll(/(min|max)-aspect-ratio:\s*([\d.]+)(?:\s*\/\s*([\d.]+))?/g)) { const w = +m[2] / (+m[3] || 1) * innerHeight; s.add(m[1] === 'min' ? Math.ceil(w) : Math.floor(w) + 1); }
      };
      for (const r of RULES) for (const [, v] of r.conds) add(v); for (const k of KEYFRAMES) for (const [, v] of k.conds) add(v);
      // Every @media width, also of rules that only set variables (The Dial, Nov 19: its heading sizes grow above 1441px).
      for (const m of MEDIA) add(m); return [...s].sort((a, b) => a - b); } };
})();
