// Every control a visitor can press, found on the page rather than from a list of widgets we already know: arrows, dots,
// play and next buttons, inside the page and inside the frames third-party widgets draw in. Each is pressed on the live
// page and on the copy, and the part around it is pictured as it moves, so the check sees what a visitor sees when they
// click (Jeremy's Vative spot check, 2026-12-11: half of his catches came from clicking — Elfsight reviews arrows that
// did nothing (BabyEase, Tortacos, Adaptive), Add to cart with no preview note (BLS), a gallery reel whose pictures
// shrank to strips while sliding (Spartan), slide dots missing on the phone (Eddie Rocket's), carousel arrows drawn
// thinner (Canberra). behavior.mjs's arrow test only knows rows the browser scrolls sideways, and only off Squarespace.)
//
// probeControls(browser, url, prof, { isCopy }) -> {
//   controls: { key: { kind, label, at, box, style, reacted, gap, idle } }   key = <frame block>|<block>|<kind>|<n>
//   counts:   { '<frame block>|<block>|<kind>': n }                         how many of each kind each part has
//   buy:      [{ label, at, note }]                                          copy only: buy buttons and whether the
//                                                                             preview note answered a press
// }
// compareControls(live, copy, prof) -> { code: [{ at, detail }] }
import { PNG } from 'pngjs';
import { PROFILES, sleep, markPromos, hideOverlays, copyOnly } from './lib.mjs';
import { ANCHOR } from './check.mjs';

const MAX_CLICKS = 12;          // controls pressed per page and layout, top to bottom, at most two of a kind per part
const PX = 48;                  // a pixel counts as changed past this sum of channel differences (behavior.mjs's)
export const CONTROL_REACT = 0.04;   // share of the part that must change after a press, beyond what it does by itself
export const GAP_MORE = 0.12;        // extra share of the part left as bare background mid-move that reads as "strips"
const TIMES = [150, 400, 800, 1600]; // ms after the press the part is pictured
const BUY = /\b(add to (cart|bag|basket)|buy( it)? now|purchase|checkout|book now|reserve)\b/i;
const NOTE = /viewing a snapshot of how this page|interactive replica of a real website|preview copy of the site/i;

const shot = async (page) => PNG.sync.read(await page.screenshot({ scale: 'css' }));
function changed(a, b, r) {
  let n = 0, c = 0;
  for (let y = Math.max(0, r.y); y < Math.min(a.height, b.height, r.y + r.h); y += 2)
    for (let x = Math.max(0, r.x); x < Math.min(a.width, b.width, r.x + r.w); x += 2) {
      const i = (y * a.width + x) * 4, j = (y * b.width + x) * 4;
      n++; if (Math.abs(a.data[i] - b.data[j]) + Math.abs(a.data[i + 1] - b.data[j + 1]) + Math.abs(a.data[i + 2] - b.data[j + 2]) > PX) c++;
    }
  return n ? c / n : 0;
}
// Share of the part that is bare background: the colour of its corners, where a slide's picture doesn't reach. A row
// whose pictures shrink to strips while it moves shows far more of it mid-move than the live row does.
function bare(a, r) {
  const px = (x, y) => { const i = (Math.min(a.height - 1, Math.max(0, y)) * a.width + Math.min(a.width - 1, Math.max(0, x))) * 4; return [a.data[i], a.data[i + 1], a.data[i + 2]]; };
  const cs = [px(r.x + 2, r.y + 2), px(r.x + r.w - 3, r.y + 2), px(r.x + 2, r.y + r.h - 3), px(r.x + r.w - 3, r.y + r.h - 3)];
  const bg = [0, 1, 2].map((k) => cs.map((c) => c[k]).sort((p, q) => p - q)[1]);
  let n = 0, c = 0;
  for (let y = Math.max(0, r.y); y < Math.min(a.height, r.y + r.h); y += 3)
    for (let x = Math.max(0, r.x); x < Math.min(a.width, r.x + r.w); x += 3) {
      const i = (y * a.width + x) * 4; n++;
      if (Math.abs(a.data[i] - bg[0]) + Math.abs(a.data[i + 1] - bg[1]) + Math.abs(a.data[i + 2] - bg[2]) <= PX) c++;
    }
  return n ? c / n : 0;
}
const r3 = (v) => +v.toFixed(3);

