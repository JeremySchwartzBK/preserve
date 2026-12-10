# A lookalike font is fitted to the font it replaces, capitals included (gap 159: a site title set in capitals came out
# about 6% wider than live, because the lookalike's lowercase letters ran as long as the original's and its capitals
# didn't). Here the "original" is one of our own fonts with its capitals made 8% narrower, and the lookalike is the
# same font unchanged: after fitting, a line in capitals and a line in lowercase both run as long as the original's.
# A lookalike whose capitals already match is left with no capitals step.
# Usage: python3 test-fit-capitals.py
import os, sys, json, runpy, shutil, tempfile
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '..', 'platform', 'fonts', 'newsreader.woff2')
site = tempfile.mkdtemp(prefix='fitcaps-')
os.makedirs(os.path.join(site, 'raw'))
shutil.copy(FONT, os.path.join(site, 'raw', 'f1'))
json.dump({'https://example.test/own.woff2': {'file': 'f1', 'ct': 'font/woff2', 'status': 200}}, open(os.path.join(site, 'manifest.json'), 'w'))
sys.argv = ['google-fonts.py', site]
g = runpy.run_path(os.path.join(HERE, 'google-fonts.py'))
fit, OUT = g['fit'], g['OUT']

def narrow_caps(src, dst, k):
    t = TTFont(src); cm = t.getBestCmap(); glyf, hm = t['glyf'], t['hmtx']
    for cp, name in cm.items():
        if not ('A' <= chr(cp) <= 'Z'): continue
        gl = glyf[name]
        if gl.numberOfContours > 0:
            gl.coordinates.scale((k, 1)); gl.recalcBounds(glyf)
        hm[name] = (round(hm[name][0] * k), getattr(gl, 'xMin', 0))
    t.save(dst)

def run(path, s):
    t = TTFont(path); cm = t.getBestCmap(); hm = t['hmtx']
    return sum(hm[cm[ord(c)]][0] for c in s if ord(c) in cm) / t['head'].unitsPerEm

CAPS, LOWER = 'THE PRESERVED HOUSE', 'the preserved house'
orig = os.path.join(site, 'orig.ttf')
narrow_caps(FONT, orig, 0.92)
shutil.copy(FONT, os.path.join(OUT, 'look.woff2'))
rec = fit({'family': 'Look', 'file': 'look.woff2'}, orig)
new = os.path.join(OUT, rec['file'])
assert 'caps' in rec['fit'], rec
before = run(FONT, CAPS) / run(orig, CAPS)
after = run(new, CAPS) / run(orig, CAPS)
assert before > 1.04, before
assert abs(after - 1) < 0.02, f'capitals run {after:.3f} of the original'
assert abs(run(new, LOWER) / run(orig, LOWER) - 1) < 0.01, 'lowercase unchanged'

shutil.copy(FONT, os.path.join(OUT, 'same.woff2'))
rec2 = fit({'family': 'Same', 'file': 'same.woff2'}, FONT)
assert 'caps' not in rec2['fit'], rec2
shutil.rmtree(site)
print(f'fit-capitals: ok (capitals {before:.3f} -> {after:.3f} of the original)')
