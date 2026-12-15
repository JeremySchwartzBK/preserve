# The closest free font to one of a studio's brand fonts (brand settings, fonts; Jeremy 2026-12-15): for a font the
# studio can't use on the Tour as it is (an Adobe font with no Adobe connection, or a font uploaded to its site that it
# won't vouch for), the free family from lookalike-pool.json whose letters run closest in width and height and look
# alike. The same measures and scoring as google-fonts.py's lookalikes for Preserves (shape_of, run_ratio,
# pick_family there; that file runs as a script, so they can't be imported from it).
#
#   python3 brand-font-match.py <font file> <family name>   prints {"kind": "sans", "substitute": "Work Sans"}
import json, math, os, re, sys
from fontTools.ttLib import TTFont
from font_style import style_of, style_distance

POOL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lookalike-pool.json')))
FREQ = dict(zip(' etaoinshrdlcumwfgypbvkjxqz', (18, 12.7, 9.1, 8.2, 7.5, 7.0, 6.7, 6.3, 6.1, 6.0, 4.3, 4.0, 2.8, 2.8, 2.4,
                                                 2.4, 2.2, 2.0, 2.0, 1.9, 1.5, 1.0, 0.8, 0.15, 0.15, 0.1, 0.07)))
UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
FALLBACK = {'sans': 'Inter', 'serif': 'Source Serif 4', 'mono': 'Roboto Mono', 'script': 'Dancing Script', 'pixel': 'Pixelify Sans'}

def kind_of(f, family):
    name = family.lower()
    if re.search(r'pixel|bitmap|8-?bit', name): return 'pixel'
    if re.search(r'mono|code|typewriter', name): return 'mono'
    if re.search(r'script|hand|brush|signature|callig', name): return 'script'
    if re.search(r'sans|grotesk|grotesque|gothic', name): return 'sans'
    if re.search(r'serif|garamond|goudy|didot|bodoni|baskerville|caslon|times|georgia|antiqua|roman|slab', name): return 'serif'
    try:
        p = f['OS/2'].panose
        if f['post'].isFixedPitch or p.bProportion == 9: return 'mono'
        if p.bFamilyType == 3: return 'script'
        if p.bFamilyType == 2 and 2 <= p.bSerifStyle <= 10: return 'serif'
        st = style_of(f)
        if st.get('serif') and st['serif'] > 1.4: return 'serif'
    except Exception: pass
    return 'sans'

def shape_of(f):
    from fontTools.pens.boundsPen import BoundsPen
    cm, hm, upem, gs = f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm, f.getGlyphSet()
    def top(c):
        if ord(c) not in cm: return 0
        p = BoundsPen(gs); gs[cm[ord(c)]].draw(p)
        return p.bounds[3] / upem if p.bounds else 0
    return {'adv': {c: hm[cm[ord(c)]][0] / upem for c in list(FREQ) + list(UPPER) if ord(c) in cm}, 'xh': top('x'), 'ch': top('H'), 'style': style_of(f)}

def run_ratio(a, b, chars, weights=None):
    both = [c for c in chars if c in a['adv'] and c in b['adv'] and a['adv'][c] and b['adv'][c]]
    if len(both) < 4: return None
    w = weights or {}
    return sum(a['adv'][c] * w.get(c, 1) for c in both) / sum(b['adv'][c] * w.get(c, 1) for c in both)

def ln(x): return abs(math.log(x)) if x and x > 0 else 0

def pick(kind, orig):
    best = None
    for fam, p in POOL.items():
        if p['kind'] != kind or p.get('width'): continue  # one width of a family is not a family a studio can pick
        lo, up = run_ratio(orig, p, FREQ, FREQ), run_ratio(orig, p, UPPER)
        if lo is None and up is None: continue
        d = 1.0 * ln(lo or up) + 0.5 * ln(up or lo)
        if orig['xh'] and p['xh']: d += 0.5 * ln(orig['xh'] / p['xh'])
        if orig['ch'] and p['ch']: d += 0.3 * ln(orig['ch'] / p['ch'])
        d += 0.35 * style_distance(orig.get('style') or {}, p.get('style') or {})
        if not best or d < best[0]: best = (d, fam)
    return best and best[1]

if __name__ == '__main__':
    path, family = sys.argv[1], sys.argv[2]
    try:
        f = TTFont(path)
        kind = kind_of(f, family)
        sub = pick(kind, shape_of(f)) or FALLBACK.get(kind, 'Inter')
    except Exception as e:
        kind, sub = 'sans', 'Inter'
    print(json.dumps({'kind': kind, 'substitute': sub}))
