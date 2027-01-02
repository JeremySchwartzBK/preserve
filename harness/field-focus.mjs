// How a field looks while it is being typed in. At rest no rule with ":focus" applies, so our stylesheet had none, and the
// browser drew its own dark frame round a field the site leaves plain, or nothing where the site draws a line of its own
// (Little Amps' search box, Shopify, 2027-01-01). Each field is put in that state in turn, as the browser's own
// inspector does, so one inside a shut menu is read too. Noted: the field itself (its frame always, since without a rule
// the browser draws one), the parts after it (a label that makes way), and the boxes round it.
// -> [{ x: field, how: 'self' | 'after' | 'within', sub: part that changes, box, ps, seen: shown for the keyboard only, d: [[name, value, important]] }], by data-pz
const FIELDS = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]):not([type=range]):not([type=file]),textarea,select';
const LOOKS = ['outline-style', 'outline-width', 'outline-color', 'outline-offset', 'box-shadow', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'background-color', 'color', 'opacity', 'transform', 'font-size', 'letter-spacing', 'top', 'left', 'margin-top', 'margin-left'];
export async function fieldFocus(page, cdp, rootId, { max = 40 } = {}) {
  const out = [], list = await page.evaluate(([F, max]) => [...document.querySelectorAll(F)].filter((e) => e.hasAttribute('data-pz')).slice(0, max).map((e) => {
    const up = []; for (let p = e.parentElement; p && p !== document.body && p.tagName !== 'FORM' && up.length < 3; p = p.parentElement) if (p.hasAttribute('data-pz')) up.push(+p.getAttribute('data-pz'));
    return { x: +e.getAttribute('data-pz'), up, seen: e.tagName === 'SELECT' };
  }), [FIELDS, max]);
  if (!list.length) return out;
  const read = (x, up) => page.evaluate(([x, up, LOOKS]) => {
    const at = (i) => document.querySelector(`[data-pz="${i}"]`), e = at(x), got = [], seen = new Set();
    const add = (n, how, box) => { const i = n.getAttribute('data-pz'); if (i == null || seen.has(n)) return; seen.add(n);
      for (const ps of ['', '::before', '::after']) { const c = getComputedStyle(n, ps || null); if (ps && /^(none|normal)$/.test(c.content)) continue; got.push({ how, sub: +i, box, ps, v: LOOKS.map((p) => c.getPropertyValue(p)) }); } };
    add(e, 'self'); for (let n = e.nextElementSibling, k = 0; n && k < 6; n = n.nextElementSibling, k++) add(n, 'after');
    for (const b of up) { const n = at(b); add(n, 'within', b); for (const c of [...n.children].slice(0, 8)) if (!c.contains(e)) add(c, 'within', b); }
    return got;
  }, [x, up, LOOKS]);
  const node = async (i) => (await cdp.send('DOM.querySelector', { nodeId: rootId, selector: `[data-pz="${i}"]` })).nodeId;
  await page.evaluate(() => { const s = document.createElement('style'); s.id = 'pv-ff-quiet'; s.textContent = '*,*::before,*::after{transition:none!important}'; document.documentElement.append(s); });
  try {
    for (const f of list) {
      const was = await read(f.x, f.up), ids = [[await node(f.x), ['focus', 'focus-visible', 'focus-within']]];
      for (const u of f.up) ids.push([await node(u), ['focus-within']]);
      if (ids.some(([n]) => !n)) continue;
      for (const [nodeId, forcedPseudoClasses] of ids) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses });
      const now = await read(f.x, f.up);
      for (const [nodeId] of ids) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
      const key = (r) => `${r.sub}${r.ps}`, before = new Map(was.map((r) => [key(r), r.v]));
      for (const r of now) {
        const b = before.get(key(r)); if (!b) continue;
        let d = LOOKS.map((p, i) => [p, r.v[i], i]).filter(([, v, i]) => v !== b[i]);
        if (r.how === 'self' && !r.ps) { const frame = r.v[0] === 'none' ? [['outline-style', 'none']] : LOOKS.slice(0, 4).map((p, i) => [p, r.v[i]]); d = [...frame, ...d.filter(([p]) => !p.startsWith('outline'))]; }
        if (d.length) out.push({ x: f.x, how: r.how, sub: r.sub, box: r.box, ps: r.ps, seen: f.seen, d: d.map(([p, v]) => [p, v, '']) });
      }
    }
  } finally { await page.evaluate(() => document.getElementById('pv-ff-quiet')?.remove()).catch(() => {}); }
  return out;
}