// Runs in each frame: marks the controls it finds and the part (widget) each one moves, and describes them.
const FIND = (start) => {
  const ARROW = /\b(arrow|next|prev|previous|forward|backward|chevron|carousel__arrow|slick-(next|prev)|swiper-button|flickity-prev-next|splide__arrow|glide__arrow)/i;
  const DOT = /\b(dot|dots|bullet|pagination|pager|indicator|slick-dots|swiper-pagination-bullet|flickity-page-dot|splide__pagination__page)/i;
  const PLAY = /\b(play|pause|mute|unmute|volume|fullscreen|full-screen)\b/i;
  const words = (e) => [e.getAttribute('aria-label'), e.getAttribute('title'), e.className?.baseVal ?? e.className, e.getAttribute('data-test'), e.id].filter(Boolean).join(' ');
  const out = []; let n = start;
  for (const e of document.querySelectorAll('button, [role="button"], a[href="#"], a[href^="javascript"], [aria-label], [class*="arrow" i], [class*="next" i], [class*="prev" i], [class*="dot" i], [class*="bullet" i], [class*="pagination" i] > *')) {
    if (e.dataset.pvCtl != null) continue;
    const r = e.getBoundingClientRect(), buy = BUYX.test((e.textContent || '').trim().slice(0, 40));
    if (r.width < 6 || r.height < 6 || r.width > (buy ? 700 : 200) || r.height > (buy ? 120 : 200)) continue;
    const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < 0.05) continue;
    if (e.closest(`header, #header, .header, nav, footer, ${buy ? '' : 'form, '}[class*="cookie" i], [class*="announcement" i], .sqs-announcement-bar, [data-pv-promo]`)) continue;
    if (e.parentElement?.closest('[data-pv-ctl]')) continue;   // the button, not the arrow drawn inside it
    if (e.querySelector('button, [role="button"], a[href]')) continue;   // a wrapper around the buttons, not one
    const w = words(e), text = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const kind = BUYX.test(text) ? 'buy' : ARROW.test(w) || /^[‹›<>←→]$/.test(text) ? (/prev|back|left/i.test(w) ? 'prev' : 'next') : DOT.test(w) ? 'dot' : PLAY.test(w) ? 'play' : null;
    if (!kind) continue;
    // The part the control moves: the nearest box around it big enough to hold a row of pictures.
    let part = e.parentElement;
    while (part && part !== document.body) { const q = part.getBoundingClientRect(); if (q.width >= 200 && q.height >= 100 && q.width * q.height >= 4 * r.width * r.height) break; part = part.parentElement; }
    if (!part || part === document.body) part = e.parentElement;
    e.dataset.pvCtl = n; part.dataset.pvCpart = part.dataset.pvCpart || n;
    // How the control is drawn: the box and the first line or shape inside it (arrows are usually an svg stroke).
    // An svg line is drawn as thick as its stroke times the svg's scale (its size over its viewBox), so both are kept.
    const shapes = [...e.querySelectorAll('path, line, polyline, polygon')], stroked = shapes.find((x) => getComputedStyle(x).stroke !== 'none');
    const g = stroked || shapes[0] || e.querySelector('svg') || e, gs = getComputedStyle(g), svg = e.querySelector('svg');
    const sr = svg?.getBoundingClientRect(), vb = svg?.viewBox?.baseVal, scale = sr && vb?.width ? sr.width / vb.width : 1;
    let op = 1; for (let a = e; a && a !== document.body; a = a.parentElement) op *= +getComputedStyle(a).opacity;
    const style = { color: s.color, background: s.backgroundColor, w: Math.round(r.width), h: Math.round(r.height), stroke: gs.stroke, strokeWidth: +((parseFloat(gs.strokeWidth) || 0) * scale).toFixed(2), fill: gs.fill, opacity: +op.toFixed(2) };
    const at = window.__preserveAnchor ? window.__preserveAnchor(e) : { blockId: 'frame' };
    // Grouped by section, which the copy keeps as the live page has it (a list section's items get new ids in the copy).
    const group = e.closest('section[data-section-id]')?.getAttribute('data-section-id') || at.blockId;
    out.push({ n, kind, group, label: (text || w).slice(0, 60), at, part: +part.dataset.pvCpart, y: r.top + scrollY, style });
    n++;
  }
  return out;
};

async function open(browser, url, prof, isCopy) {
  const ctx = await browser.newContext({ ...PROFILES[prof].context, ignoreHTTPSErrors: true });
  if (isCopy) await copyOnly(ctx);
  await ctx.addInitScript(ANCHOR);
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (!isCopy) { await page.evaluate(markPromos).catch(() => 0); await hideOverlays(page).catch(() => {}); }
  await page.addStyleTag({ content: 'html,body{scroll-behavior:auto!important}' }).catch(() => {});
  const vh = await page.evaluate(() => innerHeight), H = await page.evaluate(() => document.documentElement.scrollHeight);
  // Through the page once, slowly enough for widgets that load when scrolled near (Elfsight reviews, Tortacos), then
  // a moment for them to draw.
  for (let y = 0; y < H; y += Math.round(vh * 0.7)) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await sleep(400); }
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => scrollTo(0, 0)); await sleep(2000);
  return { ctx, page };
}

