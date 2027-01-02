// Our own stylesheet for a copy (Jeremy, 2026-10-19, plan: product/own-stylesheet/plan.md). A copy should carry no
// more of Squarespace's code than a screenshot does: the look is the designer's, the stylesheet text is Squarespace's.
// So, for each layout page of an exported copy, this asks the browser which declarations win the cascade on every
// element (own-css-engine.js), with Squarespace's variables replaced by their values, and writes a new stylesheet from
// the answers: elements that end up styled the same share one generated class. Everything that changes with width,
// reduced motion, hover or our own scripts (phone menu and its folders, accordions, entrance animations, the header
// that turns solid on scroll) is captured the same way and written as rules for just what changes. Every original
// stylesheet is then removed, Squarespace's names in the page (sqs-… classes, its component data attributes) are
// replaced or dropped, and the rebuilt page is compared with the original, pixel by pixel, at rest and with the phone
// menu open. Behind a switch for now: make-copy.mjs runs it when OWN_CSS=1.
//
// Usage: node own-css.mjs <stageDir>   (prints a report: sizes, timings, rules per state, pixel differences)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { launch, PROFILES, sleep, FREEZE_ANIMATED_IMAGES, PAUSE_LOOPS, ENDLESS_MOTION_RECTS, addStyle, fullPageShot, otherPlatform } from './lib.mjs';

// A slideshow that the owner's kept code runs with the real Swiper, and that turns by itself, is held on the slide it
// is on while the looks are read. Our own players hold still here (__pvStill); the real one kept turning, a slide
// every few seconds through minutes of reading, so the look of each dot and slide was read on a different slide each
// time and written under whatever state happened to be tried then: one dot came out lit for good and the dot of the
// slide on show unlit (wepropel.org's testimonials, a slide every 6 s; Dec 23). Switch: PRESERVE_OFF=holdRealSwipers.
export const HOLD_REAL_SWIPERS = () => {
  let n = 0;
  for (const e of document.querySelectorAll('.swiper, .swiper-container, [data-pv-swiper]')) {
    try { const a = e.swiper && e.swiper.autoplay; if (a && a.running) { a.stop(); n++; } } catch {}
  }
  return n;
};
// And it is put back on the slide it showed when the looks at rest were read, each time the window has been resized:
// a real Swiper with settings per window width starts over when a width crosses one of them, on another slide than
// before (wepropel.org's testimonials: on its third slide when the look at rest was read, on its first after the
// other widths had been tried). Every look read after that carried the move as well: "with the menu open, dot 1 is lit
// and dot 3 is not", and so for each state, and in the copy the dot of the slide on show was unlit while another was
// lit for good. The first call notes where each one is; later calls put it back. Switch: PRESERVE_OFF=realSwiperPlace.
export const REAL_SWIPERS_BACK = () => {
  let n = 0;
  for (const e of document.querySelectorAll('.swiper, .swiper-container, [data-pv-swiper]')) {
    try {
      const s = e.swiper; if (!s || typeof s.realIndex !== 'number') continue;
      if (typeof e.__pvAt !== 'number') { e.__pvAt = s.realIndex; continue; }
      if (s.realIndex === e.__pvAt) continue;
      if (s.params && s.params.loop && typeof s.slideToLoop === 'function') s.slideToLoop(e.__pvAt, 0, false); else s.slideTo(e.__pvAt, 0, false);
      n++;
    } catch {}
  }
  return n;
};
import { mathForm, ownMotions } from './own-forms.mjs';
import { hasHoverRead } from './has-hover.mjs';
import { fieldFocus } from './field-focus.mjs';
import { ruleOff } from './rules.mjs';

// A page that loads itself again when its window changes width ("on resize, if the width changed, reload": a snippet
// site builders paste in so their own code starts afresh) left in the middle of our work: every look at other widths
// ended with "Execution context was destroyed", no styles of ours were written, and the copy kept the site's own
// (greaterstudio.com and capitalgroupdc.com, Webflow, 2026-12-23). Once a page of ours has loaded, it stays: a move
// of the whole page to any address is refused. PRESERVE_OFF=ownCssStay
const stayPut = async (page) => { if (ruleOff('ownCssStay')) return; await page.route('**/*', (route) => (route.request().isNavigationRequest() && route.request().frame() === page.mainFrame() ? route.abort('aborted') : route.fallback())).catch(() => {}); };


const HERE = path.dirname(fileURLToPath(import.meta.url));

const ENGINE = fs.readFileSync(new URL('./own-css-engine.js', import.meta.url), 'utf8');
const SKIP = new Set(['script', 'style', 'link', 'meta', 'title', 'noscript', 'base', 'head', 'template']);
const RANGE = { desktop: [768, 2560], mobile: [320, 767] };
// Attributes Squarespace's own scripts and editor read; nothing in a copy does. Dropped unless a script in the page
// mentions them.
const DROP_ATTR = /^data-(definition-name|block-scripts|block-css|block-json|sqsp?-.*|controller|controllers-bound|loader|load|image|image-.*|src|current-styles|current-context|website-component-id|licensed-asset-preview|test|testid|bpo|breakpoints|component-id|stack-component-id|child-ref-id|text-attribute-id|m-id|block-animations-prerender|has-block-animations|fluid-engine.*|preserve-current)$/;
// Squarespace class prefixes, renamed to neutral ones in the page, its scripts and the generated stylesheet.
const rename = (c) => c.replace(/^sqsrte-/, 'rte-').replace(/^sqsp-/, 'ps-').replace(/^sqs-/, 'ps-').replace(/^tweak-/, 'tw-');
// Ids get the same renames as classes, with everything in the markup that points at them (labels, links to a place
// on the page, aria references). The stylesheet's "#id" selectors are renamed with its other names (renameText), so an
// id left as it was no longer matched them; and a hidden cart drawer a plug-in adds, with the builder's own cart box
// inside it (ids only, no classes), held a Preserve for review (gap row 212).
export const renameIds = (html) => html
  .replace(/(\s(?:id|for|aria-controls|aria-labelledby|aria-describedby|aria-owns|aria-activedescendant|list|form|headers)=")([^"]*)"/g, (_, a, v) => `${a}${v.split(/(\s+)/).map((x) => (/\S/.test(x) ? rename(x) : x)).join('')}"`)
  .replace(/(\s(?:href|xlink:href|data-target|data-bs-target)="#)([^"]*)"/g, (_, a, v) => `${a}${rename(v)}"`);
const renameText = (t) => t.replace(/data-sqsp?-/g, 'data-ps-').replace(/(^|[^\w-])sqsrte-/g, '$1rte-').replace(/(^|[^\w-])sqsp-/g, '$1ps-').replace(/(^|[^\w-])sqs-/g, '$1ps-').replace(/(^|[^\w-])tweak-/g, '$1tw-');

// Attribute changes our scripts make that are motion, not state.
const IGNORE_ATTR = new Set(['style', 'startoffset', 'stroke-dashoffset', 'data-pz', 'data-pzh', 'tabindex', 'data-is-item-animating']);

// Our own form for formulas and animations (own-forms.mjs), on unless PRESERVE_OWN_FORMS=0. Off: Squarespace's
// formulas and @keyframes are carried over as written (renamed), as before 2026-10-20.
const OWN_FORMS = process.env.PRESERVE_OWN_FORMS !== '0';
const MATH = {};
const PAIRS = new Map();   // every formula we rewrote: "property:ours" -> [property, ours, the site's]
const val = (k, v) => { if (!OWN_FORMS) return v; const w = mathForm(k, v, MATH); if (w !== null && w !== v) PAIRS.set(`${k}:${w}`, [k, w, v]); return w; };
// A formula in our form that the browser refuses, where it takes the site's own, goes back to the site's. A value the
// browser refuses is dropped without a word: "Infinitypx" left every fully round corner of three stores square, and
// the check, which looks for differences bigger than a dot or a pill, called two of them ready (Shopify working set,
// 2026-12-26). PRESERVE_OFF=ownCssRefused
export async function keepAccepted(page, css, pairs = PAIRS, report = {}) {
  if (!pairs.size || ruleOff('ownCssRefused')) return css;
  const bad = await page.evaluate((L) => L.filter(([k, w, v]) => !CSS.supports(k, w) && CSS.supports(k, v)), [...pairs.values()]).catch(() => []);
  for (const [k, w, v] of bad) {
    const parts = css.split(`${k}:${w}`);
    css = parts.reduce((t, x, i) => t + (/^\s*([;}!]|$)/.test(x) && /(^|[;{\s])$/.test(parts[i - 1] || '') ? `${k}:${v}` : `${k}:${w}`) + x);
  }
  if (bad.length) report.refused = bad.slice(0, 20).map(([k, w, v]) => `${k}: ${w} (kept ${v})`);
  return css;
}
const ser = (d) => d.map(([k, v, im]) => { const w = val(k, v); return w === null ? null : `${k}:${w}${im ? '!important' : ''}`; }).filter(Boolean).join(';');
// A style attribute with its formulas in our own form.
const serStyle = (t) => t.split(';').map((x) => { const i = x.indexOf(':'); if (i < 0) return x; const w = val(x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()); return w === null ? null : `${x.slice(0, i).trim()}:${w}`; }).filter((x) => x !== null && x.trim()).join(';');
const esc = (s) => s.replace(/([^\w-])/g, '\\$1');

