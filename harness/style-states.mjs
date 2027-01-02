// A site's own style that knows a slide by the exact words of its style attribute:
//   li[style="transform: translate3d(0px, 0px, 0px);"] .list-item-content { opacity: 1 }
// is how a family of bought Squarespace templates lights up the slide in front and leaves the others faded (seen on a
// template shop's demo, 2026-12-31; five more saved captures carry the same rule). The saved page's slides carry other
// declarations beside that one, so the rule matched none of them, and every slide of the row stayed faded. Here each
// such look gets an attribute of its own: the page puts it on the parts that match, as they come to match, so the
// recorders see it with each step like any other attribute, and the stylesheets take it beside the site's own words (the same weight).
// PRESERVE_OFF=styleStates
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Exactly, or with the words anywhere in it; only looks that place or fade a part, which is what steps through states.
const RE = /\[style(\*?)=(?:"([^"\]]*)"|'([^'\]]*)')\](?!,\[data-st-)/g;
const PLACE = /(^|[;\s])(transform|translate|opacity)\s*:|translate(3d|x|y)?\(/i;
const name = (op, v) => 'data-st-' + crypto.createHash('md5').update(op + '=' + v).digest('hex').slice(0, 8);

// The stylesheet with each such selector joined by its attribute, and what each stands for.
export function styleStatesIn(css) {
  const states = {};
  const out = css.replace(RE, (all, op, a, b) => {
    const v = a ?? b; if (!PLACE.test(v)) return all;
    const c = name(op, v); states[c] = all; return `:is(${all},[${c}])`;
  });
  return { css: out, states };
}

// In the page: every part that matches wears the attribute, and loses it as it stops matching.
export function wearStates(states) {
  const S = Object.entries(states), was = window.__pvStates ||= {};
  for (const s of document.querySelectorAll('style')) { const t = s.textContent; let n = t; for (const [c, sel] of S) if (n.includes(sel) && !n.includes('[' + c + ']')) n = n.split(sel).join(`:is(${sel},[${c}])`); if (n !== t) s.textContent = n; }
  const put = (e) => { for (const [c, sel] of S) { const on = e.matches(sel); if (on !== e.hasAttribute(c)) { if (on) e.setAttribute(c, '1'); else e.removeAttribute(c); } } };
  const all = () => { let n = 0; for (const [, sel] of S) for (const e of document.querySelectorAll(sel)) { put(e); n++; } return n; };
  if (!was.on) { was.on = true; new MutationObserver((ms) => { for (const m of ms) if (m.type === 'attributes') put(m.target); else for (const x of m.addedNodes) if (x.nodeType === 1 && x.hasAttribute('style')) put(x); }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] }); }
  return all();
}

// Before anything is recorded: the saved stylesheets rewritten, the page's parts marked.
export async function styleStates(page, outDir, manifest) {
  const states = {};
  for (const m of Object.values(manifest)) {
    if (!m?.file || !/css/i.test(m.ct || '') || m.size > 4e6) continue;
    const f = path.join(outDir, 'raw', m.file); let css; try { css = fs.readFileSync(f, 'utf8'); } catch { continue; }
    if (!css.includes('[style')) continue;
    const r = styleStatesIn(css); if (r.css !== css) fs.writeFileSync(f, r.css);
    // (Rewritten already, for the other layout: what its attributes stand for is read back.)
    for (const x of r.css.matchAll(/:is\((\[style\*?=(?:"[^"\]]*"|'[^'\]]*')\]),\[(data-st-[0-9a-f]{8})\]\)/g)) states[x[2]] = x[1];
  }
  for (const t of await page.evaluate(() => [...document.querySelectorAll('style')].map((s) => s.textContent).filter((t) => t.includes('[style')))) Object.assign(states, styleStatesIn(t).states);
  const n = Object.keys(states).length; if (!n) return null;
  return { states: n, parts: await page.evaluate(wearStates, states) };
}