export { open as openForControls, FIND };
export async function probeControls(browser, url, prof, { isCopy = false } = {}) {
  const out = { controls: {}, counts: {}, buy: [] };
  let ctx;
  try {
    const o = await open(browser, url, prof, isCopy); ctx = o.ctx; const page = o.page;
    // Every frame on the page: a widget's frame is keyed by the block it sits in, so the same widget matches on both sides.
    const found = [];
    for (const f of page.frames()) {
      let fkey = 'page';
      if (f !== page.mainFrame()) {
        const fe = await f.frameElement().catch(() => null); if (!fe) continue;
        const vis = await fe.boundingBox().catch(() => null); if (!vis || vis.width < 100 || vis.height < 60) continue;
        fkey = await fe.evaluate((e) => (window.__preserveAnchor ? window.__preserveAnchor(e).blockId : 'frame')).catch(() => 'frame');
        await f.evaluate(`window.BUYX = ${BUY}`).catch(() => {});
      } else await f.evaluate(`window.BUYX = ${BUY}`).catch(() => {});
      const list = await f.evaluate(FIND, found.length).catch(() => []);
      for (const c of list) found.push({ ...c, frame: f, fkey });
    }
    // Keys: frame, block, kind and the control's place among that block's controls of the kind, top to bottom.
    found.sort((a, b) => a.y - b.y);
    const seen = {};
    for (const c of found) {
      const base = `${c.fkey}|${c.group || 'page'}|${c.kind}`;
      c.key = `${base}|${(seen[base] = (seen[base] ?? -1) + 1)}`;
      out.counts[base] = (out.counts[base] || 0) + 1;
    }
    const before = page.url();
    // Links pressed while probing must not leave the page (the live site's arrows are sometimes links).
    const hold = async (f) => f.evaluate(() => { if (window.__pvHold) return; window.__pvHold = 1; addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (a && !/^#|^javascript/.test(a.getAttribute('href') || '')) e.preventDefault(); }, true); }).catch(() => {});
    const perPart = {}; let clicks = 0;
    for (const c of found) {
      out.controls[c.key] = { kind: c.kind, label: c.label, at: c.at, style: c.style };
      if (c.kind === 'buy') {
        // A buy button is never pressed on the live site. In the copy it must answer with the preview note.
        if (isCopy) {
          const h = await c.frame.$(`[data-pv-ctl="${c.n}"]`); if (!h) continue;
          await h.scrollIntoViewIfNeeded().catch(() => {}); await sleep(300);
          await h.click({ timeout: 3000, force: true }).catch(() => {}); await sleep(700);
          const note = page.url() === before && await page.locator(`text=${NOTE}`).first().isVisible().catch(() => false);
          out.buy.push({ label: c.label, at: c.at, note });
          await page.keyboard.press('Escape').catch(() => {}); await page.evaluate(() => document.querySelector('#preserve-replica-note, [data-preserve-replica]')?.remove()).catch(() => {});
        }
        continue;
      }
      const pk = `${c.fkey}|${c.part}|${c.kind === 'prev' ? 'next' : c.kind}`;
      if (clicks >= MAX_CLICKS || (perPart[pk] = (perPart[pk] || 0) + 1) > 1) continue;
      const h = await c.frame.$(`[data-pv-ctl="${c.n}"]`), p = await c.frame.$(`[data-pv-cpart="${c.part}"]`);
      if (!h || !p) continue;
      await p.scrollIntoViewIfNeeded().catch(() => {}); await h.scrollIntoViewIfNeeded().catch(() => {}); await sleep(800);
      const bb = await p.boundingBox().catch(() => null), vp = page.viewportSize();
      if (!bb) continue;
      const box = { x: Math.max(0, Math.round(bb.x)), y: Math.max(0, Math.round(bb.y)), w: Math.round(Math.min(bb.width, vp.width - Math.max(0, bb.x))), h: Math.round(Math.min(bb.height, vp.height - Math.max(0, bb.y))) };
      if (box.w < 60 || box.h < 30) continue;
      await hold(c.frame);
      const a = await shot(page); await sleep(TIMES.at(-1)); const b = await shot(page);
      const idle = changed(a, b, box);
      await h.click({ timeout: 3000, force: true }).catch(() => {}); clicks++;
      const pics = []; let t = 0;
      for (const ms of TIMES) { await sleep(ms - t); t = ms; pics.push(await shot(page)); }
      if (page.url() !== before) { await page.goBack().catch(() => {}); await sleep(1500); }
      const after = changed(b, pics.at(-1), box), moved = Math.max(...pics.map((q) => changed(b, q, box)));
      const gap = Math.max(...pics.slice(0, -1).map((q) => bare(q, box))) - Math.max(bare(b, box), bare(pics.at(-1), box));
      Object.assign(out.controls[c.key], { box, idle: r3(idle), reacted: r3(Math.max(after, moved)), gap: r3(gap) });
      await page.keyboard.press('Escape').catch(() => {});
    }
  } catch (e) { out.error = String(e.message || e).slice(0, 300); }
  finally { await ctx?.close().catch(() => {}); }
  return out;
}

// The copy against the live page, control by control.
//   control-does-nothing      pressing it changes its part on the live page, not in the copy
//   control-moves-differently the part shows much more bare background mid-move in the copy (pictures shrunk to strips)
//   control-missing           a kind of control a part has on the live page (slide dots, arrows) is gone in the copy
//   control-looks-different   the control is drawn differently: its line thinner or thicker, another colour, another size
//   buy-button-no-note        a buy button in the copy answers a press with nothing (no preview note)
export function compareControls(live, copy, prof) {
  const lost = { 'control-does-nothing': [], 'control-moves-differently': [], 'control-missing': [], 'control-looks-different': [], 'buy-button-no-note': [] };
  if (!live || !copy || live.error || copy.error) return lost;
  const where = (k) => k.split('|').slice(0, 2).filter((x) => x !== 'page').join(' in ') || 'the page';
  for (const [k, l] of Object.entries(live.controls || {})) {
    const c = copy.controls?.[k];
    if (!c) continue;
    const at = c.at || l.at || { blockId: k.split('|')[1] };
    if (l.reacted != null && c.reacted != null && l.idle < 0.02 && l.reacted >= CONTROL_REACT && c.idle < 0.02 && c.reacted < l.reacted / 3)
      lost['control-does-nothing'].push({ at, detail: `${prof}: pressing ${l.kind} "${l.label}" in ${where(k)} moves it on the live page (${Math.round(l.reacted * 100)}%), not in the copy (${Math.round(c.reacted * 100)}%)` });
    else if (l.gap != null && c.gap != null && c.reacted >= CONTROL_REACT && c.gap - Math.max(0, l.gap) >= GAP_MORE)
      lost['control-moves-differently'].push({ at, detail: `${prof}: after pressing ${l.kind} in ${where(k)}, ${Math.round(c.gap * 100)}% of the part shows bare background mid-move in the copy, ${Math.round(Math.max(0, l.gap) * 100)}% on the live page` });
    const ls = l.style || {}, cs = c.style || {};
    const thin = ls.strokeWidth > 0 && cs.strokeWidth > 0 && Math.abs(ls.strokeWidth - cs.strokeWidth) / ls.strokeWidth > 0.25;
    const size = Math.abs((ls.w || 0) - (cs.w || 0)) > Math.max(4, 0.2 * (ls.w || 0)) || Math.abs((ls.h || 0) - (cs.h || 0)) > Math.max(4, 0.2 * (ls.h || 0));
    const paint = (ls.color !== cs.color && ls.stroke === 'none') || ls.background !== cs.background || (ls.stroke !== 'none' && ls.stroke !== cs.stroke);
    const faint = Math.abs((ls.opacity ?? 1) - (cs.opacity ?? 1)) > 0.3;
    const base = k.split('|').slice(0, 3).join('|');
    if ((thin || size || paint || faint) && !lost['control-looks-different'].some((x) => x.base === base)) lost['control-looks-different'].push({ base, at, detail: `${prof}: ${l.kind} in ${where(k)} is drawn differently (${[thin && `line ${ls.strokeWidth} vs ${cs.strokeWidth}`, size && `size ${ls.w}x${ls.h} vs ${cs.w}x${cs.h}`, paint && 'colour', faint && `seen at ${Math.round((ls.opacity ?? 1) * 100)}% vs ${Math.round((cs.opacity ?? 1) * 100)}%`].filter(Boolean).join(', ')})` });
  }
  for (const [k, n] of Object.entries(live.counts || {})) {
    if (k.endsWith('|buy') || k.endsWith('|play')) continue;
    const m = copy.counts?.[k] || 0;
    if (m === 0 && n >= (k.endsWith('|dot') ? 2 : 1)) lost['control-missing'].push({ at: { blockId: k.split('|')[1] }, detail: `${prof}: ${where(k)} has ${n} ${k.split('|')[2]} control(s) on the live page, none in the copy` });
  }
  for (const b of copy.buy || []) if (!b.note) lost['buy-button-no-note'].push({ at: b.at, detail: `${prof}: "${b.label}" does nothing in the copy instead of showing the preview note` });
  return lost;
}