function serve(root) {
  const CT = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', webp: 'image/webp', avif: 'image/avif', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf', ico: 'image/x-icon' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': CT[p.split('.').pop()] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    }).listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// The page's elements in document order, the same way every time (marking and rewriting must agree).
function elements($) {
  return $('html, html *').toArray().filter((el) => el.type === 'tag' && !SKIP.has(el.tagName) && !$(el).closest('head').length && !$(el).parents('svg style, noscript, template').length);
}

// What changed between two captures of one element: the declarations to write for the new state. A declaration the new
// state no longer has is reverted (back to the browser's own default), not unset: unset turns a div whose rule hid it at
// the capture width into an inline box at other widths (One Mag, Jeremy's review 2026-11-30).
// will-change is only a hint to the browser (nothing on screen depends on it), so a state that only flips it is no change.
const NO_LOOK = new Set(['will-change']);
// A shorthand written into a width or state rule resets every longhand under it, so a longhand the new state keeps
// unchanged is written again after it, and reverted declarations go first: Sisu Bar's sign-up note kept margin-bottom:0
// at rest, but the width rule's margin:14px 0 alone gave it a 14px bottom margin under 364 wide (58-site run, Dec 7).
const SIDES = /^(top|right|bottom|left)$/;
function covers(a, b) {
  if (b.startsWith(a + '-')) return true;
  const m = /^border-(width|style|color)$/.exec(a); if (m) return new RegExp(`^border-(top|right|bottom|left|block|inline)(-start|-end)?-${m[1]}$`).test(b);
  if (a === 'border-radius') return /^border-.+-radius$/.test(b);
  if (a === 'inset') return SIDES.test(b);
  if (LOGICAL[a] && !ruleOff('logicalCovers') && LOGICAL[a].some((x) => b === x || b.startsWith(x + '-'))) return true;
  if (TWIN[a] === b && otherPlatform() && !ruleOff('logicalTwins')) return true;
  return (ALSO_SETS[a] || []).includes(b);
}
// One side under its two names: "padding-bottom" and "padding-block-end" set the same thing, and the one written last
// holds. Puntaloca's slideshow has a padding-bottom that grows with the window, taken away again by "padding-block-end:
// 0" at every width; our width rule wrote the grown one alone, and the page under the slideshow stood 80 px lower than
// live at 1920 and 48 px at 1024 (Shopify, 2027-01-01). Other platforms. PRESERVE_OFF=logicalTwins
const TWIN = {};
for (const [f, l] of [['top', 'block-start'], ['bottom', 'block-end'], ['left', 'inline-start'], ['right', 'inline-end']]) {
  for (const k of ['padding', 'margin']) { TWIN[`${k}-${f}`] = `${k}-${l}`; TWIN[`${k}-${l}`] = `${k}-${f}`; }
  TWIN[f] = `inset-${l}`; TWIN[`inset-${l}`] = f;
}
// Shorthands whose longhands don't start with their name.
// (The block and inline shorthands also set the sides: "padding-block" resets padding-top and padding-bottom. A hero
// with padding-block at every width, padding-top and padding-bottom written after it, and another padding-block under
// 1150 px wide: our width rule wrote the changed shorthand alone, the two sides the site keeps at every width were
// lost under it, and the section stood 41 px taller than live at 1024 (datagoat.io, Webflow held-back set,
// 2026-12-25: own-stylesheet-mismatch 15%). Pages written top to bottom, as nearly all are. PRESERVE_OFF=logicalCovers)
const LOGICAL = {
  'padding-block': ['padding-top', 'padding-bottom'], 'padding-inline': ['padding-left', 'padding-right'],
  'margin-block': ['margin-top', 'margin-bottom'], 'margin-inline': ['margin-left', 'margin-right'],
  'inset-block': ['top', 'bottom'], 'inset-inline': ['left', 'right'],
  'border-block': ['border-top', 'border-bottom'], 'border-inline': ['border-left', 'border-right'],
};
const ALSO_SETS = {
  gap: ['row-gap', 'column-gap'], 'grid-gap': ['row-gap', 'column-gap', 'grid-row-gap', 'grid-column-gap'], 'flex-flow': ['flex-direction', 'flex-wrap'],
  'place-items': ['align-items', 'justify-items'], 'place-content': ['align-content', 'justify-content'], 'place-self': ['align-self', 'justify-self'],
  font: ['line-height'], columns: ['column-width', 'column-count'],
};
// "border-color" and "border-bottom" each set the colour of the bottom line, and neither holds the other whole, so covers
// says nothing of them. Where the one written changed, the other, kept and written after it on the site, is written
// again too: Almada's menu tabs say "border-color: currentcolor; border-bottom: 1px solid transparent", and as another
// tab was tapped our rule put the first back alone, so the line under the tab left stayed (Shopify, 2027-01-01).
// Other platforms. PRESERVE_OFF=bordersCross
const ASPECT = /^border-(width|style|color)$/, SIDE = /^border-(top|right|bottom|left|block|inline)(-start|-end)?$/;
const crosses = (a, b) => ((ASPECT.test(a) && SIDE.test(b)) || (SIDE.test(a) && ASPECT.test(b))) && otherPlatform() && !ruleOff('bordersCross');
export function diffDecls(a = [], z = []) {
  a = a.filter((x) => !NO_LOOK.has(x[0])); z = z.filter((x) => !NO_LOOK.has(x[0]));
  const am = new Map(a.map((x) => [x[0], x])), zm = new Map(z.map((x) => [x[0], x]));
  const out = [], put = [];
  // A longhand the new state no longer has, under a shorthand the new state does have (gap: 10px 20px at every width,
  // column-gap: 40px from 1150 px up), takes the shorthand's value again: reverting it would wipe that out, and
  // Element Matcha's menu links ran together under 1150 px wide (first Shopify round, 2026-12-09). The shorthand is
  // written again, and the longhands the new state keeps under it after it.
  // Where that longhand was !important at rest, the shorthand written again has to be too, or the rest rule's
  // longhand still wins over it; and so do the longhands the new state keeps under it, written after it. A sale
  // label with margin:0 at every width and margin-top:-3px !important from 370 px up kept the -3 px under 370: our
  // width rule said margin:0 without the mark (Yellowbox, every copy held by 5.5% of the page at 360; Shopify round
  // 5, 2026-12-26). PRESERVE_OFF=againImportant
  const again = new Set(), strong = new Set();
  for (const [k, y] of am) if (!zm.has(k)) {
    const sh = [...zm.keys()].filter((s) => covers(s, k));
    if (sh.length) { for (const s of sh) { again.add(s); if (y[2] && !ruleOff('againImportant')) strong.add(s); } continue; }
    out.push([k, 'revert', y[2]]), put.push(k);
  }
  for (const [k, x] of zm) {
    const y = am.get(k), under = strong.size > 0 && [...strong].some((p) => covers(p, k));
    if (!y || y[1] !== x[1] || y[2] !== x[2] || again.has(k) || under || put.some((p) => covers(p, k) || crosses(p, k))) out.push([k, x[1], x[2] || !!(y && y[2]) || strong.has(k) || under]), put.push(k);
  }
  return out;
}
// The look of every part now, as diffAll wants it. A large page's looks are ten megabytes, read again for each menu, fold
// and width (hundreds of times), and handing them over piece by piece took most of this whole step: Sonari ran
// out of its 29 minutes. The page keeps the looks at rest as text (restLooksKept) and hands over, as one text, only the
// parts that are not as they were; the others are the very same lists. Other platforms (Shopify, 2027-01-01).
// PRESERVE_OFF=changedLooksOnly
const changedOnly = () => otherPlatform() && !ruleOff('changedLooksOnly');
export const LOOKS_NOW = () => {
  const now = window.__oc.capture(), was = window.__pvRestLooks; if (!was) return JSON.stringify({ all: now });
  const ch = {}, gone = []; for (const i in now) if (was[i] !== JSON.stringify(now[i])) ch[i] = now[i];
  for (const i in was) if (!(i in now)) gone.push(i);
  return JSON.stringify({ ch, gone });
};
export const KEEP_REST_LOOKS = (r) => { const w = {}; for (const i in r) w[i] = JSON.stringify(r[i]); window.__pvRestLooks = w; };
export function looksFrom(rest, text) { const o = JSON.parse(text); if (o.all) return o.all; const now = { ...rest, ...o.ch }; for (const i of o.gone) delete now[i]; return now; }
const looksNow = async (page, rest) => (changedOnly() ? looksFrom(rest, await page.evaluate(LOOKS_NOW)) : page.evaluate(() => window.__oc.capture()));
function diffAll(rest, now, only) {
  const out = {};
  for (const i of only || Object.keys(now)) {
    const r = rest[i] || {}, n = now[i] || {}; if (r === n) continue;
    for (const ps of new Set([...Object.keys(r), ...Object.keys(n)])) {
      const d = diffDecls(r[ps], n[ps]);
      if (d.length) (out[i] ||= {})[ps] = d;
    }
  }
  return out;
}

// A picture's address held in a custom property that a stylesheet FILE declares ("[data-swatch=tan]{--swatch-image:
// url(x.png)}", the file sitting in a/ beside x.png) and that a rule in the PAGE's own <style> uses: the browser looks
// it up from the page's folder, not the file's, and does not find it. Read that way, the look we wrote for the part
// named a picture that is not there (url(x.png) in our stylesheet, which sits in the page): Yellowbox's colour
// swatches were empty circles at the widths where the file's rule wins, 5.5% of the page at 360 on three copies
// running, and 47 addresses in its stylesheet led nowhere (Shopify working set, 2026-12-25). While looks are read and
// while the two photos are taken, such an address in a stylesheet file is written whole, so it is found from
// wherever it is used and our stylesheet names the file where it is. On Squarespace too since 2026-12-30 (a floating
// button drawn as an empty circle).
// PRESERVE_OFF=ownCssVarUrlsFile
const wholeVarUrls = async (ctx) => {
  if (ruleOff('ownCssVarUrlsFile')) return;
  await ctx.route(/\.css(\?|$)/, async (route) => {
    try {
      const res = await route.fetch(); const at = route.request().url();
      const body = (await res.text()).replace(/(--[\w-]+\s*:\s*url\(\s*["']?)([^)"'\s]+)/g, (m, a, u) => (/^(data:|blob:|#|[a-z][\w+.-]*:|\/\/)/i.test(u) ? m : `${a}${new URL(u, at).href}`));
      await route.fulfill({ response: res, body });
    } catch { await route.continue().catch(() => {}); }
  });
};


// Text the site's code split into lines, set back by the build to how the page was sent for the kept code to split
// again (build.mjs splitText): the page is opened once, and a text nobody has split by the time it has settled gets
// the split form it was saved with (carried in data-pv-split1) written back into the file. Called twice: before our
// stylesheet is made (the text put back is then styled like any other part), and last of all by steady.mjs, once it
// has decided which of the site's code stays: a text whose splitting code was taken out there gets its split form
// back too, and keeps its data-pv-split mark, which the rules kept for the split boxes ("splitBoxes") hang on.
// A text the kept code does split, or replaced with an element of its own, is left to that code.
export async function splitBack(file, layout, report, { final = false } = {}) {
  const src = fs.readFileSync(file, 'utf8');
  if (!/data-pv-split1=/.test(src)) return 0;
  let unsplit = [];
  const srv = await serve(path.dirname(file));
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ ...PROFILES[layout].context });
    await ctx.addInitScript(() => { window.__pvStill = true; window.__pvNoLiquid = true; window.__pvReads = true; });
    await wholeVarUrls(ctx);
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/${path.basename(file)}`, { waitUntil: 'load', timeout: 60000 });
    await stayPut(page);
    if (!ruleOff('holdRealSwipers')) await page.evaluate(HOLD_REAL_SWIPERS).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(1200);
    // Unsplit: it still holds as many elements as the text as sent did (splitting always adds boxes).
    unsplit = await page.evaluate(() => [...document.querySelectorAll('[data-pv-splitn]')].filter((e) => e.querySelectorAll('*').length <= +e.getAttribute('data-pv-splitn').split(':')[1]).map((e) => e.getAttribute('data-pv-splitn')));
  } catch { unsplit = []; } finally { await browser.close(); srv.close(); }
  const $ = cheerio.load(src); const back = new Set(unsplit); let n = 0;
  $('[data-pv-split1]').each((_, el) => {
    const e = $(el), put = back.has(e.attr('data-pv-splitn'));
    if (put) { e.html(e.attr('data-pv-split1')); if (!final) e.removeAttr('data-pv-split'); n++; }
    if (put || final) { e.removeAttr('data-pv-split1'); e.removeAttr('data-pv-splitn'); }
  });
  fs.writeFileSync(file, $.html());
  if (n && report) report.splitBack = (report.splitBack || 0) + n;
  return n;
}

// Text the site's code split into lines (GSAP SplitText, SplitType, Webflow's own text splitting) is saved as one
// box a line, broken where the lines fell at the width the copy was made at. On the live page the code splits again
// at every width; in the copy, where that code is not kept, the boxes stood as saved: in a narrower window each
// line wrapped inside its own box ("Operating one of Western / Australia's / most strategically located /
// processing / facilities", Gylden Resources, working set 2026-12-23; held as own-stylesheet-mismatch 23% at two
// widths). Such texts are marked (data-pv-lines = the width the copy was made at) and RELINE_SCRIPT, in the copy,
// lays the words out again whenever the window is another width: it asks the browser where the words break in a
// box as wide as the text's, then moves the words between the line boxes, adding boxes like the last or taking
// some away. At the width the copy was made at the saved lines are left as they are.
// A text counts when every part in it is a span or div named as a line (a class word "line", "line1", "lines")
// that holds words and nothing laid out as a block; a text of one line only where the name also says "split".
// PRESERVE_OFF=reline
const LINE_CLASS = /(^|[\s_-])line(s|\d+)?([\s_-]|$)/i;
const INLINE_IN_LINE = new Set(['span', 'div', 'a', 'em', 'strong', 'b', 'i', 'u', 'mark', 'small', 'sup', 'sub', 'br', 'wbr', 'code', 'abbr']);
export const RELINE_SCRIPT = `<script id="preserve-reline">(function(){
if(window.__pvNoReline)return;
// A mark that touches the word before it (\"Asia\" in a link, then a comma) stays touching: window.__pvRelineGaps = as before.
var NG=!!window.__pvRelineGaps;
var LN=/(^|[\\s_-])line(s|\\d+)?([\\s_-]|$)/i;
function cn(e){var c=e.className;return String(c&&c.baseVal!=null?c.baseVal:c||'')}
function ownText(e){for(var n=e.firstChild;n;n=n.nextSibling)if(n.nodeType===3&&n.nodeValue.trim())return true;return false}
function leaf(b){while(b.children.length===1&&!ownText(b)&&LN.test(cn(b.children[0])))b=b.children[0];return b}
function boxes(p){return [].filter.call(p.children,function(b){return !b.hasAttribute('data-pv-lines-x')})}
function chain(b){var l=[b];while(b.children.length===1&&!ownText(b)&&LN.test(cn(b.children[0]))){b=b.children[0];l.push(b)}return l}
function units(p){var per=[],u=[],at=[],gl=[];boxes(p).forEach(function(b){var k=0,pv=null;[].forEach.call(leaf(b).childNodes,function(n){if(n.nodeType===3){var re=/\\S+/g,m;while((m=re.exec(n.nodeValue))){u.push(m[0]);at.push([n,m.index,m.index+m[0].length]);gl.push(!NG&&k>0&&m.index===0&&!!pv&&pv.nodeType===1);k++}}else if(n.nodeType===1&&n.tagName!=='BR'){u.push(n);at.push(n);gl.push(!NG&&k>0&&!!pv&&pv.nodeType===3&&/\\S$/.test(pv.nodeValue));k++}pv=n.nodeType===1&&n.tagName==='BR'?null:n});per.push(k)});return{u:u,per:per,at:at,gl:gl}}
// Where the words break when nothing holds them in lines: the line boxes are laid out as plain running text for a
// moment, in the text's own place (so its width is whatever the page gives it there), and each word's line is read.
function breaks(p,x){var B=boxes(p),was=[],sp=[];
B.forEach(function(b,i){chain(b).forEach(function(e){was.push([e,e.style.getPropertyValue('display'),e.style.getPropertyPriority('display')]);e.style.setProperty('display','inline','important')});if(i){var t=document.createTextNode(' ');p.insertBefore(t,b);sp.push(t)}});
var g=[],last=null,r=document.createRange();
try{x.at.forEach(function(a,i){var q;if(a.nodeType===1)q=a.getBoundingClientRect();else{r.setStart(a[0],a[1]);r.setEnd(a[0],a[2]);q=r.getClientRects()[0]||r.getBoundingClientRect()}
var m=(q.top+q.bottom)/2;if(last===null||(!x.gl[i]&&Math.abs(m-last)>Math.max(3,(q.bottom-q.top)/2))){g.push(0);last=m}g[g.length-1]++})}catch(e){g=null}
sp.forEach(function(t){t.remove()});was.forEach(function(w){if(w[1])w[0].style.setProperty('display',w[1],w[2]);else w[0].style.removeProperty('display')});return g}
function lay(p){if(!p.offsetWidth)return;[].forEach.call(p.children,function(b){if(b.hasAttribute('data-pv-lines-x'))b.style.setProperty('display','none','important')});var x=units(p),u=x.u;if(!u.length)return;var g=breaks(p,x);if(!g||!g.length)return;
if(g.length===x.per.length&&g.every(function(n,i){return n===x.per[i]}))return;
var B=boxes(p);while(B.length<g.length){var c=B[B.length-1].cloneNode(true);c.removeAttribute('id');c.removeAttribute('data-pv-at');[].forEach.call(c.querySelectorAll('[id],[data-pv-at]'),function(e){e.removeAttribute('id');e.removeAttribute('data-pv-at')});p.appendChild(c);B.push(c)}
while(B.length>g.length)B.pop().remove();
var k=0;B.forEach(function(b,i){var l=leaf(b);while(l.firstChild)l.removeChild(l.firstChild);var t='';
for(var j=0;j<g[i];j++,k++){var y=u[k],s=j&&!x.gl[k]?' ':'';if(typeof y==='string')t+=s+y;else{if(t||s){l.appendChild(document.createTextNode(t+s));t=''}l.appendChild(y)}}
if(t)l.appendChild(document.createTextNode(t))});p.__pvRelined=1}
var P=[].slice.call(document.querySelectorAll('[data-pv-lines]'));if(!P.length)return;
// For the build (own-css.mjs relineVerify), at the width the copy was made at: does laying a text out again give back its saved lines?
window.__pvRelineCheck=function(){return P.map(function(p){try{if(!p.offsetWidth)return true;var x=units(p);if(!x.u.length)return true;var g=breaks(p,x);return !!g&&g.length===x.per.length&&g.every(function(n,i){return n===x.per[i]})}catch(e){return true}})};
function run(){var cw=document.documentElement.clientWidth;P.forEach(function(p){if(!p.hasAttribute('data-pv-lines'))return;var w0=+p.getAttribute('data-pv-lines')||0;if(!p.__pvRelined&&w0&&Math.abs(cw-w0)<=20)return;try{lay(p)}catch(e){}})}
run();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(run);
var tm,lw=innerWidth;addEventListener('resize',function(){if(innerWidth===lw)return;lw=innerWidth;clearTimeout(tm);tm=setTimeout(run,120)});
})();</script>`;
// -> how many texts were marked; the script is put in once, ahead of the copy's entrance player where there is one.
// A text whose lines the owner broke by hand is left as saved: a list written one item a line ("3 product categories /
// 300+ ingredients available / FSSC 22000 ...", hubcycle.com, held-back set 2026-12-25: laid out again it ran
// together as one paragraph, 12 to 14% different at other widths). The splitting code leaves the whole text on the
// part as its spoken name, and there a line the owner ended has no space after it ("categories300+"), where a
// line the window ended has one. PRESERVE_OFF=relineForced
export function forcedBreak(label, lines) {
  if (!label || lines.length < 2) return false;
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (let i = 0; i + 1 < lines.length; i++) {
    const a = (lines[i].trim().split(/\s+/).pop() || ''), b = (lines[i + 1].trim().split(/\s+/)[0] || '');
    if (!a || !b) continue;
    if (label.includes(a + b) && !new RegExp(esc(a) + '\\s+' + esc(b)).test(label)) return true;
  }
  return false;
}
export function relineMark($, width) {
  if (ruleOff('reline')) return 0;
  let n = 0;
  const isLine = (el) => el.type === 'tag' && /^(span|div)$/.test(el.name) && LINE_CLASS.test($(el).attr('class') || '') && $(el).text().trim();
  // A line box that does not show at the width the copy was made at is not one of the text's lines: a line the site
  // made when the window was narrower, kept for those widths ("... processing and trading. / trading.", Gylden
  // Resources' heading under 1072 wide), or another state's text kept hidden beside the lines ("been missing.The
  // certified s", hubcycle.com's phone heading, its words laid into the lines that show). It is named
  // (data-pv-lines-x) and the script keeps it hidden and out of the count. PRESERVE_OFF=relineExtras
  const band = (k) => { const b = $(k).attr('data-pv-wband'); if (b == null) return 0; const [lo, hi] = b.split(',').map(Number); return width < (lo || 0) || (hi && width > hi) ? 1 : 2; };
  const extra = (k) => !ruleOff('relineExtras') && (band(k) === 1 || $(k).attr('data-pv-hide') != null || /display:\s*none/i.test($(k).attr('style') || ''));
  $('body *').each((_, el) => {
    const e = $(el); if (e.attr('data-pv-lines') != null) return;
    const all = e.children().toArray(); if (!all.length || !all.every(isLine)) return;
    const kids = all.filter((k) => !extra(k)); if (!kids.length) return;
    if (!ruleOff('relineExtras') && kids.some((k) => band(k) === 2)) return;   // a line that shows only around this width: the site's own lines differ by width in ways we have part of
    // One line alone only where its name also says it is split text ("gsap_split_line", "split-line"): a single box
    // with "line" in its name is too often something else (a reviews add-on's "line-shortener", an icon).
    if (kids.length === 1 && !/split/i.test($(kids[0]).attr('class') || '')) return;
    if (e.contents().toArray().some((c) => c.type === 'text' && c.data.trim())) return;
    if (isLine(el) && e.parent().children().toArray().every(isLine)) return;   // a line's own wrapper inside a split text
    // Words only: nothing in a line that is laid out as its own block, no pictures, no controls.
    if (kids.some((k) => $(k).find('*').toArray().some((d) => !INLINE_IN_LINE.has(d.name)))) return;
    if (e.closest('[data-pv-lines],[data-pv-split],[data-pv-swiper],[data-pv-gal]').length) return;
    if (!ruleOff('relineForced') && forcedBreak(e.attr('aria-label'), kids.map((k) => $(k).text()))) return;
    e.attr('data-pv-lines', String(width)); n++;
    for (const k of all) if (extra(k)) $(k).attr('data-pv-lines-x', '');
  });
  if (n && !$('#preserve-reline').length) { const rv = $('#preserve-reveal'); if (rv.length) rv.first().before(RELINE_SCRIPT); else $('body').append(RELINE_SCRIPT); }
  return n;
}
export function relineFile(file, layout, report) {
  if (ruleOff('reline') || !fs.existsSync(file)) return 0;
  const src = fs.readFileSync(file, 'utf8'); if (!LINE_CLASS.test(src)) return 0;
  const $ = cheerio.load(src); const n = relineMark($, PROFILES[layout].context.viewport.width);
  if (n) { fs.writeFileSync(file, $.html()); if (report) report.relined = (report.relined || 0) + n; }
  return n;
}

// Only a text that comes out as saved when laid out again at the width the copy was made at is laid out again at
// other widths. Lines the owner ended by hand with a space before the break ("More competitive. More resilient. /
// More sustainable.", hubcycle.com) look like lines the window ended; laid out again they ran on ("... More
// resilient. More / sustainable."), which the live page never shows. The marked page is opened at that width and
// each marked text is asked; a text that would change loses its mark and stands as saved. PRESERVE_OFF=relineVerify
export async function relineVerify(url, file, layout) {
  if (ruleOff('reline') || ruleOff('relineVerify') || !fs.existsSync(file)) return 0;
  if (!/data-pv-lines=/.test(fs.readFileSync(file, 'utf8'))) return 0;
  const browser = await launch();
  let ok = null;
  try {
    const ctx = await browser.newContext({ ...PROFILES[layout].context, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    // As in the photos (shots): the owner's own code off, where the page comes from our server.
    if (/^http/.test(url)) await ctx.route(/\.html(\?|$)/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replace(/<script\b[^>]*data-pv-owner="\d+"[^>]*>[\s\S]*?<\/script>/g, '') });
    });
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    await sleep(400);
    ok = await page.evaluate(() => (window.__pvRelineCheck ? window.__pvRelineCheck() : null));
    if (process.env.PV_DEBUG_RELINE) console.error('relineVerify', layout, JSON.stringify(await page.evaluate((ok) => [...document.querySelectorAll('[data-pv-lines]')].map((p, i) => [ok && ok[i], p.tagName, Math.round(p.getBoundingClientRect().width), getComputedStyle(p).fontFamily.slice(0, 24), [...p.children].map((c) => c.textContent.trim().slice(0, 40) + '|' + Math.round(c.getBoundingClientRect().width) + 'x' + Math.round(c.getBoundingClientRect().height))]), ok)).slice(0, 3000));
  } catch { ok = null; } finally { await browser.close(); }
  if (!ok || ok.every(Boolean)) return 0;
  const $ = cheerio.load(fs.readFileSync(file, 'utf8')); const P = $('[data-pv-lines]').toArray();
  if (P.length !== ok.length) return 0;
  let n = 0; P.forEach((el, i) => { if (!ok[i]) { $(el).removeAttr('data-pv-lines'); $(el).children('[data-pv-lines-x]').removeAttr('data-pv-lines-x'); n++; } });
  if (n) fs.writeFileSync(file, $.html());
  return n;
}

const CSS_ESC = (c) => c.replace(/[^\w-]/g, (x) => '\\' + x);
async function layoutCss(base, stage, layout, report) {
  for (const k in MATH) delete MATH[k];
  PAIRS.clear();
  const file = path.join(stage, `${layout}.html`);
  await splitBack(file, layout, report);
  if (relineFile(file, layout, report)) { const un = await relineVerify(`${base}/${layout}.html`, file, layout); if (un) { report.relined -= un; report.relineLeft = un; } }
  const src = fs.readFileSync(file, 'utf8');
  const $m = cheerio.load(src);
  const els = elements($m);
  els.forEach((el, i) => $m(el).attr('data-pz', String(i)));
  const marked = path.join(stage, `.oc-${layout}.html`);
  // A picture's address held in a custom property on a part and used by a rule in a stylesheet FILE is looked up from
  // the file's folder: read so, our own rule named a picture that is not there (a/a/x.jpg), and Steeltown's colour chips
  // with a small picture were blank (Shopify working set, 2026-12-29). Written whole while the looks are read, as in the
  // two photos (shots). Other platforms. PRESERVE_OFF=ownCssVarUrlsRead
  const whole = (h) => (otherPlatform() && !ruleOff('ownCssVarUrlsRead') ? h.replace(/(--[\w-]+\s*:\s*url\((?:'|&quot;|&#39;)?)(a\/[^)'&\s]+)/g, (m, x, u) => `${x}${base}/${u}`) : h);
  fs.writeFileSync(marked, whole($m.html()));

  const browser = await launch();
  const t0 = Date.now();
  try {
    const ctx = await browser.newContext({ ...PROFILES[layout].context });
    // Our slideshow script holds still (no autoplay) while states are recorded.
    // Our liquid-image stand-in off: it hides the picture under its drawing, and that hiding would be written into the
    // copy's own styles (Xanadu's orbit logo went blank, 58-site re-run 2026-11-28).
    await ctx.addInitScript(() => { window.__pvStill = true; window.__pvNoLiquid = true; window.__pvReads = true; });
    await wholeVarUrls(ctx);
    // The owner's kept code runs in this page as it does in the copy. Code that moves a class name along every few
    // seconds (a headline whose last word changes) did so while the looks were being read: the look at rest was read
    // with the name already on another word than the saved page marks, and the rules written for one class switched
    // at a time carried the word change as well. The owner's long timers (a second or more) do not run in this page,
    // so it stays as it was saved; short ones, which finish the code's own setting up, run as usual. The owner's code
    // asks for its timers through these two names (build.mjs wraps it so).
    if (!ruleOff('holdOwnerTimers')) await ctx.addInitScript(() => {
      window.__pvOwnerTimeout = function (fn, ms, ...a) { return +ms >= 1000 ? 0 : window.setTimeout(fn, ms, ...a); };
      window.__pvOwnerInterval = function (fn, ms, ...a) { return +ms >= 1000 ? 0 : window.setInterval(fn, ms, ...a); };
    });
    // A copy the owner's code makes of a part of the page (a row of logos repeated to fill a strip that slides without
    // end) is not that part: the number we know each part by (data-pz) was copied along with everything else, and the
    // look read last under a number was the one kept, so a part took the look of its last copy. Securily's logo
    // tiles: the copies carry a class of their own that hides them for visitors who ask for less motion, and our
    // stylesheet hid every tile for those visitors; the two photos that judge our stylesheet are taken that way,
    // the page came out 288px shorter and a copy that was right otherwise was held (Webflow clean test, 2026-12-23).
    // Copies now come without the number, like any part the code builds.
    // On every platform since 2026-12-25: a Squarespace site's own carousel (Swiper in a code block) builds its loop
    // copies the same way, and the cards beside the middle one lost their own layer and shadow rules to their copies'
    // (gap row 294). PRESERVE_OFF=pzNotCopiedAll puts Squarespace back as it was.
    // PRESERVE_OFF=pzNotCopied
    if ((otherPlatform() || !ruleOff('pzNotCopiedAll')) && !ruleOff('pzNotCopied')) await ctx.addInitScript(() => {
      const strip = (n) => { try { if (n && n.nodeType === 1) { n.removeAttribute('data-pz'); for (const e of n.querySelectorAll('[data-pz]')) e.removeAttribute('data-pz'); } else if (n && n.nodeType === 11) for (const e of n.querySelectorAll('[data-pz]')) e.removeAttribute('data-pz'); } catch {} return n; };
      const cn = Node.prototype.cloneNode; Node.prototype.cloneNode = function (...a) { return strip(cn.apply(this, a)); };
      const im = Document.prototype.importNode; Document.prototype.importNode = function (...a) { return strip(im.apply(this, a)); };
    });
    // No pointer in here: an older Chromium (141, the runner's) takes it to rest at the page's top left corner, where it
    // opened a menu whose word stands there while we measured, so opening it changed nothing and its look was left out
    // (test-own-css-act-var on GitHub, 2026-12-29). Nothing in this step moves a pointer. PRESERVE_OFF=noPointerHere
    if (otherPlatform() && !ruleOff('noPointerHere')) await ctx.addInitScript(() => {
      for (const n of ['mouseenter', 'mouseover', 'mousemove', 'mouseleave', 'mouseout', 'pointerenter', 'pointerover', 'pointermove', 'pointerleave', 'pointerout']) window.addEventListener(n, (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true);
    });
    const page = await ctx.newPage();
    await page.goto(`${base}/.oc-${layout}.html`, { waitUntil: 'load', timeout: 60000 });
    if (otherPlatform() && !ruleOff('repeatSheets')) { const n = await page.evaluate(REPEAT_SHEETS_OFF).catch(() => 0); if (n) report.repeatSheets = n; }
    if (process.env.PV_TEST_CORNER) await page.mouse.move(1, 1); // (that older browser's pointer, for the test)
    if (otherPlatform() && !ruleOff('noPointerHere')) await page.mouse.move(-10, -10).catch(() => {});
    await stayPut(page);
    if (!ruleOff('holdRealSwipers')) await page.evaluate(HOLD_REAL_SWIPERS).catch(() => {});
    const swipersBack = async () => { if (ruleOff('realSwiperPlace')) return; if (await page.evaluate(REAL_SWIPERS_BACK).catch(() => 0)) await sleep(60); };
    await swipersBack();
    await page.evaluate(() => document.fonts.ready);
    // A picture the page shows only in another state (a second logo that a pinned top bar changes to) is still to come
    // when that state is put on and measured, so it stood at the size its width and height attributes give: Lobie's bar
    // measured 206 px high for 64, the page's own measured --header-height followed, and the first slideshow jumped up
    // by the difference at the first scroll (Shopify working set, 2026-12-28). Every picture is fetched first, then the
    // attribute goes back, since a stylesheet can name it. Other platforms. PRESERVE_OFF=stateImagesFirst
    if (otherPlatform() && !ruleOff('stateImagesFirst')) await page.evaluate(() => {
      const lazy = [...document.images].filter((i) => i.getAttribute('loading') === 'lazy' && !i.complete);
      const come = lazy.map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); i.loading = 'eager'; }));
      return Promise.race([new Promise((r) => setTimeout(r, 10000)), Promise.all(come)]).then(() => { for (const i of lazy) i.setAttribute('loading', 'lazy'); });
    }).catch(() => {});
    await sleep(500);
    const W = PROFILES[layout].context.viewport.width, H = PROFILES[layout].context.viewport.height;
    // At rest: every entrance animation finished (our motion script plays them from the "not yet shown" state).
    const IN = { preFade: 'fadeIn', preSlide: 'slideIn', preScale: 'scaleIn', preClip: 'clipIn', preFlex: 'flexIn' };
    await page.evaluate((IN) => { for (const k in IN) document.querySelectorAll('.' + k).forEach((e) => e.classList.add(IN[k])); }, IN);
    if (ruleOff('exactNumbers')) await page.evaluate(() => { window.__ocNoExact = true; });
    // PRESERVE_OFF=deviceWidthSwitch
    if (otherPlatform() && !ruleOff('deviceWidthSwitch')) await page.evaluate(() => { window.__ocDeviceWidth = true; });
    // PRESERVE_OFF=sidesOverLogical (see cascade in the engine)
    if (otherPlatform() && !ruleOff('sidesOverLogical')) await page.evaluate(() => { window.__ocSidesOver = true; });
    if (otherPlatform() && !ruleOff('hoverChangedOnly')) await page.evaluate(() => { window.__ocHoverChanged = true; });
    // PRESERVE_OFF=hoverIndex (see hoverIndex in the engine)
    if (otherPlatform() && !ruleOff('hoverIndex')) await page.evaluate(() => { window.__ocHoverIndex = true; });
    // PRESERVE_OFF=spriteVars (see spriteParts in the engine)
    if (otherPlatform() && !ruleOff('spriteVars')) await page.evaluate(() => { window.__ocSpriteVars = true; });
    await page.addScriptTag({ content: ENGINE });
    // An element the owner's code has already replaced with a new one of its own (Fondation Rilke's quote: the code
    // writes the quote's span again, so the saved span was gone and the new one, which visitors see, carried no mark and
    // got no look: no blue bands behind the words. Webflow round 1, 2026-12-10). The new element stands in for the saved
    // one: an unmarked child of the same parent with the same tag and the saved class names, and the parts inside it
    // where they are built from the same tags. The owner's code writes it yet again in front of every visitor, without
    // the class names we give, so its look at rest is also written under the names it does carry, inside its parent.
    const adopted = [];
    {
      const at = new Map(els.map((el, i) => [el, i]));
      const here = new Set(await page.evaluate(() => [...document.querySelectorAll('[data-pz]')].map((e) => +e.getAttribute('data-pz'))));
      const gone = [];
      els.forEach((el, i) => {
        if (here.has(i) || !el.parent || !at.has(el.parent) || !here.has(at.get(el.parent))) return;
        gone.push({ i, p: at.get(el.parent), tag: el.tagName, cls: ($m(el).attr('class') || '').split(/\s+/).filter(Boolean), sub: $m(el).find('*').toArray().filter((x) => at.has(x)).map((x) => [at.get(x), x.tagName]) });
      });
      const got = !gone.length ? [] : await page.evaluate((gone) => {
        const n = [];
        for (const g of gone) {
          const par = document.querySelector(`[data-pz="${g.p}"]`); if (!par) continue;
          const c = [...par.children].find((e) => !e.hasAttribute('data-pz') && e.tagName.toLowerCase() === g.tag.toLowerCase() && g.cls.every((k) => e.classList.contains(k)) && !e.querySelector('[data-pz]'));
          if (!c) continue;
          c.setAttribute('data-pz', g.i); n.push([g.i, 0]);
          const sub = [...c.querySelectorAll('*')];
          if (sub.length === g.sub.length && sub.every((e, k) => e.tagName.toLowerCase() === g.sub[k][1].toLowerCase())) { sub.forEach((e, k) => e.setAttribute('data-pz', g.sub[k][0])); n[n.length - 1][1] = 1; }
        }
        return n;
      }, gone);
      for (const [i, deep] of got) { const g = gone.find((x) => x.i === i); adopted.push({ ...g, sub: deep ? g.sub.map(([j, tag]) => ({ j, tag, cls: ($m(els[j]).attr('class') || '').split(/\s+/).filter(Boolean) })) : [] }); }
      if (adopted.length) report.adopted = adopted.length;
    }
    await page.evaluate((on) => { window.__pvMeasuredKept = on; }, otherPlatform() && !ruleOff('measuredKept'));
    await page.evaluate((on) => { window.__pvHollowVars = on; }, otherPlatform() && !ruleOff('hollowVars'));
    report.collected = await page.evaluate(() => window.__oc.collect());
    // The class names each stand-in carries at the moment its look is read, taken in the same step as the looks. The
    // saved element's names are not the stand-in's: the owner's code moves a name such as "on" from one piece to the
    // next by itself (a set of quotes that changes every few seconds), so the piece standing in for the one saved as
    // "on" is often not the one that is "on" now. Written under the saved names, the lit look went to the pieces at
    // rest and the look at rest to the lit one: no quote showed, and every photo but the right one (2026-12-22).
    if (changedOnly()) await page.evaluate(`window.__pvKeepRest = ${KEEP_REST_LOOKS}`);
    const atRest = await page.evaluate((ids) => {
      const r = window.__oc.capture(), c = {}, v = {};
      try { for (const b of JSON.parse(document.documentElement.getAttribute('data-pv-mvars')) || []) v[b.n] = (b.o === 'b' ? document.body : document.documentElement).style.getPropertyValue(b.n); } catch { /* none measured */ }
      for (const i of ids) { const e = document.querySelector(`[data-pz="${i}"]`); if (e) c[i] = [...e.classList]; }
      if (!window.__pvKeepRest) return [r, c, v];
      window.__pvKeepRest(r); return JSON.stringify([r, c, v]);
    }, ruleOff('adoptedLiveNames') ? [] : adopted.flatMap((g) => [g.i, ...g.sub.map((x) => x.j)]));
    const [rest, liveCls, restVars] = typeof atRest === 'string' ? JSON.parse(atRest) : atRest;
    for (const g of adopted) { if (liveCls[g.i]) g.cls = liveCls[g.i]; for (const x of g.sub) if (liveCls[x.j]) x.cls = liveCls[x.j]; }
    // Elements the owner's code had already taken out of the page when we measured (the real Swiper throws away the
    // saved copies of its end slides and makes new ones): nothing was measured for them. See "twin" in the rewrite.
    const present = new Set(await page.evaluate(() => [...document.querySelectorAll('[data-pz]')].map((e) => +e.getAttribute('data-pz'))));

    // Width: one capture inside each range of widths the stylesheets distinguish (within this layout's widths).
    const [lo, hi] = RANGE[layout];
    const bps = (await page.evaluate(() => window.__oc.breakpoints())).filter((b) => b > lo && b <= hi);
    // @container rules switch where a box crosses a width, which is some other window width than the number in the
    // rule (The Dial, Nov 19: the newsletter form stacks under a 340px box, about a 380px window, but the copy kept
    // the side-by-side form from 390px all the way down to 321px). Find those window widths by trying them.
    // Our own scripts can switch a class as a box crosses a width too (build.mjs NEWSLETTER_FIT_SCRIPT, marked
    // data-pv-wfit): the same search finds where, by the part's class names and attributes.
    const hasC = await page.evaluate(() => window.__oc.hasContainerRules()), hasFit = await page.evaluate(() => !!document.querySelector('[data-pv-wfit]'));
    if (hasC || hasFit) {
      const sigAt = async (w) => { await page.setViewportSize({ width: w, height: H }); await sleep(60); return page.evaluate((hasC) => (hasC ? window.__oc.containerSig() : '') + '|' + [...document.querySelectorAll('[data-pv-wfit]')].map((e) => e.className + '~' + [...e.attributes].filter((a) => !/^(class|style|data-pv-|data-pz)/.test(a.name)).map((a) => a.name + '=' + a.value).join(',')).join('|'), hasC); };
      let pw = lo, ps = await sigAt(lo);
      for (let w = lo + 16; ; w = Math.min(hi, w + 16)) {
        const s = await sigAt(w);
        if (s !== ps) { let a = pw, z = w; while (z - a > 1) { const m = (a + z) >> 1; if ((await sigAt(m)) === ps) a = m; else z = m; } bps.push(z); }
        pw = w; ps = s;
        if (w >= hi) break;
      }
      bps.sort((a, b) => a - b);
      await page.setViewportSize({ width: W, height: H }); await sleep(250); await swipersBack();
    }
    const ranges = [];
    let start = lo;
    for (const b of [...bps, hi + 1]) { if (b > start) ranges.push([start, b - 1]); start = Math.max(start, b); }
    const widthRules = [];
    // A style attribute that uses a variable is kept with the value the variable has at this width (inlineVars below).
    // Where a media rule gives the variable another value at another width, the attribute follows it on the live page
    // (Kelly Agency's quote: its text size is written on the element as a variable, 30 px wide windows and 18 px
    // from 1,100 down; ours stayed 30 px. Webflow round 1, 2026-12-10). Those values are written per width, marked
    // important because nothing else outranks a style attribute.
    const inl0 = await page.evaluate(() => window.__oc.inlineVarDecls()), inlineWidth = [];
    // An !important declaration a width no longer has gives way to the element's own style attribute where that sets the
    // property, not to the browser's default: Fiesta Factory writes its colour grid three times, each style="display:grid"
    // and hidden at the other widths by "display:none!important". Ours put the one for 1,024 back as a plain block, one
    // colour under the other, 13,468 tall for 544 (Shopify set 3, 2026-12-30). PRESERVE_OFF=ownStyleBack
    const toOwnStyle = async (d) => {
      const want = []; for (const i in d) for (const x of d[i][''] || []) if (x[1] === 'revert' && x[2]) want.push([i, x[0]]);
      if (!want.length || ruleOff('ownStyleBack')) return;
      const own = await page.evaluate((want) => want.map(([i, k]) => { const e = document.querySelector(`[data-pz="${i}"][style]`), v = e && e.style.getPropertyValue(k); return v && !v.includes('var(') && !e.style.getPropertyPriority(k) ? v : null; }), want);
      want.forEach(([i, k], n) => { if (own[n] !== null) d[i][''].find((x) => x[0] === k && x[1] === 'revert')[1] = own[n]; });
    };
    for (const [a, z] of ranges) {
      if (W >= a && W <= z) continue;
      const w = Math.min(z, Math.max(a, Math.round((a + Math.min(z, a + 400)) / 2)));
      await page.setViewportSize({ width: w, height: H }); await sleep(250); await swipersBack();
      const now = await looksNow(page, rest);
      const d = diffAll(rest, now); await toOwnStyle(d);
      if (Object.keys(d).length) widthRules.push({ media: `(min-width:${a}px)${z < hi ? ` and (max-width:${z}px)` : ''}`, d });
      const inlW = await page.evaluate(() => window.__oc.inlineVarDecls()), di = {};
      for (const i in inl0) for (const k in inl0[i]) if (inlW[i]?.[k] !== undefined && inlW[i][k] !== inl0[i][k]) (di[i] ||= {})[k] = inlW[i][k];
      if (Object.keys(di).length) inlineWidth.push({ media: `(min-width:${a}px)${z < hi ? ` and (max-width:${z}px)` : ''}`, di });
    }
    await page.setViewportSize({ width: W, height: H }); await sleep(250); await swipersBack();
    report.widths = ranges.map(([a, z]) => `${a}-${z}`);

    // Reduced motion (people who ask their system for less movement).
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const rm = diffAll(rest, await looksNow(page, rest));
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // Ancestors and preceding siblings, for placing state rules on the element whose attributes changed.
    // (Each part's list of siblings is made once and shared by all it holds: worked out anew for every part and each of
    // its ancestors, a page of 11,000 parts took 42 s here on each layout. Milu Party Store, 2026-12-30.)
    const tr = await page.evaluate(() => {
      const first = new Map(), sib = {}, t = [], all = [...document.querySelectorAll('[data-pz]')];
      for (const e of all) { const a = +e.getAttribute('data-pz'); if (!first.has(a)) first.set(a, e); }
      for (const [a, e] of first) { const s = []; for (let x = e.previousElementSibling; x; x = x.previousElementSibling) if (x.hasAttribute('data-pz')) s.push(+x.getAttribute('data-pz')); sib[a] = s; }
      for (const e of all) { const up = []; for (let x = e; x && x.nodeType === 1; x = x.parentElement) if (x.hasAttribute('data-pz')) up.push(+x.getAttribute('data-pz')); t.push([+e.getAttribute('data-pz'), up]); }
      return { sib, t };
    });
    const tree = tr.t.map(([i, up]) => ({ i, up, sib: up.map((a) => tr.sib[a]) }));
    const T = new Map(tree.map((t) => [t.i, t]));
    const unique = new Set();
    const stateRules = [], dropActs = new Set(), actTall = {};
    const startObs = () => page.evaluate((ign) => {
      window.__pvHeldVars = null;
      window.__mut = new Map();
      window.__mo = new MutationObserver((ms) => { for (const m of ms) { const e = m.target; if (!e.hasAttribute || !e.hasAttribute('data-pz') || ign.includes(m.attributeName.toLowerCase())) continue; const k = e.getAttribute('data-pz'); const o = window.__mut.get(k) || {}; if (!(m.attributeName in o)) o[m.attributeName] = m.oldValue; window.__mut.set(k, o); } });
      window.__mo.observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true });
    }, [...IGNORE_ATTR]);
    const endObs = () => page.evaluate(() => { window.__mo.takeRecords().forEach(() => {}); window.__mo.disconnect(); const out = {}; for (const [k, o] of window.__mut) { const e = document.querySelector(`[data-pz="${k}"]`); const ch = {}; for (const a in o) { const nv = e.getAttribute(a); const same = a === 'class' ? [...new Set((nv || '').split(/\s+/).filter(Boolean))].sort().join(' ') === [...new Set((o[a] || '').split(/\s+/).filter(Boolean))].sort().join(' ') : nv === o[a]; if (!same) ch[a] = [o[a], nv]; } if (Object.keys(ch).length) out[k] = ch; } return out; });
    const revert = (changed) => page.evaluate((changed) => { for (const k in changed) { const e = document.querySelector(`[data-pz="${k}"]`); for (const a in changed[k]) { const v = changed[k][a][0]; if (v === null) e.removeAttribute(a); else e.setAttribute(a, v); } } }, changed);
    const stateSel0 = (E, ch) => {
      let s = `.u${E}`;
      for (const [attr, [ov, nv]] of Object.entries(ch)) {
        if (attr === 'class') {
          const o = new Set((ov || '').split(/\s+/).filter(Boolean)), n = new Set((nv || '').split(/\s+/).filter(Boolean));
          for (const x of n) if (!o.has(x)) s += '.' + esc(x);
          for (const x of o) if (!n.has(x)) s += `:not(.${esc(x)})`;
        } else s += nv === null ? `:not([${attr}])` : `[${attr}="${nv.replace(/["\\]/g, '\\$&')}"]`;
      }
      return s;
    };
    // Rules for one state: each changed element gets the declarations it has in that state, keyed on the nearest
    // element whose attributes changed (itself, an ancestor, or a preceding sibling of either).
    // A level's rules stand over those of the menu it opens inside, whichever of their marks is the longer.
    const levelSel = (deep) => (E, ch) => `.u${E}`.repeat(3 * deep) + stateSel0(E, ch);
    let actLog = null, levLog = null;
    function addState(name, d, changed, prefix = '', stateSel = stateSel0, tell = null) {
      let n = 0, orphan = 0;
      for (const i in d) {
        const t = T.get(+i); if (!t) continue;
        let sel = null, mark = null;
        for (let k = 0; k < t.up.length && !sel; k++) {
          const a = t.up[k];
          if (changed[a]) sel = stateSel(a, changed[a]) + (a === +i ? '' : ` .u${i}`), unique.add(a), mark = a;
          else { const s = t.sib[k].find((x) => changed[x]); if (s !== undefined) { mark = s; sel = stateSel(s, changed[s]) + ` ~ .u${a}` + (a === +i ? '' : ` .u${i}`); unique.add(s); unique.add(a); } }
        }
        if (sel && tell) { const more = tell(+i, t, changed, mark); if (more) sel = `${more} ${sel}`; }
        // Otherwise the element whose attributes changed sits elsewhere: a following sibling or a cousin, which plain
        // selectors can't reach (Colorize, Nov 19: a slideshow's pagers toggle and the slides beside them fade).
        // Key the rule on their nearest common ancestor holding the changed element in its new state.
        if (!sel) {
          let best = null;
          for (const e in changed) {
            const te = T.get(+e); if (!te) continue;
            const ups = new Set(te.up);
            const k = t.up.findIndex((a) => ups.has(a));
            if (k >= 0 && (!best || k < best.k)) best = { k, e: +e };
          }
          if (best) {
            const a = t.up[best.k];
            const has = `:has(${stateSel(best.e, changed[best.e])})`;
            sel = a === +i ? `.u${i}${has}` : `.u${a}${has} .u${i}`;
            unique.add(best.e); unique.add(a);
          }
        }
        if (!sel) { orphan++; (report.orphanSamples ||= []).length < 6 && report.orphanSamples.push(`${name}: ${i} ${d[i][''] ? ser(d[i]['']).slice(0, 120) : Object.keys(d[i]).join(',')}`); continue; }
        unique.add(+i);
        for (const ps in d[i]) { if (actLog && actLog.n !== null && mark !== null) actLog.push({ at: stateRules.length, act: actLog.n, i, ps, mark, text: ser(d[i][ps]) }); if (levLog?.lv && mark !== null) levLog.push({ at: stateRules.length, ...levLog.lv, i, ps, mark, text: ser(d[i][ps]) }); stateRules.push(`${prefix}${sel}${ps}{${ser(d[i][ps])}}`); n++; }
      }
      report.states[name] = { changed: Object.keys(changed).length, rules: n, orphans: orphan };
    }
    report.states = {};
    const capture = () => looksNow(page, rest);

    // Entrance animations: the "not yet shown" state.
    if (await page.evaluate(() => !!document.querySelector('.preFade,.preSlide,.preScale,.preClip,.preFlex'))) {
      await startObs();
      await page.evaluate((IN) => { for (const k in IN) document.querySelectorAll('.' + k).forEach((e) => e.classList.remove(IN[k])); }, IN);
      const ch = await endObs(); addState('entrance', diffAll(rest, await capture()), ch); await revert(ch);
    }
    // Phone menu open, and each of its folders.
    if (await page.evaluate(() => !!document.querySelector('.header-burger-btn') && !!document.querySelector('.header-menu'))) {
      await startObs();
      await page.evaluate(() => document.querySelector('.header-burger-btn').click()); await sleep(200);
      const ch = await endObs(); const open = await capture(); addState('menu', diffAll(rest, open), ch);
      const folders = await page.evaluate(() => [...document.querySelectorAll('.header-menu a[data-folder-id]')].map((a) => a.getAttribute('data-pz')).filter(Boolean));
      for (const f of folders) {
        await startObs();
        await page.evaluate((f) => document.querySelector(`[data-pz="${f}"]`).click(), f); await sleep(100);
        const fc = await endObs();
        // Folder rules only apply with the menu open: key them under the menu's own change too.
        const bodyKey = Object.keys(ch).find((k) => ch[k].class) ;
        addState('menu-folder-' + f, diffAll(open, await capture()), fc, bodyKey ? stateSel0(bodyKey, ch[bodyKey]) + ' ' : '');
        if (bodyKey) unique.add(+bodyKey);
        await revert(fc);
      }
      await page.evaluate(() => document.querySelector('.header-burger-btn').click()); await sleep(800);
      await revert(ch);
    }
    // Phone menu open on 7.0 templates (Brine and its family): a body class shows the full-screen overlay, and a class
    // on a folder slides it in (One Mag, Nov 18 showcase re-run, where the copy's burger did nothing). Set directly,
    // then given time for the overlay's slide to finish before its look is read.
    if (await page.evaluate(() => !!document.querySelector('[data-controller-overlay="menu"]') && !!document.querySelector('.Mobile-overlay') && !document.querySelector('.header-burger-btn'))) {
      await startObs();
      await page.evaluate(() => document.body.classList.add('is-mobile-overlay-active')); await sleep(1000);
      const ch = await endObs(); const open = await capture(); addState('menu70', diffAll(rest, open), ch);
      const bodyKey = Object.keys(ch).find((k) => ch[k].class);
      const folders = await page.evaluate(() => [...document.querySelectorAll('.Mobile-overlay-folder[data-controller-folder]')].map((f) => f.getAttribute('data-pz')).filter(Boolean));
      for (const f of folders) {
        await startObs();
        await page.evaluate((f) => { document.querySelector(`[data-pz="${f}"]`).classList.add('is-active-folder'); const m = document.querySelector('.Mobile-overlay-menu'); if (m) m.classList.add('has-active-folder'); }, f); await sleep(800);
        const fc = await endObs();
        addState('menu70-folder-' + f, diffAll(open, await capture()), fc, bodyKey ? stateSel0(bodyKey, ch[bodyKey]) + ' ' : '');
        if (bodyKey) unique.add(+bodyKey);
        await revert(fc); await sleep(300);
      }
      await revert(ch); await sleep(800);
    }
    // Accordions open.
    if (await page.evaluate(() => !!document.querySelector('.accordion-item'))) {
      await startObs();
      await page.evaluate(() => document.querySelectorAll('.accordion-item').forEach((li) => { li.setAttribute('data-is-open', 'true'); const d = li.querySelector('.accordion-item__dropdown'); if (d) d.classList.add('accordion-item__dropdown--open'); const t = li.querySelector('.accordion-item__click-target'); if (t) t.setAttribute('aria-expanded', 'true'); }));
      const ch = await endObs(); addState('accordion', diffAll(rest, await capture()), ch); await revert(ch);
    }
    // And closed, for a row the page opens with (the block's own setting shows its first row open): its closed look was
    // in no state, so the copy's script closed the row and nothing changed. Two team bios on a phone page stayed open
    // whatever was pressed (2026-12-29). PRESERVE_OFF=accordionShut
    if (!ruleOff('accordionShut') && await page.evaluate(() => !!document.querySelector('.accordion-item[data-is-open="true"], .accordion-item__dropdown--open'))) {
      await startObs();
      await page.evaluate(() => document.querySelectorAll('.accordion-item').forEach((li) => { const d = li.querySelector('.accordion-item__dropdown'), t = li.querySelector('.accordion-item__click-target'); if (li.getAttribute('data-is-open') !== 'true' && !(d && d.classList.contains('accordion-item__dropdown--open'))) return; li.removeAttribute('data-is-open'); if (d) d.classList.remove('accordion-item__dropdown--open'); if (t) t.setAttribute('aria-expanded', 'false'); }));
      const ch = await endObs(); addState('accordion-shut', diffAll(rest, await capture()), ch); await revert(ch);
    }
    // Desktop menu folders opened by tap.
    if (await page.evaluate(() => !!document.querySelector('.header-nav button.header-nav-folder-title[aria-controls]'))) {
      await startObs();
      await page.evaluate(() => document.querySelectorAll('.header-nav button.header-nav-folder-title[aria-controls]').forEach((b) => b.setAttribute('aria-expanded', 'true')));
      const ch = await endObs(); addState('nav-folder', diffAll(rest, await capture()), ch); await revert(ch);
    }
    // Header turning solid once the page scrolls.
    if (await page.evaluate(() => document.body.classList.contains('tweak-fixed-header') && !!document.querySelector('header.header,#header'))) {
      await startObs();
      await page.evaluate(() => document.querySelector('header.header,#header').classList.add('shrink'));
      const ch = await endObs(); addState('header-scrolled', diffAll(rest, await capture()), ch); await revert(ch);
    }
    // A height the copy keeps measured in a style variable (build.mjs MEASURED_VARS_SCRIPT) can be worked out again
    // while a step is being looked at, for a reason that has nothing to do with the step (the header it measures
    // changes size as a font or a class settles). What follows from it was then written as part of the step's look:
    // Aruwant's page starts under its header, margin -104px, and one step of its slideshow said -83.7px, the step its
    // phone page opens on, so everything sat 20 px too low (Shopify working set, 2026-12-26). While steps are read the
    // variables keep the values the page at rest was read with; not where the measured part holds the slideshow or
    // sits in it, whose steps can change it. The looks a page takes further down (scrollSpy below, no gi) are read here
    // with the page at its top, where the copy measures again; scrolled down it does not, so all are held: Aruwant's
    // page moved 43 px once its top bar had shrunk. Other platforms. PRESERVE_OFF=stepVarsHeld
    const holdVars = async (gi, waitOnly = false) => { if (!otherPlatform() || !Object.keys(restVars).length) return;
      // Two frames first: the copy measures again a frame after a part changes size, and a value written after ours
      // would stand in the reading.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
      if (waitOnly || ruleOff('stepVarsHeld')) return;
      // (And the copy's measuring leaves a held value alone until the next state is tried: a header gliding to its other
      // height is measured again at every frame, and 75.03 px of 104 was written for one slide of Aruwant's hero; its
      // phone page dropped 29 px each time that slide came round, 2026-12-28. PRESERVE_OFF=heldVarsKept)
      const n = await page.evaluate(([gi, vars, keep]) => { let L; try { L = JSON.parse(document.documentElement.getAttribute('data-pv-mvars')) || []; } catch { return 0; }
        const g = gi == null ? null : document.querySelectorAll('[data-pv-gal]')[gi]; let n = 0;
        for (const b of L) { if (b.t !== 'e' || !(b.n in vars)) continue;
          if (g && b.ids.some((id) => { const e = document.querySelector(`[data-pv-mv="${id}"]`); return e && (e.contains(g) || g.contains(e)); })) continue;
          const t = b.o === 'b' ? document.body : document.documentElement;
          if (keep) (window.__pvHeldVars ||= {})[b.n] = 1;
          if (t.style.getPropertyValue(b.n) !== vars[b.n]) { t.style.setProperty(b.n, vars[b.n]); n++; } }
        return n; }, [gi, restVars, !ruleOff('heldVarsKept')]);
      if (n) report.stepVarsHeld = (report.stepVarsHeld || 0) + n; };
    // (The looks of a pinned top bar, just below, are such looks too: PRESERVE_OFF=pinnedVarsHeld.)
    const holdPinned = () => holdVars(null, ruleOff('pinnedVarsHeld'));
    // A header switched by a class name once the page scrolls (capture.mjs headerScroll): its scrolled look, every
    // marked class on.
    if (await page.evaluate(() => !!document.querySelector('[data-pv-hscroll]'))) {
      await startObs();
      await page.evaluate(() => document.querySelectorAll('[data-pv-hscroll]').forEach((e) => { try { for (const [c] of JSON.parse(e.getAttribute('data-pv-hscroll'))) { if (c[0] === '@') { const k = c.indexOf('='); e.setAttribute(c.slice(1, k), c.slice(k + 1)); } else if (c[0] === '!') e.classList.remove(c.slice(1));
        // (A style the scroll writes, "~height=101px", is a value, not a class name: taken for one, the scrolled header's
        // rules asked for a class nothing ever gets, and B2B Lifelikes' top bar went away with the page; Shopify, 2026-12-27.)
        else if (c[0] === '~') { const k = c.indexOf('='), q = c.slice(1, k); (window.__hsWas ||= []).push([e, q, e.style.getPropertyValue(q)]); e.style.setProperty(q, c.slice(k + 1)); }
        else e.classList.add(c); } } catch {} }));
      const ch = await endObs(); await holdPinned(); addState('header-scroll-class', diffAll(rest, await capture()), ch); await revert(ch);
      await page.evaluate(() => { for (const [e, q, v] of (window.__hsWas || []).reverse()) if (v) e.style.setProperty(q, v); else e.style.removeProperty(q); window.__hsWas = null; });
    }

    // And one that is pinned with other class names once the page has gone past it (capture.mjs scrollDirection, hold).
    const heldBars = () => [...document.querySelectorAll('[data-pv-dir]')].map((e) => { try { return [e, JSON.parse(e.getAttribute('data-pv-dir')).hold]; } catch { return [e]; } }).filter(([, h]) => h && ((h.on || []).length || (h.off || []).length));
    if (await page.evaluate(`(${heldBars})().length`)) {
      await startObs();
      await page.evaluate(`(${heldBars})().forEach(([e, h]) => { e.classList.remove(...(h.off || [])); e.classList.add(...(h.on || [])); })`);
      const ch = await endObs(); await holdPinned(); addState('header-held-class', diffAll(rest, await capture()), ch); await revert(ch);
    }

    // Galleries, carousels and slideshows: our player (build.mjs GALLERY_SCRIPT) replays the steps the capture recorded by
    // changing classes and attributes, so what each step looks like has to be in our stylesheet, for the slide and for
    // everything inside it (a fading slideshow marks the slide current and the picture inside it turns visible;
    // 2026-11-14, ela house: every picture after the first stayed blank). Each step that differs is shown once and
    // written as rules keyed on the whole of what changes on an element across all steps (every toggling class and
    // attribute, present or absent), so one step's look never leaks into another.
    const gals = await page.evaluate(() => [...document.querySelectorAll('[data-pv-gal]')].map((g) => {
      let c; try { c = JSON.parse(g.getAttribute('data-pv-gal')); } catch { return []; }
      const s = c.steps || []; if (!g.__pvShow || s.length < 2) return [];
      const sig = (st) => st.map((x) => x[0] + '\u0001' + (x[2] || '')).join('\u0002');
      const seen = new Set([sig(s[0])]), list = [];
      s.forEach((st, i) => { const k = sig(st); if (i && !seen.has(k)) { seen.add(k); list.push(i); } });
      return list.slice(0, 40);
    }));
    const show = (gi, i) => page.evaluate(([gi, i]) => document.querySelectorAll('[data-pv-gal]')[gi].__pvShow(i), [gi, i]);
    const toks = (c) => new Set((c || '').split(/\s+/).filter(Boolean));
    // Going back to the opening look is watched too, and undone with the step: the player's opening look can differ
    // from the page at rest here (a card it marks "shown" only once its slide has come round, where this page has every
    // such mark on). Unwatched, that difference stayed after the first step and was written into every later step,
    // of this gallery and of the next: a text carousel's cards were written see-through for every slide of the
    // slideshow further down, and never appeared (spot check 4, 2026-12-18).
    const putBack = async (gi, ch) => { await startObs(); await show(gi, -1); const back = await endObs(); await revert(back); await revert(ch); };
    // A slideshow whose step hands its place on in a style variable ("--slide-pos: -33.3%", Dorina's product rows, a
    // Shopify theme): the row inside is keyed only on what changes on itself, "forwards" at every step, so each step's
    // rule had the same selector with its own place written out, the last one won, and the first press of the arrow went
    // to the last slide. Where a value differs from step to step and is the one a variable of that step holds, the rule
    // names the variable, which the player sets (2026-12-27). Other platforms. PRESERVE_OFF=stepVarsKept
    const stepVars = async (gi) => (!otherPlatform() || ruleOff('stepVarsKept') ? [] : page.evaluate((gi) => { const g = document.querySelectorAll('[data-pv-gal]')[gi];
      return [g, ...g.querySelectorAll('[data-pv-gi]')].filter((e, k, l) => l.indexOf(e) === k && e.style.length).flatMap((e) => [...e.style].filter((n) => n.startsWith('--')).map((n) => [e === g ? 'g' : e.getAttribute('data-pv-gi'), n, e.style.getPropertyValue(n).trim()])); }, gi));
    const varsInSteps = async (gi, runs) => {
      const vals = new Map(); for (const r of runs) for (const [o, n, v] of r.v || []) { const k = o + ' ' + n; if (!vals.has(k)) vals.set(k, new Set()); vals.get(k).add(v); }
      const moving = [...vals].filter(([, v]) => v.size > 1).map(([k]) => k); if (!moving.length) return 0;
      const under = await page.evaluate(([gi, os]) => { const g = document.querySelectorAll('[data-pv-gal]')[gi]; return Object.fromEntries(os.map((o) => { const e = o === 'g' ? g : g.querySelector(`[data-pv-gi="${o}"]`); return [o, e ? [e, ...e.querySelectorAll('[data-pz]')].map((x) => x.getAttribute('data-pz')) : []]; })); }, [gi, [...new Set(moving.map((k) => k.split(' ')[0]))]]);
      const inside = Object.fromEntries(Object.entries(under).map(([o, l]) => [o, new Set(l)]));
      const seen = {}; for (const r of runs) for (const E in r.d) for (const ps in r.d[E]) for (const [pk, pv] of r.d[E][ps]) (seen[E + ps + pk] ||= new Set()).add(pv);
      let n = 0;
      for (const r of runs) { const have = (r.v || []).filter(([o, k]) => moving.includes(o + ' ' + k)); if (!have.length) continue;
        for (const E in r.d) { const mine = have.filter(([o]) => inside[o].has(String(E))); if (!mine.length) continue;
          for (const ps in r.d[E]) r.d[E][ps] = r.d[E][ps].map(([pk, pv, im]) => { if (seen[E + ps + pk].size < 2) return [pk, pv, im]; const w = asStepVar(pv, mine); if (w !== pv) n++; return [pk, w, im]; }); } }
      return n; };
    for (let gi = 0; gi < gals.length; gi++) {
      const runs = [];
      for (const i of gals[gi]) {
        await startObs(); await show(gi, i);
        const ch = await endObs();
        if (Object.keys(ch).length) runs.push({ i, ch, d: (await holdVars(gi), diffAll(rest, await capture())), v: await stepVars(gi) });
        await putBack(gi, ch);
      }
      // And each look a part passes through between two steps (capture.mjs cfg.tr; the player's __pvShowT): the slide
      // coming in see-through before it fades up, the one going out while it fades.
      if (gals[gi].length) { const tn = await page.evaluate((gi) => document.querySelectorAll('[data-pv-gal]')[gi].__pvTn || 0, gi);
        for (let k = 0; k < Math.min(tn, 12); k++) {
          await startObs(); await page.evaluate(([gi, k]) => document.querySelectorAll('[data-pv-gal]')[gi].__pvShowT(k), [gi, k]);
          const ch = await endObs();
          if (Object.keys(ch).length) runs.push({ i: 't' + k, ch, d: (await holdVars(gi), diffAll(rest, await capture())) });
          await putBack(gi, ch);
        } }
      if (!runs.length) continue;
      const kept = await varsInSteps(gi, runs); if (kept) report.stepVarsKept = (report.stepVarsKept || 0) + kept;
      // Per element: its attributes and class names that change in any step, and what they are at rest.
      const all = {};
      for (const r of runs) for (const k in r.ch) {
        const a = (all[k] ||= { attrs: {}, cls: null, tokens: new Set() });
        for (const [attr, [ov, nv]] of Object.entries(r.ch[k])) {
          if (attr === 'class') { a.cls = ov || ''; const o = toks(ov), n = toks(nv); for (const x of n) if (!o.has(x)) a.tokens.add(x); for (const x of o) if (!n.has(x)) a.tokens.add(x); }
          else a.attrs[attr] = ov;
        }
      }
      const galSel = (E, ch) => {
        const a = all[E]; let s = `.u${E}`;
        for (const attr of Object.keys(a.attrs).sort()) { const v = ch[attr] ? ch[attr][1] : a.attrs[attr]; s += v === null ? `:not([${attr}])` : `[${attr}="${String(v).replace(/["\\]/g, '\\$&')}"]`; }
        const now = toks(ch.class ? ch.class[1] : a.cls);
        for (const x of [...a.tokens].sort()) s += now.has(x) ? '.' + esc(x) : `:not(.${esc(x)})`;
        return s;
      };
      // The nearest mark can read the same at two steps while the look comes from another further out: Homebred's product
      // rows say "at_end" on the row after every move and "data-at-end" on the whole slideshow at the last slide only, so
      // the "next" arrow was hidden from the first press on (Shopify, 2027-01-01). Where a part looks different at two
      // steps whose nearest mark is the same, the next mark out that tells them apart is asked for too. Other platforms.
      // PRESERVE_OFF=stepMarksBoth
      const whole = otherPlatform() && !ruleOff('stepMarksBoth') ? [{ ch: {}, d: {} }, ...runs.filter((r) => typeof r.i === 'number')] : [];
      const marksOut = (t) => t.up.flatMap((a, k) => (all[a] ? [{ m: a, k }] : (() => { const s = t.sib[k].find((x) => all[x]); return s === undefined ? [] : [{ m: s, k, by: a }]; })()));
      const tell = !whole.length ? null : (i, t, ch, mark) => {
        const out = marksOut(t), marks = out.slice(out.findIndex((o) => o.m === mark)); if (marks.length < 2 || marks[0].m !== mark) return null;
        const look = (r) => JSON.stringify(r.d[i] || {}), says = (m, c) => galSel(m, c[m] || {}), here = JSON.stringify((whole.find((r) => r.ch === ch) || { d: {} }).d[i] || {});
        let same = whole.filter((r) => says(marks[0].m, r.ch) === says(marks[0].m, ch));
        if (!whole.some((r) => r.ch === ch) || same.every((r) => look(r) === here)) return null;
        for (const o of marks.slice(1)) {
          if (!same.filter((r) => says(o.m, r.ch) === says(o.m, ch)).every((r) => look(r) === here)) continue;
          unique.add(o.m); if (o.by !== undefined) unique.add(o.by); report.stepMarksBoth = (report.stepMarksBoth || 0) + 1;
          return galSel(o.m, ch[o.m] || {}) + (o.by === undefined ? '' : ` ~ .u${o.by}`);
        }
        return null;
      };
      let rules = 0, orphans = 0;
      for (const r of runs) { addState(`gallery-${gi}-${r.i}`, r.d, r.ch, '', galSel, tell); rules += report.states[`gallery-${gi}-${r.i}`].rules; orphans += report.states[`gallery-${gi}-${r.i}`].orphans; delete report.states[`gallery-${gi}-${r.i}`]; }
      report.states[`gallery-${gi}`] = { steps: runs.length, rules, orphans };
    }

    // Clicks and hovers plugins drive (build.mjs ACT_SCRIPT replays the class names and attributes the plugin changed):
    // each state shown once and its look written as rules keyed on what the plugin changed, as for the phone menu.
    const nActs = await page.evaluate(() => (window.__pvAct ? window.__pvActN : 0));
    dropActs.clear(); for (const k in actTall) delete actTall[k];
    if (nActs) {
      let rules = 0, shown = 0, actCdp = null; const actCh = {};
      if (otherPlatform() && !ruleOff('actsOwnMark')) actLog = [];
      if (otherPlatform() && !ruleOff('levelsOwnMark')) levLog = [];
      const levCh = {};
      const levelDecls = {}; // what each opened state sets, and its parts with no mark but one an inner level takes
      // Words a state writes into a part that held none stay there as it goes (our player has nothing to put back), so
      // the next state was compared with a part already filled: Almada's menu has one title line for five rows, hidden
      // while it is empty, and only the first row's level showed it (Shopify, 2026-12-30). The words are put back after
      // each. Other platforms. PRESERVE_OFF=actWordsBack
      const wordsBack = otherPlatform() && !ruleOff('actWordsBack');
      if (wordsBack) await page.evaluate(() => { const m = window.__pvWords0 = new Map(); let D = []; try { D = JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch {}
        for (const d of D) for (const id in d.ch || {}) if (d.ch[id].w) { const e = document.querySelector(`[data-pv-at="${id}"]`); if (e && !e.childElementCount && !m.has(e)) m.set(e, e.textContent); } });
      for (let i = 0; i < nActs; i++) {
        // A level inside an opened menu (menu-levels.mjs) is drawn with what it opens inside open, and told from that.
        const over = await page.evaluate((i) => { const D = JSON.parse(document.getElementById('preserve-acts-data').textContent), l = []; for (let d = D[i]; d && d.k === 'n';) { const j = D.findIndex((x) => x.id === d.in); if (j < 0) break; l.unshift(j); d = D[j]; } return l; }, i);
        if (over.some((j) => dropActs.has(j))) { dropActs.add(i); continue; }
        let from = rest;
        if (over.length) { await startObs(); for (const j of over) await page.evaluate((j) => window.__pvAct(j, 1), j); await sleep(60); from = await capture(); }
        const overCh = over.length ? await endObs() : null;
        await startObs(); await page.evaluate((i) => window.__pvAct(i, 1), i); await sleep(60);
        const ch = await endObs(), asked = { ...ch };
        // Inline style the plugin changed is put back by our script itself (no rule needed): those elements' own
        // differences are left out unless one of their attributes changed too.
        const inl = await page.evaluate((i) => { const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || { ch: {} };
          // A part handed only custom properties keeps its differences: the script puts the properties back, but our
          // rules hold the looks that read them as plain values, so without a rule of its own the part keeps its look
          // at rest (route.com's menu panel, added by the hover and sized by two such properties, opened 0 by 0).
          return Object.keys(d.ch).filter((id) => d.ch[id].s && Object.keys(d.ch[id].s).some((n) => n.indexOf('--') !== 0)).map((id) => document.querySelector(`[data-pv-at="${id}"]`)?.getAttribute('data-pz')).filter(Boolean); }, i);
        const dd = diffAll(from, await capture());
        // Only what the script writes is left out, not everything else that the state does to the part: Bezier Games'
        // menu gives the page's box a min-height inline while the class on <html> slides the box aside, the slide was
        // dropped with it, and the menu opened behind the page (Shopify, 2026-12-27). Other platforms.
        // PRESERVE_OFF=inlineOnlyItsOwn
        const wrote = otherPlatform() && !ruleOff('inlineOnlyItsOwn') ? await page.evaluate((i) => { const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || { ch: {} };
          return Object.fromEntries(Object.keys(d.ch).filter((id) => d.ch[id].s).map((id) => [document.querySelector(`[data-pv-at="${id}"]`)?.getAttribute('data-pz'), Object.keys(d.ch[id].s)])); }, i) : null;
        for (const k of inl) if (!ch[k] && dd[k]) { if (!wrote?.[k]) { delete dd[k]; continue; }
          for (const ps in dd[k]) { dd[k][ps] = dd[k][ps].filter(([pk]) => !wrote[k].some((n) => pk === n || pk.startsWith(n + '-') || n.startsWith(pk + '-'))); if (!dd[k][ps].length) delete dd[k][ps]; }
          if (!Object.keys(dd[k]).length) delete dd[k]; }
        // A menu that takes the pointer only while its header is pointed at ("header:hover details[open] .menu
        // {pointer-events:auto}") is drawn here with the pointer nowhere, and was written as letting it through: Sharge's
        // six menus opened, and nothing in them could be pointed at or pressed (Shopify, 2026-12-28). For a state a hover
        // opens, whether its parts take the pointer is read with that part pointed at. Other platforms. PRESERVE_OFF=menuTakesPointer
        if (otherPlatform() && !ruleOff('menuTakesPointer')) {
          const took = () => page.evaluate((i) => { const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || { ch: {} }, out = {};
            for (const id in d.ch) { const e = document.querySelector(`[data-pv-at="${id}"]`), k = e && e.getAttribute('data-pz'); if (k) out[k] = getComputedStyle(e).pointerEvents; } return out; }, i).catch(() => ({}));
          const before = await took(), shut = Object.keys(before).filter((k) => before[k] === 'none');
          const by = shut.length ? await page.evaluate((i) => { const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || {}; return d.k === 'h' ? (d.t || [])[0] : null; }, i) : null;
          if (by != null) {
            // (The part and every box around it: a forced :hover holds for the one node only.)
            const chain = await page.evaluate((by) => { const l = []; for (let e = document.querySelector(`[data-pv-at="${by}"]`); e; e = e.parentElement) { const k = e.getAttribute('data-pz'); if (k) l.push(k); } return l; }, by);
            actCdp ||= await ctx.newCDPSession(page); await actCdp.send('DOM.enable'); await actCdp.send('CSS.enable');
            const { root } = await actCdp.send('DOM.getDocument', { depth: 0 }), ids = [];
            for (const k of chain) { const { nodeId } = await actCdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-pz="${k}"]` }); if (nodeId) ids.push(nodeId); }
            if (ids.length) {
              for (const nodeId of ids) await actCdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
              const after = await took();
              // (Where the browser's own forcing says nothing, the page's rules do: one that sets pointer-events, asks for
              // the pointer on a box around the menu's opener, and fits the part but for that.)
              const still = shut.filter((k) => !after[k] || after[k] === 'none'), said = still.length ? await page.evaluate(([ks, chain]) => {
                const at = (k) => document.querySelector(`[data-pz="${k}"]`), boxes = chain.map(at).filter(Boolean), out = {};
                const fits = (e, q) => { try { return e.matches(q); } catch { return false; } };
                const walk = (rules) => { for (const r of rules) {
                  if (r.media && !matchMedia(r.media.mediaText).matches) continue;
                  const v = r.selectorText && r.style?.pointerEvents;
                  if (v && v !== 'none') for (const q of r.selectorText.split(/,(?![^(]*\))/)) { const at = q.indexOf(':hover'); if (at < 0) continue;
                    const by = q.slice(0, at).trim(), whole = q.replace(/(^|[\s>+~]):hover/g, '$1*').replace(/:hover/g, '');
                    if (!boxes.some((b) => fits(b, !by || /[\s>+~]$/.test(q.slice(0, at)) ? by + ' *' : by))) continue;
                    for (const k of ks) { const e = document.querySelector(`[data-pz="${k}"]`); if (e && fits(e, whole.trim())) out[k] = v; } }
                  if (r.cssRules) walk(r.cssRules); } };
                for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch {} }
                return out; }, [still, chain]).catch(() => ({})) : {};
              const R = report.menuTakes ||= { shut: 0, forced: 0, said: 0 }; R.shut += shut.length; R.forced += shut.length - still.length; R.said += Object.keys(said).length;
              Object.assign(after, said);
              for (const nodeId of ids) await actCdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
              for (const k of shut) if (after[k] && after[k] !== 'none') { const l = ((dd[k] ||= {})[''] ||= []).filter(([n]) => n !== 'pointer-events'); l.push(['pointer-events', after[k]]); dd[k][''] = l; }
            }
          }
        }
        // A value the plugin hands the part through a custom property it writes on it (a menu panel as tall as the
        // menu showing: "--radix-navigation-menu-viewport-height: 530px") is written as that property, not as the
        // number: three menus sharing one panel each left a rule under the same state with their own height, the
        // last one won, and every menu opened cut off at the shortest one's height (ramp.com, 2026-12-13). Our
        // script puts the property back on the part as it replays the act, so the rule then reads the right one.
        const cv = await page.evaluate((i) => { const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || { ch: {} }, out = {};
          for (const id in d.ch) { const s = d.ch[id].s; if (!s) continue; const pz = document.querySelector(`[data-pv-at="${id}"]`)?.getAttribute('data-pz'); if (!pz) continue;
            for (const n in s) if (n.indexOf('--') === 0 && s[n] && typeof s[n][1] === 'string' && /^-?[\d.]+(px|%|em|rem|vh|vw|s|ms|deg)$/.test(s[n][1].trim()) && parseFloat(s[n][1]) !== 0) (out[pz] ||= {})[s[n][1].trim()] = (out[pz][s[n][1].trim()] === undefined ? n : null); }
          return out; }, i).catch(() => ({}));
        for (const k in cv) if (dd[k]) for (const ps in dd[k]) dd[k][ps] = dd[k][ps].map(([pk, pv, im]) => (typeof pv === 'string' && cv[k][pv.trim()] ? [pk, `var(${cv[k][pv.trim()]})`, im] : [pk, pv, im]));
        // A menu "as tall as the window less the header's foot" keeps that by its setting (build.mjs actsWindowTall), but
        // the foot was measured while an announcement bar we leave out stood over the header, and the menu ended short
        // of the window's by the bar's height, the page showing under it. Where it ends short by just what a setting
        // written with it is too large by, it reaches the foot. A theme that reckons the window's height itself
        // ("var(--vh) * 100 - var(--header-bottom-position)", Tote Label, 2026-12-28) leaves a sum of
        // numbers ("8.44px * 100 - 106px"): its first part is this window, so it is written as any window's. Other platforms. PRESERVE_OFF=actsWindowTall
        if (otherPlatform() && !ruleOff('actsWindowTall')) {
          const TALL = /^calc\(100dvh - \(?([\d.]+)px\)?\)$/, OWN = /^calc\(\(?(?:([\d.]+)px ?\* ?100|100 ?\* ?([\d.]+)px|([\d.]+)px)\)? - \(?([\d.]+)px\)?\)$/;
          const lessThan = ([pk, pv0], pv = String(pv0).replace(/var\(--[\w-]+, ([^()]+)\)/g, '$1')) => (pk !== 'height' ? null : TALL.test(pv) ? +TALL.exec(pv)[1] : ((m) => (m && Math.abs((m[1] ?? m[2] ? 100 * (m[1] ?? m[2]) : +m[3]) - H) <= 1 ? +m[4] : null))(OWN.exec(pv)));
          const cand = Object.keys(dd).flatMap((k) => (dd[k][''] || []).filter((x) => lessThan(x) !== null).map((x) => [k, lessThan(x), !TALL.test(x[1])]));
          const less = cand.length ? await page.evaluate(([i, cand]) => {
            const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || { ch: {} }, out = {};
            const px = Object.values(d.ch).flatMap((c) => Object.entries(c.s || {})).filter(([n, v]) => n.startsWith('--') && /^[\d.]+px$/.test(String(v[1]).trim())).map(([, v]) => parseFloat(v[1]));
            for (const [k, was, own] of cand) { const e = document.querySelector(`[data-pz="${k}"]`); if (!e) continue; const top = e.getBoundingClientRect().top + scrollY, gap = was - top;
              if (gap > (own ? -1 : 1) && gap <= 160 && (gap <= 1 || px.some((x) => Math.abs(x - was) <= 2))) out[k] = Math.round(100 * top) / 100; }
            return out; }, [i, cand]).catch(() => ({})) : {};
          // The same written straight onto the menu as a number ("max-height: 743px", the window less the header's foot):
          // the script puts it back as it was on the phone recorded. Where that number is all that keeps a wide pinned
          // part from the window's foot, or it ends exactly there, it is written as the window less the part's own top
          // (Grundig's phone menu, 2026-12-28).
          const own = await page.evaluate((i) => {
            const d = JSON.parse(document.getElementById('preserve-acts-data').textContent)[i] || { ch: {} }, out = {}, H = innerHeight;
            for (const id in d.ch) for (const n of ['max-height', 'height']) {
              const v = d.ch[id].s?.[n], e = v && document.querySelector(`[data-pv-at="${id}"]`), m = /^([\d.]+)px$/.exec(String(v?.[1] || '').trim()); if (!e || !m || +m[1] < H * 0.6) continue;
              let held = false; for (let a = e; a && a !== document.body; a = a.parentElement) if (/fixed|sticky/.test(getComputedStyle(a).position)) held = true;
              const b = e.getBoundingClientRect(), gap = H - b.top - +m[1]; if (!held || b.width < innerWidth * 0.8 || b.top < -1 || gap < -1 || gap > 160) continue;
              if (gap > 1) { if (n === 'height') continue; const was = e.style.maxHeight; e.style.setProperty('max-height', 'none', 'important'); const free = e.getBoundingClientRect().height; e.style.setProperty('max-height', was); if (free < H - b.top - 1) continue; }
              (out[id] ||= {})[n] = b.top > 0.5 ? `calc(100dvh - ${Math.round(100 * b.top) / 100}px)` : '100dvh';
            }
            // And a setting a sealed part's own piece is measured by ("100dvh - var(--menu-offset-top)", Mackage), taken
            // while the announcement bar stood over the header: where the piece ends short by just that, the setting is the piece's top.
            for (const id in d.ch) { const e = document.querySelector(`[data-pv-at="${id}"]`); if (!e || !e.shadowRoot) continue;
              for (const n in d.ch[id].s || {}) { const m = n.startsWith('--') && /^([\d.]+)px$/.exec(String(d.ch[id].s[n][1] || '').trim()); if (!m) continue;
                for (const x of e.shadowRoot.querySelectorAll('*')) { const b = x.getBoundingClientRect(), gap = +m[1] - b.top; if (b.height > H * 0.5 && Math.abs(b.height - (H - +m[1])) <= 1.5 && gap > 1 && gap <= 160 && b.top >= -1) { (out[id] ||= {})[n] = `${Math.round(100 * Math.max(0, b.top)) / 100}px`; break; } } } }
            return out; }, i).catch(() => ({}));
          if (Object.keys(own).length) actTall[i] = own;
          for (const k in less) dd[k][''] = dd[k][''].map(([pk, pv, im]) => (lessThan([pk, pv]) !== null ? [pk, `calc(100dvh - ${less[k]}px)`, im] : [pk, pv, im]));
        }
        // And the parts inside it that read the same property: Cranks and Coffee's header carries the open menu's height
        // and each menu in it is cut to that ("clip-path: rect(0 100% var(--submenu-height) 0)"), so every menu opened
        // cut at the last one's height (Shopify, 2026-12-28). Told from a part that only happens to have that number
        // by writing another on the property and reading again. (After the menus as tall as the window, which are told by
        // their numbers.) Other platforms. PRESERVE_OFF=actVarsInside
        if (otherPlatform() && !ruleOff('actVarsInside')) for (const k in cv) for (const val in cv[k]) {
          const name = cv[k][val]; if (!name) continue;
          const has = new RegExp(`(^|[\\s,(])${val.replace(/[.\-]/g, '\\$&')}(?=$|[\\s,)])`, 'g'), cand = [];
          for (const j in dd) if (j !== k) for (const ps in dd[j]) for (const [pk, pv] of dd[j][ps]) if (typeof pv === 'string' && cand.length < 600 && (pv.match(has) || []).length === 1) cand.push([j, ps, pk]);
          if (!cand.length) continue;
          const reads = await page.evaluate(([k, name, val, cand]) => {
            const part = document.querySelector(`[data-pz="${k}"]`); if (!part) return [];
            const still = document.createElement('style'); still.textContent = '*,*::before,*::after{transition:none!important}'; document.head.append(still);
            const look = () => cand.map(([j, ps, pk]) => { const e = part.querySelector(`[data-pz="${j}"]`); return e ? getComputedStyle(e, ps || null).getPropertyValue(pk) : null; });
            const was = [part.style.getPropertyValue(name), part.style.getPropertyPriority(name)], u = /[a-z%]+$/.exec(val)[0], other = `${Math.round((parseFloat(val) * 0.5 + 3) * 100) / 100}${u}`;
            const a = look(); part.style.setProperty(name, other); const b = look(); part.style.setProperty(name, ...was); still.remove();
            return cand.map((_, n) => a[n] !== null && a[n] !== b[n]);
          }, [k, name, val, cand]).catch(() => []);
          cand.forEach(([j, ps, pk], n) => { if (reads[n]) dd[j][ps] = dd[j][ps].map((x) => (x[0] === pk ? [pk, x[1].replace(has, `$1var(${name})`), x[2]] : x)); });
        }
        // A level can take away or change a mark the menu it opens inside had put on (Augustink's menu carries
        // data-tab-index="-1" until one of its rows is pressed): asked for by the menu's own rules, those let go and the
        // whole menu went as the level opened (Shopify working set, 2026-12-28). A mark that a level inside changes is
        // not asked for, as long as another one is left to tell the open menu by. PRESERVE_OFF=levelMarks
        if (!ruleOff('levelMarks')) {
          const loose = await page.evaluate((i) => {
            const D = JSON.parse(document.getElementById('preserve-acts-data').textContent), out = {}, ids = new Set([D[i].id]); if (!D[i].id) return out;
            for (let n = -1; n !== ids.size;) { n = ids.size; for (const d of D) if (d.k === 'n' && ids.has(d.in)) ids.add(d.id); }
            for (const d of D) if (d.k === 'n' && d !== D[i] && ids.has(d.id)) for (const id in d.ch) {
              const pz = document.querySelector(`[data-pv-at="${id}"]`)?.getAttribute('data-pz'); if (!pz) continue;
              const o = (out[pz] ||= { a: [], c: [] }); o.a.push(...Object.keys(d.ch[id].a || {})); if (d.ch[id].c) o.c.push(...d.ch[id].c[0], ...d.ch[id].c[1]);
            }
            return out;
          }, i);
          for (const k in loose) if (ch[k]) {
            const less = {}, words = (v) => (v || '').split(/\s+/).filter((x) => x && !loose[k].c.includes(x)).join(' ');
            for (const at in ch[k]) if (at === 'class') { const c = ch[k][at].map(words); if (c[0].split(' ').sort().join(' ') !== c[1].split(' ').sort().join(' ')) less[at] = c; } else if (!loose[k].a.includes(at)) less[at] = ch[k][at];
            if (Object.keys(less).length) asked[k] = less; else (levelDecls[i] ||= { by: new Set(), dd: null }).by.add(+k);
          }
          // Where it was the only mark of its part, and the menu has put a lasting one on another part (Burnside: the
          // page's body says "modal-active" as long as the menu is open, the header's data-tab-index goes at the first
          // press inside), the menu is told by those alone. Its dark back, search box and links went as a row opened
          // (held-back stores, 2026-12-30). Other platforms. PRESERVE_OFF=levelMarksElsewhere
          if (!over.length && otherPlatform() && !ruleOff('levelMarksElsewhere')) {
            const only = Object.keys(asked).filter((k) => levelDecls[i]?.by.has(+k)), lasting = Object.keys(asked).some((k) => !only.includes(k) && T.get(+k));
            if (only.length && lasting) { for (const k of only) delete asked[k]; report.levelMarksElsewhere = (report.levelMarksElsewhere || 0) + only.length; }
          }
        }
        // Nor a mark a level puts back as it stands with the whole menu shut: asked for alone, the level's look came on
        // with the menu itself. Dorina's second list goes from current="true" to "false" as the third one opens, as it
        // also is at rest, and the phone menu opened with its first list two places off to the left (Shopify working
        // set, 2026-12-29). As long as another mark is left. PRESERVE_OFF=levelRestMarks
        if (over.length && !ruleOff('levelRestMarks')) {
          const rest = await page.evaluate((i) => {
            const D = JSON.parse(document.getElementById('preserve-acts-data').textContent), out = {}, seen = new Set(); let d = D[i];
            for (const id in d.ch) { const pz = document.querySelector(`[data-pv-at="${id}"]`)?.getAttribute('data-pz'); if (pz) out[pz] = { id }; }
            for (; d.in && !seen.has(d.in); ) { seen.add(d.in); const up = D.find((x) => x.id === d.in); if (!up) break; d = up;
              for (const pz in out) { const c = d.ch[out[pz].id]; if (c) for (const at in c.a || {}) (out[pz].a ||= {})[at] = c.a[at][0]; } }
            return out;
          }, i).catch(() => ({}));
          const next = {};
          for (const k in asked) { const r = rest[k]?.a || {}, less = {}; for (const at in asked[k]) if (at === 'class' || !(at in r) || r[at] !== asked[k][at][1]) less[at] = asked[k][at]; if (Object.keys(less).length) next[k] = less; }
          if (Object.keys(next).length) { for (const k in asked) if (!next[k]) delete asked[k]; else asked[k] = next[k]; }
        }
        // Where that mark was the only one, the look it held is the inner level's to carry on: Dorina's second list, in
        // which the third one stands, is drawn while its current="true" and went as the third one opened (Shopify
        // working set, 2026-12-29). PRESERVE_OFF=levelCarries
        if (over.length > 1 && !ruleOff('levelCarries')) for (const j of over) {
          const o = levelDecls[j]; if (!o?.dd) continue; const by = [...o.by].filter((k) => ch[k]); if (!by.length) continue;
          for (const e in o.dd) {
            const t = T.get(+e); if (!t || !(t.up.some((x) => by.includes(x)) || t.sib.some((l) => l.some((x) => by.includes(x))))) continue;
            for (const ps in o.dd[e]) { const to = ((dd[e] ||= {})[ps] ||= []), has = new Set(to.map((x) => x[0])); for (const x of o.dd[e][ps]) if (!has.has(x[0])) to.push([...x]); }
          }
        }
        if (levelDecls[i]) levelDecls[i].dd = JSON.parse(JSON.stringify(dd));
        if (Object.keys(ch).length) {
          const r0 = stateRules.length; if (actLog) actLog.n = over.length ? null : i; if (levLog) levLog.lv = over.length ? { act: i, over: over.join(), deep: over.length } : null; addState(`act-${i}`, dd, asked, '', over.length ? levelSel(over.length) : stateSel0);
          // A state our stylesheet can't draw is left out of the Preserve (the click or hover then does nothing, as
          // without the recorder) rather than shown half drawn.
          if (report.states[`act-${i}`].orphans) { stateRules.length = r0; dropActs.add(i); for (const l of [actLog, levLog]) if (l) while (l.length && l[l.length - 1].at >= r0) l.pop(); }
          else { if (!over.length) actCh[i] = asked; else levCh[i] = { ch: asked, over: over.join() }; rules += report.states[`act-${i}`].rules; shown++; }
          delete report.states[`act-${i}`];
        }
        await page.evaluate((i) => window.__pvAct(i, 0), i); await revert(ch);
        if (over.length) { for (const j of [...over].reverse()) await page.evaluate((j) => window.__pvAct(j, 0), j); await revert(overCh); }
        if (wordsBack) await page.evaluate(() => { for (const [e, t] of window.__pvWords0) if (!e.childElementCount && e.textContent !== t) e.textContent = t; });
      }
      // A mark two states share does not tell them apart. Tenn Travel's one panel serves its search bar, menu and cart:
      // search and menu both hide the search box ("hidden"), the nearest changed part to the panel, so the search
      // bar's place was keyed on that and the menu opened 30 px off (Shopify, 2026-12-27). Where another state sets the
      // same mark and the part looks different in it, the rule is keyed on a mark further up that the other does not
      // set, if there is one. Other platforms. PRESERVE_OFF=actsOwnMark
      const names = (v) => new Set((v || '').split(/\s+/).filter(Boolean));
      const covers = (o, m) => !!o && Object.entries(m).every(([a, [ov, nv]]) => { if (!o[a]) return false; if (a !== 'class') return o[a][1] === nv;
          const was = names(ov), now = names(nv), there = names(o[a][1]); return [...now].every((x) => was.has(x) || there.has(x)) && [...was].every((x) => now.has(x) || !there.has(x)); });
      if (actLog) {
        const look = new Map(actLog.map((e) => [`${e.act}|${e.i}|${e.ps}`, e.text])), all = Object.keys(actCh); let n = 0;
        for (const e of actLog) {
          const mine = actCh[e.act], rivals = all.filter((j) => +j !== e.act && covers(actCh[j][e.mark], mine[e.mark]) && look.get(`${j}|${e.i}|${e.ps}`) !== e.text); if (!rivals.length) continue;
          const own = (x) => mine[x] && !rivals.some((j) => covers(actCh[j][x], mine[x])), t = T.get(+e.i); let sel = null;
          for (let k = 0; k < t.up.length && !sel; k++) {
            const a = t.up[k], tail = a === +e.i ? '' : ` .u${e.i}`;
            if (own(a)) { sel = stateSel0(a, mine[a]) + tail; unique.add(a); }
            else { const s = t.sib[k].find(own); if (s !== undefined) { sel = stateSel0(s, mine[s]) + ` ~ .u${a}` + tail; unique.add(s); unique.add(a); } }
          }
          // (Or one that stands anywhere else on the page: Almada's shade gets the same class from its menu and its cart, and a
          // rule of the site's, "no shade while the menu is open", asks for the menu, which comes later in the page. Drawn for
          // the cart, the shade lay over the open menu and took every press; Shopify, 2026-12-30. PRESERVE_OFF=actsMarkElsewhere)
          if (!sel && !ruleOff('actsMarkElsewhere')) {
            let best = null;
            for (const x in mine) { const tx = T.get(+x); if (!tx || !own(x)) continue; const ups = new Set(tx.up), k = t.up.findIndex((a) => ups.has(a)); if (k >= 0 && (!best || k < best.k)) best = { k, x: +x }; }
            if (best) { const a = t.up[best.k]; sel = `.u${a}:has(${stateSel0(best.x, mine[best.x])})${a === +e.i ? '' : ` .u${e.i}`}`; unique.add(a); unique.add(best.x); }
          }
          if (sel) { stateRules[e.at] = `${sel}${e.ps}{${e.text}}`; n++; }
        }
        if (n) report.actsOwnMark = n; actLog = null;
      }
      // The same between the rows of one menu. Kidznbaby's list says that one of its rows is open ("ul-toggle") and the
      // row says that it is the one ("mtoggle"): "the other rows are hidden", keyed on the list alone, hid the open one
      // too, and every row opened an empty level (Shopify working set, 2026-12-29). The rule then also asks for a mark
      // the other rows do not set, wherever it stands. PRESERVE_OFF=levelsOwnMark
      if (levLog) {
        const look = new Map(levLog.map((e) => [`${e.act}|${e.i}|${e.ps}`, e.text])), all = Object.keys(levCh); let n = 0; levLog.lv = null;
        for (const e of levLog) {
          const mine = levCh[e.act]?.ch; if (!mine?.[e.mark]) continue;
          const rivals = all.filter((j) => +j !== e.act && levCh[j].over === e.over && covers(levCh[j].ch[e.mark], mine[e.mark]) && look.get(`${j}|${e.i}|${e.ps}`) !== e.text); if (!rivals.length) continue;
          const t = T.get(+e.i); let best = null;
          for (const x in mine) { const tx = T.get(+x); if (!tx || rivals.some((j) => covers(levCh[j].ch[x], mine[x]))) continue;
            const ups = new Set(tx.up), k = t.up.findIndex((a) => ups.has(a)); if (k >= 0 && (!best || k < best.k)) best = { k, x: +x }; }
          if (!best) continue;
          const a = t.up[best.k], own = levelSel(e.deep)(best.x, mine[best.x]), tail = a === +e.i ? '' : ` .u${e.i}`;
          stateRules[e.at] = `${a === best.x ? own : `.u${a}:has(${own})`}${tail}${e.ps}{${e.text}}`; unique.add(a); unique.add(best.x); n++;
        }
        if (n) report.levelsOwnMark = n; levLog = null;
      }
      report.states.acts = { states: nActs, shown, rules, dropped: dropActs.size };
    }

    // Fold-out rows the browser itself opens (<details>), where no press of ours was kept for them: a row inside a menu
    // that is shut, or one past the presses we record. Pressed in the copy such a row opened, and our stylesheet had
    // only its shut look: the arrow of Guests on Earth's "Learn" stayed as it was, and MTR Studio's "Works" neither
    // turned its arrow nor went bold (Shopify working set, 2026-12-28). All are shown open at once and what that does to
    // the row itself is written on its "open"; of what it opens only what shows or hides it, never a size. Other
    // platforms. PRESERVE_OFF=foldsOpen
    if (otherPlatform() && !ruleOff('foldsOpen')) {
      const folds = await page.evaluate(() => {
        let acts = []; try { acts = JSON.parse(document.getElementById('preserve-acts-data').textContent); } catch {}
        const ours = new Set(); for (const d of acts) for (const id in d.ch) if (d.ch[id].a && 'open' in d.ch[id].a) ours.add(id);
        const out = {}; for (const e of document.querySelectorAll('details[data-pz]')) {
          const s = e.querySelector(':scope > summary[data-pz]'); if (!s || e.open || e.hasAttribute('name') || ours.has(e.getAttribute('data-pv-at'))) continue;
          out[e.getAttribute('data-pz')] = [s, ...s.querySelectorAll('[data-pz]')].map((x) => x.getAttribute('data-pz'));
        } return out;
      });
      if (Object.keys(folds).length) {
        const set = (on) => page.evaluate(([ks, on]) => { for (const k of ks) document.querySelector(`[data-pz="${k}"]`).toggleAttribute('open', on); }, [Object.keys(folds), on]);
        await set(true); await sleep(60); const d = diffAll(rest, await capture()); await set(false);
        const row = new Set(Object.values(folds).flat()), SHOWS = /^(opacity|visibility|transform|translate|scale|clip-path|pointer-events)$/, dd = {};
        for (const i in d) {
          if (folds[i] || row.has(i)) { dd[i] = d[i]; continue; }
          if (!T.get(+i)?.up.some((a) => a !== +i && folds[a])) continue;
          for (const ps in d[i]) { const l = d[i][ps].filter(([pk]) => SHOWS.test(pk)); if (l.length) (dd[i] ||= {})[ps] = l; }
        }
        addState('folds', dd, Object.fromEntries(Object.keys(folds).map((k) => [k, { open: [null, ''] }])));
      }
    }

    // Class names the owner's own code switches (its scripts stay in the copy and keep doing it): each element that
    // carries one, and the elements of the same kind beside it, shown with it switched, and the look written as rules
    // keyed on that class. Our stylesheet otherwise kept only the look at rest, so Breathpod's phone pictures and the
    // dots under them stayed on the first one while the owner's code moved "active" along (Jeremy's review, 2026-11-30).
    let realSwipers = [];
    const ownerCls = await page.evaluate((LATER) => {
      const s = new Set();
      for (const sc of document.querySelectorAll('script[data-pv-owner]')) for (const m of sc.textContent.matchAll(/classList\s*\.\s*(?:add|remove|toggle)\(\s*['"]([\w-]+)['"]/g)) s.add(m[1]);
      // The same asked of jQuery (addClass('is-visible'), removeClass('in out')): names written out, one or several.
      for (const sc of document.querySelectorAll('script[data-pv-owner]')) for (const m of sc.textContent.matchAll(/\.\s*(?:add|remove|toggle)Class\(\s*['"]([\w\s-]+)['"]/g)) for (const c of m[1].split(/\s+/)) if (c) s.add(c);
      // A name the code keeps in a variable (var HOVER_CLASS = "card-on"; ... classList.add(HOVER_CLASS)): the cards an
      // owner's script lights under the pointer went on being lit in the copy and looked no different (60-site test,
      // 2026-12-29). PRESERVE_OFF=ownerNamesLater
      if (LATER) for (const sc of document.querySelectorAll('script[data-pv-owner]')) for (const m of sc.textContent.matchAll(/(?:classList\s*\.\s*(?:add|remove|toggle)|\.\s*(?:add|remove|toggle)Class)\(\s*([A-Za-z_$][\w$]*)\s*[,)]/g)) {
        const at = new RegExp('(?:^|[^\\w$.])' + m[1].replace(/\$/g, '\\$&') + '\\s*=\\s*[\'"]([\\w\\s-]+)[\'"]').exec(sc.textContent);
        if (at) for (const c of at[1].split(/\s+/)) if (c) s.add(c);
      }
      // A carousel the owner's kept code runs with the real Swiper (the element carries .swiper): Swiper moves its marks
      // along (the slide in view, the ones beside it, the dot that is lit) and sites style by them (Volatus's trips: the
      // slide in view full size and clear, the rest smaller and faded, the card's text shown only on the one in view).
      // Our stylesheet had only the look each slide had when it was written, with the real Swiper on a different slide
      // than the saved page marks, so every slide but one wore the wrong look (Webflow round 1, 2026-12-10). The
      // carousels are named for the rewrite below, which tells our stand-in to leave the looks to these rules.
      const real = [...document.querySelectorAll('[data-pv-swiper]')].filter((e) => e.swiper);
      const sw = real.length ? ['swiper-slide-active', 'swiper-pagination-bullet-active', 'swiper-slide-next', 'swiper-slide-prev'].filter((c) => real.some((e) => (e.parentElement || e).querySelector('.' + c))) : [];
      return { cls: [...sw, ...[...s].filter((c) => !sw.includes(c)).slice(0, 12)], real: sw.length ? real.map((e) => e.getAttribute('data-pv-swiper')) : [] };
    }, !ruleOff('ownerNamesLater')).then((r) => { realSwipers = r.real; return r.cls; });
    if (ownerCls.length) {
      let rules = 0, tried = 0;
      for (const C of ownerCls) {
        const cand = await page.evaluate(([C, NO_PLAIN_KIND, TWINS_DEEP, LATER]) => {
          const out = new Set();
          // A name nothing carries while the page rests (it comes with the pointer, or with a press): the parts the
          // site's own stylesheets say it changes, found by those rules with the name taken out.
          if (LATER && !document.querySelector('.' + CSS.escape(C))) {
            const name = new RegExp('\\.' + C + '(?![\\w-])'), walk = (rs) => { for (const r of rs) {
              if (r.cssRules && r.cssRules.length) walk(r.cssRules);
              if (!r.selectorText || !name.test(r.selectorText)) continue;
              for (const one of r.selectorText.split(/,(?![^(]*\))/)) {
                const m = name.exec(one); if (!m) continue;
                // (Up to the end of the part that would carry the name; what is inside it or after it is its doing.)
                const rest = one.slice(m.index + m[0].length), end = rest.search(/[\s>+~]/), own = (one.slice(0, m.index) + (end < 0 ? rest : rest.slice(0, end))).replace(/::?(before|after|hover|focus(-\w+)?|active)\b/g, '').trim();
                if (!own || /[\s>+~]$/.test(own) || /^(\*|html|body)$/i.test(own)) continue;
                try { for (const e of document.querySelectorAll(own)) if (e.hasAttribute('data-pz') && e !== document.body) out.add(+e.getAttribute('data-pz')); } catch {}
              }
            } };
            for (const sh of document.styleSheets) try { walk(sh.cssRules); } catch {}
            return [...out].slice(0, 40);
          }
          for (const e of document.querySelectorAll('.' + CSS.escape(C))) {
            if (!e.hasAttribute('data-pz')) continue; out.add(+e.getAttribute('data-pz'));
            const kind = [...e.classList].find((x) => x !== C && !/^(z|u)[0-9a-z]+$/.test(x));
            if (kind && e.parentElement) { for (const x of e.parentElement.querySelectorAll(':scope > .' + CSS.escape(kind))) if (x.hasAttribute('data-pz')) out.add(+x.getAttribute('data-pz')); }
            // With no name of its own to tell its kind by (a row of plain <b> words of which one is "is-visible"),
            // the ones beside it are those with the same tag: each is shown with the name too, or only the one that
            // carried it when the page was saved ever gets the look that goes with it. A dozen at most.
            else if (!kind && !NO_PLAIN_KIND && e.parentElement) { let n = 0; for (const x of e.parentElement.children) if (x !== e && x.tagName === e.tagName && x.hasAttribute('data-pz') && n++ < 12) out.add(+x.getAttribute('data-pz')); }
            // The same part of the boxes beside its own: a row of tabs is often a list whose items each wrap one plain
            // link (list > item > paragraph > link), so the links are not side by side and carry no class of their own.
            // Only the tab lit when the page was saved, and one the recorder happened to press, got the lit look; the
            // others changed the list below them and stayed plain (a designer's resources tabs, spot check 4,
            // 2026-12-19). Up to three boxes up, the first level that has boxes of the same kind beside it.
            const path = [];
            for (let b = e, up = 0; b.parentElement && up < 3; b = b.parentElement, up++) {
              path.unshift(b.tagName.toLowerCase() + (b === e && kind ? '.' + CSS.escape(kind) : ''));
              if (up === 0) continue;
              const p = b.parentElement, twins = [...p.children].filter((x) => x !== b && x.tagName === b.tagName);
              if (!twins.length) continue;
              const sel = ':scope > ' + path.slice(1).join(' > ');
              let n = 0; for (const t of twins) { const xs = t.querySelectorAll(sel); if (xs.length !== 1) continue; if (xs[0].hasAttribute('data-pz')) { out.add(+xs[0].getAttribute('data-pz')); n++; } }
              if (n) break;
            }
            // And further up, by place: a list of courses keeps each trigger link four boxes inside its item (item >
            // content > excerpt > paragraph > link) with another link in the paragraph beside it. The look above
            // stopped at that neighbour, so only the course lit when the page was saved had its look written, and
            // the section's background colour, which the site's stylesheet sets by the lit link, never changed in
            // the copy when another course was pressed (Jeremy's review of spot check 4, 2026-12-24, gap row 288).
            // Up to six boxes up, the part in the same place (the nth of its tag at each step) of each box of the
            // same tag beside its own, until a level gives two or more. PRESERVE_OFF=ownerTwinsDeep
            if (TWINS_DEEP) {
              const nth = (x) => { let k = 1; for (let y = x.previousElementSibling; y; y = y.previousElementSibling) if (y.tagName === x.tagName) k++; return x.tagName.toLowerCase() + ':nth-of-type(' + k + ')'; };
              const place = [];
              for (let b = e, up = 0; b.parentElement && b !== document.body && up < 6; b = b.parentElement, up++) {
                place.unshift(nth(b));
                if (up === 0) continue;
                const twins = [...b.parentElement.children].filter((x) => x !== b && x.tagName === b.tagName);
                if (twins.length < 2) continue;
                const sel = ':scope > ' + place.slice(1).join(' > ');
                let n = 0; for (const t of twins.slice(0, 16)) { const x = t.querySelector(sel); if (x && x.tagName === e.tagName && x.hasAttribute('data-pz') && !x.classList.contains(C)) { out.add(+x.getAttribute('data-pz')); n++; } }
                if (n >= 2) break;
              }
            }
          }
          return [...out].slice(0, 40);
        }, [C, ruleOff('plainKind'), !ruleOff('ownerTwinsDeep'), !ruleOff('ownerNamesLater')]);
        for (const E of cand) {
          if (tried++ >= 120) break;
          await startObs(); await page.evaluate(([E, C]) => document.querySelector(`[data-pz="${E}"]`).classList.toggle(C), [E, C]); await sleep(60);
          const ch = await endObs();
          if (Object.keys(ch).length) { addState(`owner-${C}-${E}`, diffAll(rest, await capture()), ch); rules += report.states[`owner-${C}-${E}`].rules; delete report.states[`owner-${C}-${E}`]; }
          await revert(ch);
        }
      }
      report.states.ownerClasses = { classes: ownerCls, tried, rules };
    }

    // A row our own slider plays (build.mjs SLIDER_SCRIPT): it moves Swiper's marks along and swaps the look of the
    // slide and the dot themselves, but a theme also styles what is inside them by those marks. LeTAO's hero shows its
    // words only on the marked slide and fills a bar inside the marked dot, so in the copy the words of the slide that
    // was up when the page was saved were the only ones ever seen, and the other bars stayed empty (2026-12-27).
    // Every slide and dot whose inside answers to such a rule is shown once with the mark and once without, and the
    // difference inside it written as rules keyed on the mark. Other platforms only. PRESERVE_OFF=slideInsides
    if (otherPlatform() && !ruleOff('slideInsides')) {
      const marks = await page.evaluate(() => {
        const M = ['swiper-slide-active', 'swiper-pagination-bullet-active'], sels = [[], []], out = [];
        const walk = (rules) => { for (const r of rules) {
          if (r.selectorText) M.forEach((m, i) => { if (r.selectorText.includes(m)) for (const x of r.selectorText.split(/,(?![^(]*\))/)) if (x.includes(m)) sels[i].push(x.trim().replace(/::?(before|after|marker|placeholder)\b/g, '') || '*'); });
          if (r.cssRules && r.cssRules.length) walk(r.cssRules);
        } };
        for (const st of document.styleSheets) { try { walk(st.cssRules); } catch {} }
        const rows = [...document.querySelectorAll('[data-pv-swiper]')].filter((e) => !e.swiper);
        const parts = [rows.flatMap((w) => { const r = w.querySelector('.swiper-wrapper,[data-pv-sw-w]'); return r ? [...r.children] : []; }), rows.flatMap((w) => [...w.querySelectorAll('.swiper-pagination-bullet')]).concat([...document.querySelectorAll('[data-pv-swiper-dot]')])];
        M.forEach((m, i) => { if (!sels[i].length) return; const seen = new Set();
          for (const e of parts[i]) { if (seen.has(e) || !e.hasAttribute('data-pz')) continue; seen.add(e);
            const inside = [...e.querySelectorAll('*')], hit = () => inside.map((x) => sels[i].map((q) => { try { return x.matches(q) ? 1 : 0; } catch { return 0; } }).join('')).join();
            const was = e.classList.contains(m), h0 = hit(); e.classList.toggle(m); const h1 = hit(); e.classList.toggle(m, was);
            if (h0 !== h1) out.push([+e.getAttribute('data-pz'), m, inside.map((x) => +x.getAttribute('data-pz')).filter(Boolean)]);
          } });
        return out;
      });
      let rules = 0;
      for (const [E, m, inside] of marks.slice(0, 60)) {
        await startObs(); await page.evaluate(([E, m]) => document.querySelector(`[data-pz="${E}"]`).classList.toggle(m), [E, m]); await sleep(30);
        const ch = await endObs();
        if (ch[E]) {
          const all = diffAll(rest, await capture()), d = {};
          for (const i of inside) if (all[i]) d[i] = all[i];
          if (Object.keys(d).length) { const name = `slide-inside-${E}`; addState(name, d, { [E]: ch[E] }); rules += report.states[name].rules; delete report.states[name]; }
        }
        await revert(ch);
      }
      if (marks.length) report.states.slideInsides = { parts: marks.length, rules };
    }

    // Video blocks a visitor clicks to watch (export-static marks them data-pv-player; player.mjs switches the
    // player's own classes): the player playing, playing with its controls faded, paused after playing, and muted.
    // None of these were on screen at capture, so their looks are recorded here (The Girls Who Gather, gap row 15).
    const nPlayers = await page.evaluate(() => document.querySelectorAll('video[data-pv-player]').length);
    if (nPlayers) {
      const PLAY = [['plyr--playing'], ['plyr--stopped', 'plyr--paused'], ['plyr__control--pressed']];
      // The faded look is recorded on top of the playing one, so its rules key on the fade alone.
      const looks = { playing: PLAY, hidden: [['plyr--hide-controls'], [], [], null, PLAY], paused: [['plyr--paused'], ['plyr--stopped'], []], muted: [['plyr--muted'], [], [], ['plyr__control--pressed']] };
      let rules = 0;
      const set = async (i, [add, remove, play, mute]) => {
        await startObs();
        await page.evaluate(([i, add, remove, play, mute]) => {
          const pl = document.querySelectorAll('video[data-pv-player]')[i].closest('.plyr'); if (!pl) return;
          add.forEach((c) => pl.classList.add(c)); remove.forEach((c) => pl.classList.remove(c));
          pl.querySelectorAll('[data-plyr="play"]').forEach((b) => play.forEach((c) => b.classList.add(c)));
          if (mute) pl.querySelectorAll('[data-plyr="mute"]').forEach((b) => mute.forEach((c) => b.classList.add(c)));
        }, [i, add, remove, play, mute]);
        await sleep(400);
        return endObs();
      };
      for (let i = 0; i < nPlayers; i++) for (const [look, l] of Object.entries(looks)) {
        const under = l[4] ? await set(i, l[4]) : null;
        const from = under ? await capture() : rest;
        const ch = await set(i, l);
        if (Object.keys(ch).length) { const name = `player-${i}-${look}`; addState(name, diffAll(from, await capture()), ch); rules += report.states[name].rules; delete report.states[name]; }
        await revert(ch); if (under) await revert(under);
      }
      report.states.players = { players: nPlayers, rules };
    }

    // Navigation that follows the scroll (build.mjs SPY_SCRIPT switches the class names the live page switched as the
    // page scrolled): the page at each point where something switched, all marked elements together as on the live
    // page, shown once and its look written as rules keyed on the whole set, which the stand-in names on the root
    // (data-pv-spys). Keyed on the whole set because the look of one dot can hang on two of them at once (the
    // navigation's colour and the dot's own "current"), which rules keyed on one changed element got wrong.
    let spyOpen = null;
    const spy = await page.evaluate(() => [...document.querySelectorAll('[data-pv-spy]')].map((e) => { try { return [e.getAttribute('data-pz'), JSON.parse(e.getAttribute('data-pv-spy'))]; } catch { return null; } }).filter(Boolean));
    if (spy.some(([E]) => E != null)) {
      let rules = 0, shown = 0;
      const at = (c, y) => { let s = c.s0; for (const b of c.b) if (b[3] <= y) s = b[2]; return s; };
      const seen = new Set([JSON.stringify(spy.map(([, c]) => at(c, -1)))]);
      const points = [...new Set(spy.flatMap(([, c]) => c.b.map((b) => b[3])))].sort((a, b) => a - b);
      // What already differs from the page at rest before any of these classes is switched: a part an earlier step
      // left in another state (a carousel's far slide, its words still waiting to fade in). Such a difference is not
      // this switch's doing and must not become its rule: the words of a testimonial slide stayed invisible for good
      // once the page had scrolled, whatever the carousel did (gap row 233).
      const drift = diffAll(rest, await capture());
      const same = (i, ps, v) => drift[i] && drift[i][ps] && JSON.stringify(drift[i][ps]) === JSON.stringify(v);
      // And the page before the names it opens with are put on (build.mjs opensWith, `o`): what slides in as it opens.
      const early = spy.some(([, c]) => c.o?.length) ? spy.map(([, c]) => at(c, -1).filter((x) => !(c.o || []).includes(x))) : null;
      for (const st of [...(early ? [early] : []), ...points.map((y) => spy.map(([, c]) => at(c, y)))]) {
        const key = JSON.stringify(st);
        if (seen.has(key)) continue; seen.add(key);
        await startObs();
        await page.evaluate(([spy, st]) => spy.forEach(([E, c], j) => { const e = E != null && document.querySelector(`[data-pz="${E}"]`); if (e) for (const on of [false, true]) for (const x of c.v) { if (st[j].includes(x) !== on) continue; const m = /^\[([\w-]+)=([\w-]*)\]$/.exec(x); if (!m) e.classList.toggle(x, on); else if (on) e.setAttribute(m[1], m[2]); else if (e.getAttribute(m[1]) === m[2]) e.removeAttribute(m[1]); } }), [spy, st]);
        await sleep(60);
        const ch = await endObs();
        if (Object.keys(ch).length) {
          await holdVars(null);
          const d = diffAll(rest, await capture());
          const key = st.map((x) => x.map(rename).join(' ')).join('|').replace(/["\\]/g, '\\$&');
          for (const i in d) { if (!T.get(+i)) continue; for (const ps in d[i]) { if (same(i, ps, d[i][ps])) continue; unique.add(+i); stateRules.push(`:where(html[data-pv-spys="${key}"]) .u${i}${ps}{${ser(d[i][ps])}}`); rules++; }   if (st === early && rules) spyOpen = st.map((x) => x.map(rename).join(' ')).join('|'); }
          shown++;
        }
        await revert(ch);
      }
      report.states.scrollSpy = { elements: spy.length, states: seen.size, shown, rules };
    }

    // Class names the root carries only while the page moves one way (capture.mjs pageDirection, data-pv-pdir): both looks,
    // at rest and at each point of the scroll above, against the same point without them, as rules keyed on the way
    // (data-pv-pd) and the point together: such a look often asks for both ("body.scroll-up.beyond-100vh").
    const pdir = await page.evaluate(() => [document.documentElement, document.body].map((e) => { try { return JSON.parse(e.getAttribute('data-pv-pdir')); } catch { return null; } }));
    if (pdir.some(Boolean)) {
      const at = (c, y) => { let s = c.s0; for (const b of c.b) if (b[3] <= y) s = b[2]; return s; };
      const points = [-1, ...new Set(spy.flatMap(([, c]) => c.b.map((b) => b[3])))].sort((a, b) => a - b), seen = new Set(); let rules = 0;
      for (const y of points) {
        const st = spy.map(([, c]) => at(c, y)), id = JSON.stringify(st); if (seen.has(id)) continue; seen.add(id);
        await startObs();
        await page.evaluate(([spy, st]) => spy.forEach(([E, c], j) => { const e = E != null && document.querySelector(`[data-pz="${E}"]`); if (e) for (const on of [false, true]) for (const x of c.v) { if (st[j].includes(x) !== on) continue; const m = /^\[([\w-]+)=([\w-]*)\]$/.exec(x); if (!m) e.classList.toggle(x, on); else if (on) e.setAttribute(m[1], m[2]); else if (e.getAttribute(m[1]) === m[2]) e.removeAttribute(m[1]); } }), [spy, st]);
        await sleep(60); const base = await endObs(), from = await capture();
        const key = st.map((x) => x.map(rename).join(' ')).join('|').replace(/["\\]/g, '\\$&'), pre = spy.length ? `[data-pv-spys="${key}"]` : '';
        for (const way of ['u', 'd']) {
          await startObs();
          await page.evaluate(([pdir, way]) => [document.documentElement, document.body].forEach((e, i) => { const c = pdir[i]; if (!c) return; e.classList.remove(...c.u, ...c.d); e.classList.add(...c[way]); }), [pdir, way]);
          await sleep(60); const ch = await endObs();
          if (Object.keys(ch).length) { const d = diffAll(from, await capture());
            // A bar that fades away whole on the way down lets presses through while it is away: the store's script says so
            // on the part itself ("pointer-events: none"), which is no class of the root's, and the copy's unseen bar went on
            // taking the taps meant for the page under it (Little Cup, 2026-12-28). Other platforms. PRESERVE_OFF=goneLetsThrough
            if (otherPlatform() && !ruleOff('goneLetsThrough')) for (const i in d) { const l = d[i]['']; if (l && l.some(([k, v]) => k === 'opacity' && +v === 0) && !l.some(([k]) => k === 'pointer-events')) l.push(['pointer-events', 'none']); }
            for (const i in d) { if (!T.get(+i)) continue; for (const ps in d[i]) { unique.add(+i); stateRules.push(`:where(html${pre}[data-pv-pd="${way}"]) .u${i}${ps}{${ser(d[i][ps])}}`); rules++; } } }
          await revert(ch);
        }
        await revert(base);
      }
      report.states.pageDirection = { points: seen.size, rules };
    }

    // A class on the root that the site switched on a timer (capture.mjs classCycles, data-pv-tcyc; build.mjs
    // TCYC_SCRIPT switches it again and names the stop on the root, data-pv-tcs): the page at each stop other than
    // the one it was saved on, its look written as rules keyed on that stop.
    const tcyc = await page.evaluate(() => { const e = document.querySelector('html[data-pv-tcyc], body[data-pv-tcyc]'); try { return e ? JSON.parse(e.getAttribute('data-pv-tcyc')) : null; } catch { return null; } });
    if (tcyc && Array.isArray(tcyc.seq) && Array.isArray(tcyc.v)) {
      let rules = 0, shown = 0;
      const put = (on) => page.evaluate(([v, on]) => { const e = document.querySelector('html[data-pv-tcyc], body[data-pv-tcyc]'); for (const x of v) e.classList.toggle(x, on.includes(x)); }, [tcyc.v, on]);
      const now = await page.evaluate((v) => { const e = document.querySelector('html[data-pv-tcyc], body[data-pv-tcyc]'); return v.filter((x) => e.classList.contains(x)); }, tcyc.v);
      const drift = diffAll(rest, await capture());
      const same = (i, ps, v) => drift[i] && drift[i][ps] && JSON.stringify(drift[i][ps]) === JSON.stringify(v);
      for (let k = 0; k < tcyc.seq.length; k++) {
        if (JSON.stringify([...tcyc.seq[k]].sort()) === JSON.stringify([...now].sort())) continue;
        await startObs(); await put(tcyc.seq[k]); await sleep(60);
        const ch = await endObs();
        if (Object.keys(ch).length) {
          const d = diffAll(rest, await capture());
          for (const i in d) { if (!T.get(+i)) continue; for (const ps in d[i]) { if (same(i, ps, d[i][ps])) continue; unique.add(+i); stateRules.push(`:where(html[data-pv-tcs="${+tcyc.id || 0}:${k}"]) .u${i}${ps}{${ser(d[i][ps])}}`); rules++; } }
          shown++;
        }
        await revert(ch);
      }
      await put(now);
      report.states.classCycle = { stops: tcyc.seq.length, shown, rules };
    }

    // The same round on parts inside the page (timed-parts.mjs, data-pv-tp; its player names the stop on the root,
    // data-pv-tps): the page at each stop other than the saved one, with that stop's class names and words on every
    // marked part, its look written as rules keyed on that stop.
    const tparts = ruleOff('timedParts') ? null : await page.evaluate(() => { try { return JSON.parse(document.documentElement.getAttribute('data-pv-tparts')); } catch { return null; } });
    // (A page with more than one round, tparts.more: each round's parts carry its number, g, and its stop is named on
    // an attribute of its own, data-pv-tps1 and so on; each is gone through with the others at their saved stops.)
    if (tparts && tparts.n > 1) {
      let rules = 0, shown = 0; const rounds = [tparts, ...(Array.isArray(tparts.more) ? tparts.more : [])].filter((r) => r && r.n > 1);
      const put = (k, g) => page.evaluate(([k, g]) => { for (const e of document.querySelectorAll('[data-pv-tp]')) { try { const p = JSON.parse(e.getAttribute('data-pv-tp')); if (!p.s || !p.s[k] || (p.g | 0) !== g) continue;
        for (const x of p.v || []) e.classList.toggle(x, p.s[k].includes(x)); if (p.t && typeof p.t[k] === 'string' && !e.children.length && e.textContent !== p.t[k]) e.textContent = p.t[k]; } catch {} } }, [k, g]);
      const drift = diffAll(rest, await capture());
      const same = (i, ps, v) => drift[i] && drift[i][ps] && JSON.stringify(drift[i][ps]) === JSON.stringify(v);
      for (let g = 0; g < rounds.length; g++) {
        const r = rounds[g], cur = ((r.cur | 0) % r.n + r.n) % r.n;
        for (let k = 0; k < r.n; k++) {
          if (k === cur) continue;
          await startObs(); await put(k, g); await sleep(60);
          const ch = await endObs();
          const d = diffAll(rest, await capture()); let any = false;
          for (const i in d) { if (!T.get(+i)) continue; for (const ps in d[i]) { if (same(i, ps, d[i][ps])) continue; unique.add(+i); stateRules.push(`:where(html[data-pv-tps${g || ''}="${k}"]) .u${i}${ps}{${ser(d[i][ps])}}`); rules++; any = true; } }
          if (any) shown++;
          await revert(ch);
        }
        await put(cur, g);
      }
      report.states.timedParts = { stops: tparts.n, shown, rules, ...(rounds.length > 1 ? { rounds: rounds.length } : {}) };
    }

    // Hover: each element a :hover rule can apply to, hovered in turn (it and its ancestors match :hover).
    const targets = await page.evaluate(() => window.__oc.hoverTargets(400));
    const cdp = await ctx.newCDPSession(page); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    let hoverRules = 0;
    // Dots beside each other, one of them marked as the current one ("swiper-pagination-bullet-active"): what the pointer does
    // to that one is the mark's, which moves on with the slideshow. Tied to the element, the faint ring round Robags' current
    // dot came on the first dot only, current or not (Shopify working set, 2027-01-01). Other platforms. PRESERVE_OFF=hoverOfMark
    const marked = otherPlatform() && !ruleOff('hoverOfMark') ? await page.evaluate((list) => { const on = new Set(list), out = [], seen = new Set();
      for (const e of document.querySelectorAll('[data-pz]')) { const up = e.parentElement; if (!on.has(+e.dataset.pz) || !up || seen.has(up)) continue; seen.add(up);
        const l = [...up.children].filter((x) => x.localName === e.localName && on.has(+x.dataset.pz)); if (l.length < 2 || l.some((x) => x.textContent.trim().length > 3)) continue;
        const marks = [...new Set(l.flatMap((x) => [...x.classList]))].filter((c) => /(^|[-_])(active|selected|current)$/i.test(c) && l.filter((x) => x.classList.contains(c)).length === 1);
        if (marks.length === 1) out.push({ mark: marks[0], lit: +l.find((x) => x.classList.contains(marks[0])).dataset.pz, l: l.map((x) => +x.dataset.pz) }); }
      return out; }, targets.list) : [], dotHover = new Map();
    for (const t of targets.list) {
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-pz="${t}"]` });
      if (!nodeId) continue;
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
      const r = await page.evaluate((t) => window.__oc.captureHover(t), t);
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
      const d = diffAll(rest, r);
      for (const i in d) {
        const ti = T.get(+i); if (!ti) continue;
        let rel = null;
        if (+i === t) rel = `.u${t}:hover`;
        else if (ti.up.includes(t)) rel = `.u${t}:hover .u${i}`;
        else { const k = ti.up.findIndex((a, k) => ti.sib[k].includes(t)); if (k >= 0) rel = `.u${t}:hover ~ ` + (ti.up[k] === +i ? `.u${i}` : `.u${ti.up[k]} .u${i}`), unique.add(ti.up[k]); }
        if (!rel) continue;
        unique.add(t); unique.add(+i);
        if (+i === t && marked.some((g) => g.l.includes(t))) { dotHover.set(t, d[i]); continue; }
        for (const ps in d[i]) { stateRules.push(`${rel}${ps}{${ser(d[i][ps])}}`); hoverRules++; }
      }
    }
    for (const g of marked) {
      const dim = g.l.filter((t) => t !== g.lit), say = (d) => JSON.stringify(Object.entries(d || {}).map(([ps, v]) => [ps, ser(v)]).sort());
      // (Only where the others agree among themselves and the marked one differs from them; else each keeps its own.)
      const moves = dim.every((t) => say(dotHover.get(t)) === say(dotHover.get(dim[0]))) && say(dotHover.get(g.lit)) !== say(dotHover.get(dim[0]));
      const put = (t, sel, d) => { for (const ps in d || {}) { stateRules.push(`.u${t}${sel}:hover${ps}{${ser(d[ps])}}`); hoverRules++; } };
      for (const t of g.l) { unique.add(t); if (!moves) { put(t, '', dotHover.get(t)); continue; }
        put(t, `.${esc(g.mark)}`, dotHover.get(g.lit)); put(t, `:not(.${esc(g.mark)})`, dotHover.get(dim[0])); }
    }
    // And what it changes in the box around it (has-hover.mjs). Other platforms. PRESERVE_OFF=hasHover
    let around = 0;
    if (otherPlatform() && !ruleOff('hasHover')) for (const h of await page.evaluate(hasHoverRead).catch(() => [])) {
      if (![h.x, h.box, h.sub].every((i) => T.has(i))) continue;
      const text = ser(h.d); if (!text) continue;
      unique.add(h.x); unique.add(h.box); unique.add(h.sub); around++;
      stateRules.push(`.u${h.box}:has(.u${h.x}:hover)${h.sub === h.box ? '' : ` .u${h.sub}`}${h.ps}{${text}}`);
    }
    report.hover = { targets: targets.list.length, of: targets.total, rules: hoverRules, ...(around ? { around } : {}) };
    // A field being typed in (field-focus.mjs). Other platforms. PRESERVE_OFF=fieldFocus
    if (otherPlatform() && !ruleOff('fieldFocus')) {
      const fields = await fieldFocus(page, cdp, root.nodeId).catch(() => []);
      for (const f of fields) {
        if (![f.x, f.sub, f.box ?? f.x].every((i) => T.has(i))) continue;
        const text = ser(f.d); if (!text) continue;
        unique.add(f.x); unique.add(f.sub); if (f.box != null) unique.add(f.box);
        const on = `.u${f.x}${f.seen ? ':focus-visible' : ':focus'}`;
        stateRules.push(`${f.how === 'self' ? on : f.how === 'after' ? `${on} ~ .u${f.sub}` : `.u${f.box}:focus-within${f.sub === f.box ? '' : ` .u${f.sub}`}`}${f.ps}{${text}}`);
      }
      if (fields.length) report.fieldFocus = fields.length;
    }

    const inline = await page.evaluate(() => window.__oc.inlineVars());
    const attrVars = ruleOff('attrVars') ? {} : await page.evaluate(() => window.__oc.attrVars()).catch(() => ({}));
    const fontFaces = await page.evaluate(() => window.__oc.fontFaces());

    // Assemble. Elements styled alike share a class.
    // A name the page already uses is passed over: the site's own classes stay on its parts (its code may look for
    // them), so a rule written under one of them would dress every part that carries it. Art Explora has a class
    // "z5" of its own (a stacking helper) on a call-to-action button, the copy's fifth shared look went to an arrow
    // of an accessibility add-on, and the button took the arrow's rules: 20 px wide, pushed to the window's edge
    // (Webflow working set, 2026-12-23). PRESERVE_OFF=ownNamesFree
    const taken = new Set(ruleOff('ownNamesFree') ? [] : await page.evaluate(() => { const s = new Set(); for (const e of document.querySelectorAll('[class]')) for (const c of e.classList) if (/^[zu][0-9a-z]*$/.test(c)) s.add(c); return [...s]; }).catch(() => []));
    let zn = 0; const zName = () => { let c; do c = 'z' + (zn++).toString(36); while (taken.has(c)); return c; };
    const sig = new Map(), classOf = {};
    let css = '';
    for (const i of Object.keys(rest).sort((a, b) => a - b)) {
      const key = Object.entries(rest[i]).map(([ps, d]) => ps + '|' + ser(d)).join('\n');
      if (!sig.has(key)) {
        const cls = zName();
        sig.set(key, cls);
        for (const [ps, d] of Object.entries(rest[i])) css += `.${cls}${ps}{${ser(d)}}\n`;
      }
      classOf[i] = sig.get(key);
    }
    // Each such rule is written once. A part the owner's code fills with thousands of like pieces (a backdrop of 4,608
    // squares drawn into one picture) got the same rule once per piece: every piece then answered to every copy of it,
    // and each restyle of the page took seconds where the live site takes a hundredth. The copy scrolled in jerks
    // and its check ran out its hour (mark01.design, Webflow round f3, 2026-12-22). Of like rules the last is the
    // one kept, so which rule wins where two apply stays as it was.
    const adoptedRules = [], adoptedAt = adopted.length ? new Map(els.map((el, i) => [el, i])) : new Map();
    for (const g of adopted) {
      const name = (tag, cls) => tag + cls.map((c) => '.' + esc(rename(c))).join('');
      const root = `.u${g.p}>${name(g.tag, g.cls)}`;
      unique.add(g.p);
      for (const [ps, d] of Object.entries(rest[g.i] || {})) adoptedRules.push(`${root}${ps}{${ser(d)}}\n`);
      // Each part inside is named by the way down to it, with the names it carries now. (Until 2026-12-22 only a part
      // with a class name of its own got a rule, written as "anywhere inside": the quote's words in a plain
      // blockquote and the name in a plain <b> came out in the browser's default look.) Every step is named, so
      // a part that carries one name more than its twin (the photo that is "on") outranks the twin's rule.
      for (const s of g.sub) {
        if (ruleOff('adoptedLiveNames')) { if (s.cls.length) for (const [ps, d] of Object.entries(rest[s.j] || {})) adoptedRules.push(`${root} ${name(s.tag, s.cls)}${ps}{${ser(d)}}\n`); continue; }
        const way = []; let top = false;
        for (let x = els[s.j]; x; x = x.parent) { if (x === els[g.i]) { top = true; break; } const sx = g.sub.find((y) => y.j === adoptedAt.get(x)); way.unshift(name(x.tagName, sx ? sx.cls : [])); }
        if (top && way.length) for (const [ps, d] of Object.entries(rest[s.j] || {})) adoptedRules.push(`${root}>${way.join('>')}${ps}{${ser(d)}}\n`);
      }
    }
    {
      const last = new Map(adoptedRules.map((r, k) => [r, k]));
      const kept = ruleOff('adoptedOnce') ? adoptedRules : adoptedRules.filter((r, k) => last.get(r) === k);
      if (kept.length < adoptedRules.length) report.adoptedRulesSaved = adoptedRules.length - kept.length;
      css += kept.join('');
    }
    // Width and reduced-motion differences: on the shared class when every element of it changes alike.
    const members = {};
    for (const i in classOf) (members[classOf[i]] ||= []).push(i);
    function block(d) {
      const byCls = {}; let out = '';
      for (const i in d) for (const ps in d[i]) ((byCls[classOf[i]] ||= {})[ps + '|' + ser(d[i][ps])] ||= []).push(i);
      for (const cls in byCls) for (const [k, list] of Object.entries(byCls[cls])) {
        const ps = k.slice(0, k.indexOf('|')), body = k.slice(k.indexOf('|') + 1);
        if (list.length === members[cls].length) out += `.${cls}${ps}{${body}}\n`;
        else for (const i of list) { unique.add(+i); out += `.u${i}${ps}{${body}}\n`; }
      }
      return out;
    }
    for (const w of widthRules) css += `@media ${w.media}{\n${block(w.d)}}\n`;
    for (const w of inlineWidth) {
      for (const i in w.di) unique.add(+i);
      css += `@media ${w.media}{\n${Object.entries(w.di).map(([i, d]) => `.u${i}{${Object.entries(d).map(([k, v]) => `${k}:${v}!important`).join(';')}}`).join('\n')}\n}\n`;
    }
    if (inlineWidth.length) report.inlineWidthRules = inlineWidth.reduce((n, w) => n + Object.keys(w.di).length, 0);
    if (Object.keys(rm).length) css += `@media (prefers-reduced-motion:reduce){\n${block(rm)}}\n`;
    css += [...new Set(stateRules)].join('\n') + '\n';
    // Marks the owner's own code sets on elements it builds afresh (setAttribute("data-…") or dataset.…): the site's
    // rules keyed on those marks are kept as written, since the new elements never get our classes. Strong Sites'
    // heading swaps a word each time its fade ends, and without the fade's rule it never ended (gap row 119, Dec 5).
    if (!ruleOff('ownerMarks')) {
      const kept = await page.evaluate(([css, named]) => {
        const marks = new Set();
        for (const sc of document.querySelectorAll('script[data-pv-owner]')) {
          for (const m of sc.textContent.matchAll(/setAttribute\(\s*['"](data-[\w-]+)['"]/g)) marks.add(m[1]);
          for (const m of sc.textContent.matchAll(/\.dataset\.([a-zA-Z]\w*)\s*=[^=]/g)) marks.add('data-' + m[1].replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
        }
        marks.delete('data-pz');
        for (const x of [...marks]) if (/^data-(pv|preserve)/.test(x)) marks.delete(x);
        if (!marks.size) return [];
        const re = new RegExp('\\[(' + [...marks].map((x) => x.replace(/[-]/g, '\\-')).join('|') + ')(?=[\\]=~|^$*\\s])');
        const out = [];
        // The site's own named values are not kept in the copy, so a kept rule that uses one is written with what the
        // name stands for on the part it reaches, its mark set or not. Tote Label's lit progress bar was
        // "rgb(var(--color-foreground))" of nothing, so the first of three bars was not there (Shopify working set,
        // 2026-12-28). A name the owner's code or a style attribute sets, or our own rules carry, stays a name. Other
        // platforms only for now. PRESERVE_OFF=ownerMarkNames
        const code = [...document.querySelectorAll('script[data-pv-owner]')].map((x) => x.textContent).join('\n');
        const moves = (n) => code.includes(n) || css.includes(n + ':') || !!document.querySelector(`[style*="${n}"]`);
        const mark = '\\[(?:' + [...marks].map((x) => x.replace(/[-]/g, '\\-')).join('|') + ')(?:[~|^$*]?=[^\\]]*)?\\]';
        const reach = (sel) => { const bare = sel.replace(new RegExp(':not\\(\\s*' + mark + '\\s*\\)', 'g'), '').replace(new RegExp(mark, 'g'), '').replace(/::[\w-]+(\([^)]*\))?/g, ''); for (const q of [sel, bare]) { try { const e = document.querySelector(q); if (e) return e; } catch {} } return document.documentElement; };
        const plain = (r) => {
          let t = r.cssText; if (!/var\(/.test(t)) return t; const cs = getComputedStyle(reach(r.selectorText));
          for (let k = 0; k < 6; k++) { const was = t; t = t.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (m, n, alt) => (moves(n) ? m : cs.getPropertyValue(n).trim() || (alt || '').trim() || m)); if (t === was) break; }
          return t;
        };
        const walk = (rs, wrap) => { for (const r of rs) {
          if (r.constructor.name === 'CSSMediaRule') { walk(r.cssRules, (t) => wrap(`@media ${r.media.mediaText}{${t}}`)); continue; }
          if (r.constructor.name === 'CSSSupportsRule') { walk(r.cssRules, (t) => wrap(`@supports ${r.conditionText}{${t}}`)); continue; }
          if (r.constructor.name !== 'CSSStyleRule' || !re.test(r.selectorText) || /url\(/.test(r.cssText)) continue;
          out.push(wrap(named ? plain(r) : r.cssText));
        } };
        for (const s of document.styleSheets) { let rs; try { rs = s.cssRules; } catch { continue; } walk(rs, (t) => t); }
        return out.slice(0, 200);
      }, [css, otherPlatform() && !ruleOff('ownerMarkNames')]).catch(() => []);
      if (kept.length) css += kept.join('\n') + '\n';
      report.ownerMarkRules = kept.length;
    }
    // Boxes the owner's code makes inside a text it splits into lines (build.mjs splitText: the copy starts such a text
    // as the page was sent and the kept code splits it in front of every visitor): they never get our classes, so the
    // site's rules that reach them are kept as written, held to the inside of those texts (Greater Studio's line
    // boxes lost their pulled-up bottom margin, Webflow round 2, 2026-12-11).
    if (!ruleOff('splitBoxes')) {
      const kept = await page.evaluate(() => {
        const made = [...document.querySelectorAll('[data-pv-split] *')].filter((e) => !e.hasAttribute('data-pz'));
        if (!made.length) return [];
        const out = [];
        // The site's own named values are not kept in the copy: a rule that uses one is written with what the name
        // stands for on the box it reaches (Fondation Rilke's quote bands: colour and background by name, 2026-12-12).
        const plain = (text, e) => { const cs = getComputedStyle(e); for (let i = 0; i < 6 && /var\(/.test(text); i++) text = text.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (m, name, alt) => cs.getPropertyValue(name).trim() || (alt || '').trim() || 'initial'); return text; };
        const walk = (rs, wrap) => { for (const r of rs) {
          if (r.constructor.name === 'CSSMediaRule') { walk(r.cssRules, (t) => wrap(`@media ${r.media.mediaText}{${t}}`)); continue; }
          if (r.constructor.name === 'CSSSupportsRule') { walk(r.cssRules, (t) => wrap(`@supports ${r.conditionText}{${t}}`)); continue; }
          if (r.constructor.name !== 'CSSStyleRule' || /::|:(before|after)\b/.test(r.selectorText) || /url\(/.test(r.cssText) || !r.style.cssText) continue;
          let hit = null; try { hit = made.find((e) => e.matches(r.selectorText)); } catch {}
          if (hit) out.push(wrap(`:is(${r.selectorText}):is([data-pv-split] *){${plain(r.style.cssText, hit)}}`));
        } };
        for (const s of document.styleSheets) { if (s.ownerNode && /^(pv-|preserve)/.test(s.ownerNode.id || '')) continue; let rs; try { rs = s.cssRules; } catch { continue; } walk(rs, (t) => t); }
        return out.slice(0, 300);
      }).catch(() => []);
      if (kept.length) css += kept.join('\n') + '\n';
      report.splitBoxRules = kept.length;
    }
    // Page-wide custom properties the owner's code names (Strong Sites' picture sequence
    // sizes its drawing with var(--seq-scale), set on :root by the site's stylesheet, gap row 123): our classes never
    // carry them, so they're kept on :root with the values the page had.
    if (!ruleOff('ownerVars')) {
      const vars = await page.evaluate(() => {
        const names = new Set();
        const scan = (t) => { for (const m of (t || '').matchAll(/var\(\s*(--[\w-]+)/g)) names.add(m[1]); };
        for (const sc of document.querySelectorAll('script[data-pv-owner]')) scan(sc.textContent);
        const cs = getComputedStyle(document.documentElement), out = [];
        for (const n of names) { const v = cs.getPropertyValue(n).trim(); if (v && !/url\(/.test(v)) out.push(`${n}:${v}`); }
        return out.slice(0, 200);
      }).catch(() => []);
      if (vars.length) css += `:root{${vars.join(';')}}\n`;
      report.ownerVars = vars.length;
    }
    // Animations still in use, under our own names. (A name written with !important right after it, as plugins do,
    // counts too: not crispy enough's bobbing "Take the quiz" sign lost its keyframes, 2026-11-13.)
    const used = [...new Set([...css.matchAll(/animation(?:-name)?:([^;}]*)/g)].flatMap((m) => m[1].replace(/!\s*important/g, ' ').split(/[\s,]+/)).filter((x) => /^[a-zA-Z_][\w-]*$/.test(x)))];
    // And animations a part names in its own style attribute (a drawing whose paths carry style="animation: …" beside a
    // <style> of @keyframes inside the same <svg>): our rules never name them, so their keyframes went with the page's
    // stylesheets and the parts stood still (first copies, 2026-12-26). Those keyframes stay, under the names the
    // attributes use. PRESERVE_OFF=inlineAnimKeyframes
    const inlineAnim = ruleOff('inlineAnimKeyframes') ? [] : [...new Set([...src.matchAll(/\sstyle="([^"]*)"/g)].flatMap((m) => [...m[1].replace(/&quot;/g, '"').matchAll(/(?:^|;)\s*animation(?:-name)?\s*:([^;]*)/g)]).flatMap((m) => m[1].replace(/!\s*important/g, ' ').split(/[\s,]+/)).filter((x) => /^[a-zA-Z_][\w-]*$/.test(x)))];
    for (const n of inlineAnim) if (!used.includes(n)) used.push(n);
    const kf = await page.evaluate((u) => window.__oc.keyframes(u), used);
    // Keyframes that use var() take their values from the element playing them (a logo or project strip moves by its
    // own --animation-distance), which our classes don't carry: chelsey arce's project strip stood still, 2026-11-17.
    // They're kept as written, and each element playing one gets those custom properties with its own values.
    const varKf = Object.keys(kf).filter((n) => /var\(/.test(kf[n]));
    const followVars = new Set();
    if (varKf.length) {
      const want = Object.fromEntries(varKf.map((n) => [n, [...new Set([...kf[n].matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]))]]));
      // (A value the site's script works out anew for each window width stays with the part it is written on, and follows
      // the window there: data-pv-wsv, capture.mjs widthSizes. Rule keyframeVars.)
      const [vals, follow] = await page.evaluate((want) => {
        const out = {}, follow = new Set(), tab = new Map([...document.querySelectorAll('[data-pv-wsv]')].map((e) => { try { return [e, JSON.parse(e.getAttribute('data-pv-wsv'))]; } catch { return [e, {}]; } }));
        const follows = (e, p, v) => { for (let x = e; x; x = x.parentElement) if (x.style && x.style.getPropertyValue(p)) return !!(tab.get(x) && tab.get(x)[p]) && x.style.getPropertyValue(p).trim() === v; return false; };
        for (const e of document.querySelectorAll('[data-pz]')) {
          const cs = getComputedStyle(e), d = {};
          for (const n of cs.animationName.split(',').map((x) => x.trim())) for (const p of want[n] || []) { const v = cs.getPropertyValue(p).trim(); if (v && follows(e, p, v)) follow.add(p); else if (v) d[p] = v; }
          if (Object.keys(d).length) out[e.getAttribute('data-pz')] = d;
        }
        return [out, [...follow]];
      }, want);
      follow.forEach((p) => followVars.add(p));
      for (const [i, d] of Object.entries(vals)) { unique.add(+i); css += `.u${i}{${Object.entries(d).map(([k, v]) => `${k}:${v}`).join(';')}}\n`; }
    }
    let kfCss = '', kn = 0;
    const nextName = () => 'k' + (kn++).toString(36);
    let names;
    if (OWN_FORMS) {
      // Written from measurements (own-forms.mjs); one we can't write keeps the original, renamed.
      const m = await ownMotions(page, Object.fromEntries(Object.entries(kf).filter(([n]) => !varKf.includes(n))), nextName);
      kfCss = m.css; names = m.rename; report.motions = m.report;
      for (const n of varKf) { names[n] = nextName(); kfCss += kf[n].replace(/^@(-webkit-)?keyframes\s+\S+/, `@keyframes ${names[n]}`) + '\n'; m.report.kept.push(`${n}: uses var()`); }
    } else {
      names = {};
      for (const [name, text] of Object.entries(kf)) { names[name] = nextName(); kfCss += text.replace(/^@(-webkit-)?keyframes\s+\S+/, `@keyframes ${names[name]}`) + '\n'; }
    }
    for (const [name, nn] of Object.entries(names)) {
      // The name can come first, right after the colon ("animation:logos-scrolling 36s"): that one was missed until 2026-11-17.
      css = css.replace(new RegExp(`(animation(?:-name)?:(?:[^;}]*?[\\s,])?)${name.replace(/[-]/g, '\\-')}(?=[\\s,;}!]|$)`, 'g'), `$1${nn}`);
    }
    { const ours = new Set(Object.values(names)); let n = 0;
      for (const name of inlineAnim) if (kf[name] && !ours.has(name)) { kfCss += kf[name].replace(/^@(-webkit-)?keyframes\s+\S+/, `@keyframes ${name}`) + '\n'; n++; }
      if (n) report.inlineAnimKeyframes = n; }
    // Fonts the exported page couldn't load either (a file the capture never got) are left out: same look, no address.
    const loadable = (f) => [...f.matchAll(/url\(\s*["']?([^"')]+)/g)].some((m) => m[1].startsWith('data:') || (m[1].startsWith(base + '/') && fs.existsSync(path.join(stage, decodeURIComponent(m[1].slice(base.length + 1).split(/[?#]/)[0])))));
    report.fontFacesDropped = fontFaces.filter((f) => !loadable(f)).length;
    css = fontFaces.filter(loadable).join('\n') + '\n' + kfCss + css;
    { const blank = await browser.newPage(); css = await keepAccepted(blank, css, PAIRS, report); await blank.close().catch(() => {}); }
    // Addresses: everything the stylesheet points at sits beside the page.
    css = css.split(base + '/').join('');
    css = iconFont(css, stage, report);
    css = renameText(css);
    report.cssBytes = Buffer.byteLength(css);
    if (OWN_FORMS) report.formulas = { ...MATH };
    report.classes = sig.size;
    report.seconds = +((Date.now() - t0) / 1000).toFixed(1);

    // Rewrite the page.
    const $ = cheerio.load(src);
    const list = elements($);
    if (list.length !== els.length) throw new Error(`element count changed (${els.length} -> ${list.length})`);
    const scriptText = $('script').toArray().map((s) => $(s).html() || '').join('\n');
    report.origCssBytes = 0;
    $('link[rel~=stylesheet], link[rel=preload][as=style]').each((_, el) => { const h = $(el).attr('href'); if (h && fs.existsSync(path.join(stage, h))) report.origCssBytes += fs.statSync(path.join(stage, h)).size; });
    $('style').each((_, el) => { report.origCssBytes += Buffer.byteLength($(el).html() || ''); });
    $('link[rel~=stylesheet], link[rel=preload][as=style], style').remove();
    // Hints to fetch stylesheets later (rel=prefetch as=style, how Shopify themes queue their section styles): ours replaces them.
    $('link[rel~=prefetch][as=style]').remove();
    // And any other hint that names a stylesheet file, whatever it calls it (a theme's rel=preload as="stylesheet", a
    // value browsers don't know, so the hint never did anything): left in, the file stayed in the copy with it and the
    // copy was held for a stylesheet of the site's being left (Ciele Athletics, Shopify measuring, 2026-12-11).
    $('link[rel~=preload], link[rel~=prefetch]').filter((_, el) => /\.css(\?|#|$)/i.test($(el).attr('href') || '') || /^style/i.test($(el).attr('as') || '')).remove();
    $('noscript').filter((_, el) => /stylesheet/.test($(el).html() || '')).remove();
    // An element the owner's code had taken out before we measured still sits in the saved page, and without a look it
    // falls back to the browser's own (Linker's press carousel: six saved end slides drew their pictures full size and
    // made every card in the row 1,280 px tall; Webflow round 1, 2026-12-10). It takes the look of a twin beside it: a
    // sibling that was measured, built from the same tags all the way down, the one sharing most class names and carrying
    // fewest others (a mark such as "active" is a look of its own), with the same slide number where slides carry one. Each part inside takes the look of the part in the same place.
    const twin = {};
    {
      const at = new Map(list.map((el, i) => [el, i]));
      const inside = (el) => [el, ...$(el).find('*').toArray().filter((x) => at.has(x))];
      const shape = (el) => inside(el).map((x) => x.tagName).join(' ');
      const names = (el) => new Set(($(el).attr('class') || '').split(/\s+/).filter(Boolean));
      list.forEach((el, i) => {
        if (present.has(i) || twin[i] !== undefined || !el.parent || !at.has(el.parent) || !present.has(at.get(el.parent))) return;
        const sh = shape(el), mine = names(el), no = $(el).attr('data-swiper-slide-index');
        let best = null, score = -1;
        for (const s of $(el.parent).children().toArray()) {
          if (s === el || !at.has(s) || !present.has(at.get(s)) || s.tagName !== el.tagName || shape(s) !== sh) continue;
          const theirs = names(s), both = [...theirs].filter((c) => mine.has(c)).length;
          const sc = both - (theirs.size - both) / 2 + (no !== undefined && $(s).attr('data-swiper-slide-index') === no ? 100 : 0);
          if (sc > score) { score = sc; best = s; }
        }
        if (!best) return;
        const a = inside(el), b = inside(best);
        a.forEach((x, k) => { twin[at.get(x)] = at.get(b[k]); });
      });
      if (Object.keys(twin).length) report.twins = Object.keys(twin).length;
    }
    list.forEach((el, i) => {
      const e = $(el);
      // (A class of the site's that is the very name one of our own per-part rules is written under comes off: those
      // names are numbered by part and cannot step aside.)
      const cls = (e.attr('class') || '').split(/\s+/).filter(Boolean).filter((c) => !(taken.has(c) && /^u\d+$/.test(c) && unique.has(+c.slice(1)))).map(rename);
      const j = twin[i] ?? i;
      if (classOf[j]) cls.push(classOf[j]);
      if (unique.has(j)) cls.push('u' + j);
      if (cls.length) e.attr('class', cls.join(' ')); else e.removeAttr('class');
      if (inline[i] !== undefined) e.attr('style', inline[i]);
      if (attrVars[i]) for (const [k, v] of Object.entries(attrVars[i])) e.attr(k, v);
      if (OWN_FORMS && /(calc|min|max|clamp)\(/i.test(e.attr('style') || '')) e.attr('style', serStyle(e.attr('style')));
      for (const a of Object.keys(el.attribs)) {
        if (DROP_ATTR.test(a) && !scriptText.includes(a)) e.removeAttr(a);
        else if (/^data-sqsp?-/.test(a)) { const v = el.attribs[a]; e.removeAttr(a); e.attr(renameText(a), v); }
        // The same names as values: a film's settings say what kind of record it is ("sqsp-hosted-video"), and a
        // section's picture carries a label for the browser's own timing. Both held a copy as Squarespace's naming left
        // in it (2026-12-29). (data-pv-*, ours, are looked after below.) PRESERVE_OFF=attrValueNames
        else if (!ruleOff('attrValueNames') && a === 'elementtiming') e.removeAttr(a);
        else if (!ruleOff('attrValueNames') && /^data-(?!pv-|preserve-)/.test(a) && /(^|[^\w-])(sqs(rte|p)?|tweak)-/.test(el.attribs[a])) e.attr(a, renameText(el.attribs[a]));
      }
    });
    $('script').each((_, el) => { const t = $(el).html(); if (t && /sqs(rte|p)?-|tweak-/.test(t)) $(el).html(renameText(t)); });
    // The class names our scroll-following stand-in switches, renamed as on the elements themselves.
    $('[data-pv-tcyc]').each((_, el) => { try { const c = JSON.parse($(el).attr('data-pv-tcyc')); c.v = c.v.map(rename); c.seq = c.seq.map((s) => s.map(rename)); $(el).attr('data-pv-tcyc', JSON.stringify(c)); } catch {} });
    $('[data-pv-tp]').each((_, el) => { try { const c = JSON.parse($(el).attr('data-pv-tp')); c.v = (c.v || []).map(rename); c.s = c.s.map((s) => s.map(rename)); $(el).attr('data-pv-tp', JSON.stringify(c)); } catch {} });
    // The custom properties a kept animation reads join the part's table of sizes by window width; the others go.
    $('[data-pv-wsv]').each((_, el) => { const e = $(el); let V = {}, T = null; try { V = JSON.parse(e.attr('data-pv-wsv')); T = JSON.parse(e.attr('data-pv-ws') || 'null'); } catch {} e.removeAttr('data-pv-wsv');
      const take = Object.keys(V).filter((p) => followVars.has(p)); if (!take.length) return;
      T ||= { '~': V['~'] }; for (const p of take) T[p] = V[p]; e.attr('data-pv-ws', renameText(JSON.stringify(T))); report.keyframeVars = (report.keyframeVars || 0) + take.length; });
    // And the class names a part carries at some window widths only (build.mjs WIDTH_SIZES_SCRIPT, listed with a dot).
    $('[data-pv-ws]').each((_, el) => { try { const c = JSON.parse($(el).attr('data-pv-ws')), o = {}; let any = false; for (const k in c) { const r = k[0] === '.' ? '.' + rename(k.slice(1)) : k; if (r !== k) any = true; o[r] = c[k]; } if (any) $(el).attr('data-pv-ws', JSON.stringify(o)); } catch {} });
    $('[data-pv-spy]').each((_, el) => { try { const c = JSON.parse($(el).attr('data-pv-spy')); c.v = c.v.map(rename); c.s0 = c.s0.map(rename); if (c.o) c.o = c.o.map(rename); for (const b of c.b) b[2] = b[2].map(rename); $(el).attr('data-pv-spy', JSON.stringify(c)); } catch {} });
    // Carousels the real Swiper runs: the looks of their marks are rules now, so our stand-in must not swap look names.
    $('[data-pv-swiper]').each((_, el) => { if (realSwipers.includes($(el).attr('data-pv-swiper'))) $(el).attr('data-pv-states', '1'); });
    $('[data-pv-pdir]').each((_, el) => { try { const c = JSON.parse($(el).attr('data-pv-pdir')); $(el).attr('data-pv-pdir', JSON.stringify({ u: c.u.map(rename), d: c.d.map(rename) })); } catch {} });
    $('[data-pv-dir]').each((_, el) => { try { const c = JSON.parse($(el).attr('data-pv-dir')); if (!c.hold) return; for (const k of ['on', 'off']) if (c.hold[k]) c.hold[k] = c.hold[k].map(rename); $(el).attr('data-pv-dir', JSON.stringify(c)); } catch {} });
    $('[data-pv-hscroll]').each((_, el) => { try { $(el).attr('data-pv-hscroll', JSON.stringify(JSON.parse($(el).attr('data-pv-hscroll')).map(([c, y]) => [c[0] === '@' || c[0] === '~' ? c : c[0] === '!' ? '!' + rename(c.slice(1)) : rename(c), y]))); } catch {} });
    // Comments ("This is Squarespace." and the like) carry nothing the copy needs.
    $('*').contents().add($.root().contents()).filter((_, n) => n.type === 'comment').remove();
    if (Object.keys(actTall).length) $('#preserve-acts-data').each((_, el) => { const d = JSON.parse($(el).html() || '[]'); for (const i in actTall) for (const id in actTall[i]) for (const n in actTall[i][id]) if (d[i]?.ch?.[id]?.s?.[n]) d[i].ch[id].s[n][1] = actTall[i][id][n]; $(el).text(JSON.stringify(d)); });
    if (dropActs.size) $('#preserve-acts-data').each((_, el) => { const d = JSON.parse($(el).html() || '[]'); $(el).text(JSON.stringify(d.filter((_, i) => !dropActs.has(i)))); });
    if (css.includes('var(--pvm-')) $('html').attr('data-pv-mw', String(PROFILES[layout].context.viewport.width));
    $('head').append(`<style id="pv-css">${css}</style>`);
    // (Set in the head, so the first picture of the page is already the one before the entrance.)
    if (spyOpen != null) $('head').append(`<script id="preserve-spy-open">if(!window.__pvStill&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!location.hash)document.documentElement.setAttribute('data-pv-spys',window.__pvSpyOpen=${JSON.stringify(spyOpen).replace(/</g, '\\u003c')})</script>`);
    let out = $.html();
    // Markup the element walk doesn't reach (template and noscript contents): same renames.
    out = out.replace(/(\sclass=")([^"]*)"/g, (_, a, c) => `${a}${c.split(/(\s+)/).map((x) => (/\S/.test(x) ? rename(x) : x)).join('')}"`);
    // Markup kept as text inside an attribute (an image link's caption in data-description, Field Theory): same renames.
    out = out.replace(/(class=&quot;)(.*?)&quot;/g, (_, a, c) => `${a}${c.split(/(\s+)/).map((x) => (/\S/.test(x) ? rename(x) : x)).join('')}&quot;`);
    out = out.replace(/\sdata-sqsp?-/g, (m) => m.replace(/sqsp?-/, 'ps-')).replace(/data-definition-name/g, 'data-component');
    out = renameIds(out);
    fs.writeFileSync(file, out);
    return { css };
  } finally {
    await browser.close();
    fs.rmSync(marked, { force: true });
  }
}

// Squarespace's UI icon font (arrows, close buttons, share icons) -> our own drawing of each icon (icons.py), same code
// points and widths so nothing moves. Its @font-face rules are replaced and its name is gone from the stylesheet.
const ICON_FAMILY = /(['"]?)squarespace-ui-font\1/g;
function iconFont(css, stage, report) {
  if (!/squarespace-ui-font/.test(css)) return css;
  const faces = [...css.matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => m[0]).filter((f) => /squarespace-ui-font/.test(f));
  const src = faces.map((f) => (f.match(/url\(\s*["']?([^"')]+)/) || [])[1]).find((u) => u && fs.existsSync(path.join(stage, u)));
  for (const f of faces) css = css.replace(f, '');
  if (src) {
    const tmp = path.join(stage, '.pv-icons.woff2');
    const out = JSON.parse(execFileSync('python3', [path.join(HERE, 'icons.py'), path.join(stage, src), tmp], { encoding: 'utf8' }));
    const name = `a/pv-icons-${crypto.createHash('sha1').update(fs.readFileSync(tmp)).digest('hex').slice(0, 12)}.woff2`;
    fs.renameSync(tmp, path.join(stage, name));
    css = `@font-face{font-family:pv-icons;src:url("${name}") format("woff2");font-display:block}\n` + css;
    report.icons = { drawn: out.drawn.length, blank: out.blank };
  }
  // (No file in the copy: the exported page never loaded the font either and showed the fallback font there too.)
  return css.replace(ICON_FAMILY, 'pv-icons');
}

// A photo of the whole page turns the test browser's phone into a device with a mouse, and it stays one: from the first
// photo on it answers (hover:hover) and (pointer:fine). A site's mouse-only styles then came on in the first photo,
// whose page still has them, and not in the second, whose stylesheet was written for a phone: a list's titles stood
// over its pictures, 28% of a phone page and 535 px in height, and a copy that was right was held (2026-12-29). No
// setting of the browser survives the photo, so the questions themselves are answered in the page's styles as a phone
// answers them. PRESERVE_OFF=ownCssStayTouch
export const asTouch = (t) => t.replace(/@media[^{};<]*\{/g, (m) => m
  .replace(/\(\s*(?:any-)?(?:hover\s*(?::\s*hover\s*)?|pointer\s*:\s*fine\s*)\)/g, '(max-width:0px)')
  .replace(/\(\s*(?:any-)?(?:hover\s*:\s*none|pointer\s*:\s*coarse)\s*\)/g, '(min-width:0px)'));

// Screenshots of a page at rest (and with the phone menu open), with motion off so they compare like for like. One
// pixel per CSS pixel: very tall phone pages at 3x come back with tiles left unpainted.
export async function shots(base, layout, name) {
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ ...PROFILES[layout].context, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    // Both stylesheets are photographed with the header padding as captured (preserve-header-pad off): otherwise a header
    // a few pixels taller under one of them moves the whole page down and reads as a big difference. The size check
    // compares the copy, padding script on, with the live site at other widths.
    await ctx.addInitScript(() => { window.__pvNoHeaderPad = true; });
    // The owner's own code off in both photos: the copy already shows what it did on the live site. Code that builds
    // parts when the page opens would build them again here, and those new parts carry none of our stylesheet's classes,
    // so the two photos would differ over parts no visitor sees (Samuel Sparrow's phone-menu links, which the copy keeps
    // and steady.mjs then freezes; 58-site re-run 2026-11-28). steady.mjs looks after code that builds parts.
    await wholeVarUrls(ctx);
    const touch = PROFILES[layout].context.hasTouch && !ruleOff('ownCssStayTouch');
    await ctx.route(/\.html(\?|$)/, async (route) => {
      const res = await route.fetch();
      let body = (await res.text()).replace(/<script\b[^>]*data-pv-owner="\d+"[^>]*>[\s\S]*?<\/script>/g, '');
      // A picture's address held in a custom property on a part ("--heading-image: url(a/x.webp)") and used by a rule
      // in a stylesheet file is looked up from that file's folder by the browser, not the page's, and is not found
      // (a/a/x.webp). Our own stylesheet writes the address into its rule, so the copy shows the picture as the live
      // site does, and the first photo, under the site's files, did not: Workgroup's large heading, drawn through a
      // picture, was missing from it, 1.19% of the page at 1024, and a copy that was right was held (Shopify held-back
      // stores, 2026-12-23). In both photos such an address is written whole. Not Squarespace until a site check
      // there. PRESERVE_OFF=ownCssVarUrls
      if (otherPlatform() && !ruleOff('ownCssVarUrls')) body = body.replace(/(--[\w-]+\s*:\s*url\((?:'|&quot;|&#39;)?)(a\/[^)'&\s]+)/g, (m, a, u) => `${a}${base}/${u}`);
      await route.fulfill({ response: res, body: touch ? asTouch(body) : body });
    });
    if (touch) await ctx.route(/\.css(\?|$)/, async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, body: asTouch(await res.text()) }); });
    const page = await ctx.newPage();
    await page.goto(`${base}/${name}`, { waitUntil: 'load', timeout: 60000 });
    await stayPut(page);
    // Every image loaded before the photo, so lazy loading can't make the two differ.
    await page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 15000)), Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }); }))]));
    // Animated pictures (GIFs saved as animated WebP) held on their first frame in both photos: otherwise each photo
    // catches a different frame and the two stylesheets look different where they aren't (Ken Edits' grid of moving
    // thumbnails, Nov 18 showcase re-run).
    await page.evaluate(FREEZE_ANIMATED_IMAGES).catch(() => 0);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 600) { await page.evaluate((y) => scrollTo(0, y), y); await sleep(60); }
    await page.evaluate(() => { scrollTo(0, 0); document.querySelectorAll('video').forEach((v) => { try { v.pause(); v.currentTime = 0; } catch {} }); });
    // Films are left out of both photos, keeping their space: stopped and wound back as above, one still shows its
    // first frame in one photo and nothing in the other, depending on how much of the file had arrived (a film that
    // starts when scrolled near has no file yet at all). Yellowbox Shoes' two photos differed over 10% of the page,
    // all of it a hero film and the first film of a row, and the copy was held for a stylesheet that was right
    // (Shopify held-back stores, 2026-12-22). What our stylesheet does to a film's box still shows in what is around it.
    if (!ruleOff('ownCssFilmsOut')) await addStyle(page, 'video{visibility:hidden!important}');
    await page.evaluate(() => document.fonts.ready); await sleep(1200);
    // Loaded (scrolling can start more) and decoded, not just downloaded: a big page photographed mid-decode shows empty boxes.
    // CSS background pictures too: they load when first drawn, so a page with ours (one stylesheet, drawn sooner or later
    // than Squarespace's) can be photographed with a different set still missing.
    const ready = () => page.evaluate(() => {
      const bg = new Set();
      for (const e of document.querySelectorAll('*')) for (const ps of [null, '::before', '::after']) for (const m of getComputedStyle(e, ps).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) bg.add(m[1]);
      const imgs = [...document.images].concat([...bg].map((u) => { const i = new Image(); i.src = u; return i; }));
      return Promise.race([new Promise((r) => setTimeout(r, 15000)), Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = i.onerror = r; })).then(() => i.decode()).catch(() => {})))]);
    });
    // Endless animations at their start in both photos (Second Story's sliding strip of pictures, Nov 18 showcase re-run).
    await page.evaluate(PAUSE_LOOPS, 'start').catch(() => 0);
    // Entrance animations that have ended stay ended: a part whose box comes and goes (a full-page photo changes the
    // window for a moment) starts its animation again from the start, and the photo caught Labaton's top bar faded out
    // under the site's stylesheet but not under ours, whose replay of it had already finished: "own stylesheet
    // mismatch" over a stylesheet that was right (custom-built sites, round 2, 2026-12-22). Ended, they now take no time.
    // PRESERVE_OFF=ownCssEndedStay
    if (!ruleOff('ownCssEndedStay')) await page.evaluate(() => {
      for (const a of document.getAnimations()) {
        const t = a.effect && a.effect.getTiming && a.effect.getTiming(), e = a.effect && a.effect.target;
        if (!t || t.iterations === Infinity || a.playState !== 'finished' || !e || !e.style || !a.animationName) continue;
        e.style.setProperty('animation-duration', '0s', 'important'); e.style.setProperty('animation-delay', '0s', 'important');
      }
    }).catch(() => 0);
    // Transitions off once the page has settled: a full-page photo resizes the window for a moment, sizes written with
    // the window width change, and text with a transition is caught part way through, at a different point each time
    // (Back Bipoc's hover list, 2-4% apart between two photos of the same copy; gap row 128). Settled parts don't move.
    await addStyle(page, '*,*::before,*::after{transition:none!important}');
    await ready(); await sleep(300);
    // On other platforms the photo is taken the way the check takes its own (lib.mjs fullPageShot): the browser tells
    // the page its window changed as it takes a photo taller than the window, and an entrance that starts over on
    // that message is taken to its end. Dash Brand's pictures (a one-second "lazyanimation" wipe) started over at each
    // photo under the store's stylesheet and not under ours, so the first showed empty boxes where the second showed
    // the pictures, 6.45% of the page, and a copy that was right was held (Shopify held-back stores, 2026-12-23).
    // Not Squarespace until a site check there. PRESERVE_OFF=ownCssPhotoResize
    const full = () => (otherPlatform() && !ruleOff('ownCssPhotoResize') ? fullPageShot(page) : page.screenshot({ fullPage: true }));
    // A full-page photo can itself make images reload; take it until two in a row agree.
    let shot = await full();
    for (let k = 0; k < 3; k++) { await ready(); await sleep(500 + 500 * k); const again = await full(); if (again.equals(shot)) break; shot = again; }
    // Where parts that an endless animation keeps moving show (lib.mjs ENDLESS_MOTION_RECTS): left out of the comparison
    // of the two photos. Set back to their start they still need not sit alike: the part may be moved by the page's own
    // animation under one stylesheet and by our recorded replay of it under the other, and the two begin a hair apart.
    // A wall of photos gliding across a first screen sat 2 px further left in one photo, the same on every run, and
    // read as 1.02% of the page looking different (Jubilee Housing, Dec 15). That it moves is the motion check's to see.
    const moving = async () => { const vw = await page.evaluate(() => document.documentElement.clientWidth).catch(() => 0); return (await page.evaluate(ENDLESS_MOTION_RECTS).catch(() => [])).map((r) => ({ ...r, vw })); };
    const out = { rest: shot, height: await page.evaluate(() => document.documentElement.scrollHeight), widths: {}, masks: { rest: await moving() } };
    // Other window sizes the layout serves (a resized window, a narrower embed): the copy has to hold up there too.
    const { width: W0, height: H0 } = PROFILES[layout].context.viewport;
    for (const w of EXTRA_WIDTHS[layout]) {
      await page.setViewportSize({ width: w, height: H0 }); await sleep(400);
      await ready(); await sleep(300);
      let s = await full();
      for (let k = 0; k < 2; k++) { await ready(); await sleep(500); const again = await full(); if (again.equals(s)) break; s = again; }
      out.widths[w] = s; out.masks[w] = await moving();
    }
    await page.setViewportSize({ width: W0, height: H0 }); await sleep(400);
    if (await page.evaluate(() => { const b = [...document.querySelectorAll('.header-burger-btn,[data-controller-overlay="menu"]')].find((x) => x.getBoundingClientRect().width > 0); if (b) b.click(); return !!b; })) { await sleep(1000); out.menu = await page.screenshot(); }
    return out;
  } finally { await browser.close(); }
}
// A stylesheet the page loads again further down: a store theme links a section's styles in every section that uses them
// (Milu's phone page: 231 links to 50 files), and each was read in full for every look of every menu and fold (Shopify,
// 2027-01-01; what took the time was mostly the handing over, see looksNow). What an earlier copy
// says, the last one says again with the same weight and later, so an earlier one never decides anything: it is switched
// off while we read. Not a sheet with cascade layers in it, whose order the first copy sets. -> how many.
// Other platforms. PRESERVE_OFF=repeatSheets
export const REPEAT_SHEETS_OFF = () => {
  const last = new Map(), L = [...document.querySelectorAll('link[rel~="stylesheet" i][href]')].filter((l) => l.sheet && !l.disabled && !/alternate/i.test(l.rel));
  const key = (l) => l.href + '|' + (l.media || 'all'); for (const l of L) last.set(key(l), l);
  const layered = (rs) => { for (const r of rs) if (/^CSSLayer/.test(r.constructor.name) || r.layerName != null || (r.cssRules && !r.selectorText && layered(r.cssRules))) return true; return false; };
  const no = new Map(); let n = 0;
  for (const l of L) { const k = key(l); if (last.get(k) === l) continue; if (!no.has(k)) { let y = true; try { y = layered(last.get(k).sheet.cssRules); } catch {} no.set(k, y); } if (!no.get(k)) { l.disabled = true; n++; } }
  // The same for a section's own style block, written out again with each card (Sonari: 305 blocks, 42 different ones).
  const S = [...document.querySelectorAll('style')].filter((e) => e.sheet && !e.id && !e.sheet.disabled && e.textContent.trim()), sk = (e) => (e.media || 'all') + '|' + e.textContent, lastS = new Map();
  for (const e of S) lastS.set(sk(e), e);
  for (const e of S) { const l = lastS.get(sk(e)); if (l === e) continue; let y = true; try { y = layered(l.sheet.cssRules); } catch {} if (!y) { e.textContent = ''; n++; } }
  return n;
};
const EXTRA_WIDTHS = { desktop: [1024, 1280, 1920], mobile: [360, 430] };
export function pctDiff(a, b, masks = []) {
  const A = PNG.sync.read(a), B = PNG.sync.read(b);
  const w = Math.min(A.width, B.width), h = Math.min(A.height, B.height);
  const crop = (I) => { const o = new PNG({ width: w, height: h }); PNG.bitblt(I, o, 0, 0, w, h, 0, 0); return o; };
  const ca = crop(A), cb = crop(B);
  // Left-out boxes (page measures, with the window width they were taken at) are painted the same in both.
  for (const m of masks || []) {
    const k = m.vw ? A.width / m.vw : 1, x0 = Math.max(0, Math.floor(m.x * k)), x1 = Math.min(w, Math.ceil((m.x + m.w) * k)), y0 = Math.max(0, Math.floor(m.y * k)), y1 = Math.min(h, Math.ceil((m.y + m.h) * k));
    for (let y = y0; y < y1; y++) { ca.data.fill(0, (y * w + x0) * 4, (y * w + x1) * 4); cb.data.fill(0, (y * w + x0) * 4, (y * w + x1) * 4); }
  }
  const whole = pixelmatch(ca.data, cb.data, null, w, h, { threshold: 0.1 });
  if (!whole || !otherPlatform() || ruleOff('onePixelShift')) return +(100 * whole / (w * h)).toFixed(2);
  // A strip of the page that stands one line of pixels higher or lower is the same strip: heights that end in part
  // of a pixel add up a hair differently and the browser rounds the other way. Little Big Bikes' four blog photos,
  // one pixel up, read as 1.28% of the page different and held the copy (Shopify working set, 2026-12-26). Each strip
  // of 40 lines is therefore also compared one line up and one down, and the closest counts. A part that moved by
  // more, or changed, still differs.
  const S = 40; let n = 0;
  const at = (I, y, k) => I.data.subarray(y * w * 4, (y + k) * w * 4);
  for (let y = 0; y < h; y += S) {
    const k = Math.min(S, h - y); let best = pixelmatch(at(ca, y, k), at(cb, y, k), null, w, k, { threshold: 0.1 });
    for (const d of [-1, 1]) if (best && y + d >= 0 && y + d + k <= h) best = Math.min(best, pixelmatch(at(ca, y, k), at(cb, y + d, k), null, w, k, { threshold: 0.1 }));
    n += best;
  }
  return +(100 * Math.min(n, whole) / (w * h)).toFixed(2);
}

export async function ownCss(stage) {
  stage = path.resolve(stage);
  const srv = await serve(stage);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const report = { layouts: {} };
  try {
    for (const layout of ['desktop', 'mobile']) {
      const r = report.layouts[layout] = {};
      const orig = path.join(stage, `.orig-${layout}.html`);
      fs.copyFileSync(path.join(stage, `${layout}.html`), orig);
      // Text that is already in lines in the first photo is laid out again there as it will be in the copy: the two
      // photos then differ by the stylesheet alone (hubcycle.com's phone page read 9% different at 360 for a
      // paragraph the copy lays out as the live page does and the first photo showed as saved).
      // And text the build set back to how the page was sent, which nothing in the copy splits again, has its saved
      // lines back in the first photo too, as it will in the copy (splitBack, first thing in layoutCss): a heading
      // the site's code had split while its typeface was still arriving stood on three lines as saved and on two as
      // sent, so the first photo was a line (96 px) shorter than the copy and the live page alike, and 17% of
      // Sapporo's desktop page read as changed by our stylesheet (Webflow held-back set, 2026-12-26).
      // PRESERVE_OFF=origSplitBack
      if (!ruleOff('origSplitBack')) await splitBack(orig, layout, null).catch(() => 0);
      if (!ruleOff('relineVerify') && relineFile(orig, layout, null)) await relineVerify(`${base}/.orig-${layout}.html`, orig, layout);
      try {
        let before = await shots(base, layout, `.orig-${layout}.html`);
        await layoutCss(base, stage, layout, r);
        let after = await shots(base, layout, `${layout}.html`);
        // Worst difference of a pair of photo sets: at rest, menu open, and at each extra width.
        const mk = (b, a, k) => [...(b.masks?.[k] || []), ...(a.masks?.[k] || [])];
        const worst = (b, a) => Math.max(pctDiff(b.rest, a.rest, mk(b, a, 'rest')), b.menu && a.menu ? pctDiff(b.menu, a.menu) : 0, ...Object.keys(a.widths).filter((w) => b.widths[w]).map((w) => pctDiff(b.widths[w], a.widths[w], mk(b, a, w))));
        let bad = worst(before, after);
        // A busy machine sometimes photographs a page before every image is painted: look again before calling it different.
        for (let k = 0; k < 2 && bad > 1; k++) {
          const b2 = await shots(base, layout, `.orig-${layout}.html`), a2 = await shots(base, layout, `${layout}.html`);
          const d2 = worst(b2, a2);
          if (d2 <= bad) { before = b2; after = a2; bad = d2; }
          r.looks = (r.looks || 1) + 1;
        }
        r.height = [before.height, after.height];
        r.diffPct = pctDiff(before.rest, after.rest, mk(before, after, 'rest'));
        if (process.env.OC_DEBUG) for (const [k, v] of [['before', before], ['after', after]]) { fs.writeFileSync(path.join(process.env.OC_DEBUG, `${layout}-${k}.png`), v.rest); if (v.menu) fs.writeFileSync(path.join(process.env.OC_DEBUG, `${layout}-${k}-menu.png`), v.menu); for (const w in v.widths) fs.writeFileSync(path.join(process.env.OC_DEBUG, `${layout}-${w}-${k}.png`), v.widths[w]); }
        if (before.menu && after.menu) r.menuDiffPct = pctDiff(before.menu, after.menu);
        r.widthDiffPct = {};
        for (const w in after.widths) if (before.widths[w]) r.widthDiffPct[w] = pctDiff(before.widths[w], after.widths[w], mk(before, after, w));
      } catch (e) {
        // This layout keeps Squarespace's stylesheets as exported; the quality check reports it.
        fs.copyFileSync(orig, path.join(stage, `${layout}.html`));
        r.error = String(e.message || e).split('\n')[0].slice(0, 300);
      }
      fs.rmSync(orig, { force: true });
    }
  } finally { srv.close(); }
  const html = ['desktop', 'mobile'].map((l) => fs.readFileSync(path.join(stage, `${l}.html`), 'utf8')).join('\n');
  let removed = 0;
  // Stylesheets and fonts nothing uses any more (Squarespace's, copied at export; its icon font, now redrawn). Lookalikes
  // for the review's Fonts step (alt-...) stay: the viewer swaps them in when chosen.
  const DEAD = process.env.PRESERVE_PLATFORM === 'shopify' ? /\.(css|woff2?|ttf|otf|js|mjs)$/ : /\.(css|woff2?|ttf|otf)$/; // Shopify prototype: the theme's scripts too
  for (const f of fs.readdirSync(path.join(stage, 'a'))) if (DEAD.test(f) && !f.startsWith('alt-') && !html.includes(f)) { fs.rmSync(path.join(stage, 'a', f)); removed++; }
  report.removedFiles = removed;
  if (!ruleOff('lateStylesheet')) { const n = lateStylesheetsOff(stage); if (n) report.lateStylesheets = n; }
  return report;
}

// A script the copy keeps can write a stylesheet link into the page as it runs (a library that adds its own
// stylesheet from a public file store: `head.innerHTML += '<link rel="stylesheet" href="...">'`). The copy has one
// stylesheet, ours, which already holds the look of everything on the page, and no file for that link to fetch; the
// text alone had the copy held for "a stylesheet of the site's left" (Capital Group, a Wolf and Whale build,
// 2026-12-23). In the script files beside the page, such a link is written as one that asks for nothing
// (rel="preserve-off"): the script runs as before, the page it writes into is unchanged, no request is made.
// -> how many links were changed. PRESERVE_OFF=lateStylesheet leaves the files alone.
export function lateStylesheetsOff(stage) {
  const dir = path.join(stage, 'a'); let n = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.m?js$/.test(f) || /\.b64\.js$/.test(f)) continue;
    const file = path.join(dir, f), t = fs.readFileSync(file, 'utf8');
    if (!/<link\b/i.test(t)) continue;
    const out = t.replace(/(<link\b[^>]*?\brel=\\?["']?)stylesheet/gi, (m, pre) => { n++; return pre + 'preserve-off'; });
    if (out !== t) fs.writeFileSync(file, out);
  }
  return n;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const r = await ownCss(process.argv[2]);
  console.log(JSON.stringify(r, null, 1));
  process.exit(0);
}

// A written value with the length or share that one of these variables holds named instead: "translate(-33.33%)" and
// --slide-pos: -33.33333333333333% give "translate(var(--slide-pos))". Left as it is where two variables hold it.
export function asStepVar(value, vars) {
  if (typeof value !== 'string' || value.startsWith('--') || value.includes('var(')) return value;
  const num = (t) => /^(-?\d*\.?\d+)(px|%|em|rem|vh|vw|deg)$/.exec(t);
  const held = vars.map(([, n, v]) => [n, num(v)]).filter(([, m]) => m && +m[1] !== 0);
  return value.replace(/(?<![\w.#-])-?\d*\.?\d+(?:px|%|em|rem|vh|vw|deg)(?![\w%])/g, (t) => {
    const a = num(t); const hit = [...new Set(held.filter(([, m]) => m[2] === a[2] && Math.abs(m[1] - a[1]) < 1e-4).map(([n]) => n))];
    return hit.length === 1 ? `var(${hit[0]})` : t; });
}
