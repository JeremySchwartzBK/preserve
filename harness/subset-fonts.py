# Shrinks large web fonts in an exported copy to the characters the copy uses (plus ASCII and common punctuation).
# A copy is frozen, so its text never changes; kosa's 213 KB display font drops to a fraction of that.
# Usage: python3 subset-fonts.py <outRoot>/<site> [<another page's folder> ...]
# With several folders (the pages of one copy, each with its own a/), every font is cut to the text of all of them, so a
# font file stored once for the whole copy has every character any page needs, and comes out the same on every page.
import sys, os, re, html, glob, struct, subprocess, hashlib, shutil
# Browsers check a web font before they use it, and throw away a table that breaks the rules, here the old pair-spacing
# table ('kern') when its pairs are out of order. Cutting the font puts the pairs in order, so the copy spaced letters the
# live page does not, and a headline in an uploaded font took two lines instead of three (2026-12-31). Such a table is
# left out of the cut font too. PRESERVE_OFF=badKernOut
def kern_refused(path):
    if 'badKernOut' in re.split(r'[\s,]+', os.environ.get('PRESERVE_OFF', '')): return False
    try:
        from fontTools.ttLib import TTFont
        r = TTFont(path, lazy=True).reader
        if 'kern' not in r.keys(): return False
        k = r['kern']; ver, n = struct.unpack('>HH', k[:4]); at = 4
        if ver: return False
        for _ in range(n):
            _, size, cov = struct.unpack('>HHH', k[at:at + 6])
            if cov >> 8 == 0:
                np = struct.unpack('>H', k[at + 6:at + 8])[0]; last = -1
                for i in range(np):
                    pair = struct.unpack('>I', k[at + 14 + 6 * i:at + 18 + 6 * i])[0]
                    if pair <= last: return True
                    last = pair
            at += size
    except Exception: return False
    return False
sites = sys.argv[1:]
site = sites[0]
text = set()
# Text of every page of the copy, so a shared font keeps every character any page needs.
htmls = sorted(f for s in sites for f in glob.glob(os.path.join(s, '**', '*.html'), recursive=True))
for f in htmls:
    h = open(f, encoding='utf8').read()
    h = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', h, flags=re.S)
    body = html.unescape(re.sub(r'<[^>]+>', ' ', h))
    attrs = ' '.join(html.unescape(v) for v in re.findall(r'(?:alt|placeholder|value|aria-label|title)="([^"]*)"', h))
    text.update(body + attrs)
# CSS generated content, e.g. content: "→"
for css in [f for s in sites for f in glob.glob(os.path.join(s, 'a', '*.css'))] + htmls:
    for m in re.findall(r'content:\s*"([^"]*)"', open(css, encoding='utf8', errors='ignore').read()):
        text.update(re.sub(r'\\([0-9a-fA-F]{1,6})\s?', lambda e: chr(int(e.group(1), 16)), m).replace('\\', ''))
text.update(chr(c) for c in range(0x20, 0x7f))
text.update('‘’“”–—…•·©®™°€£×→←↑↓ ')
text.update(''.join(text).upper() + ''.join(text).lower())
tf = os.path.join(site, '.subset-text.txt'); open(tf, 'w', encoding='utf8').write(''.join(sorted(text)))
saved = 0
done = {}  # the same font file on another page is cut once: its bytes -> the cut file (None if cutting didn't help)
for f in [f for s in sites for f in sorted(glob.glob(os.path.join(s, 'a', '*')))]:
    ext = f.rsplit('.', 1)[-1]
    if ext not in ('woff2', 'woff', 'ttf', 'otf') or os.path.getsize(f) < 30000: continue
    key = hashlib.sha1(open(f, 'rb').read()).hexdigest()
    if key in done:
        if done[key]: shutil.copyfile(done[key], f)
        continue
    out = f + '.sub'
    r = subprocess.run([sys.executable, '-m', 'fontTools.subset', f, f'--text-file={tf}', '--layout-features=*', '--flavor=' + ('woff2' if ext in ('woff2', 'ttf', 'otf') else 'woff'), '--no-hinting', '--desubroutinize', *(['--drop-tables+=kern'] if kern_refused(f) else []), f'--output-file={out}'], capture_output=True, text=True)
    if r.returncode == 0 and os.path.exists(out) and os.path.getsize(out) < os.path.getsize(f):
        saved += os.path.getsize(f) - os.path.getsize(out); print(os.path.basename(f), os.path.getsize(f) // 1024, '->', os.path.getsize(out) // 1024, 'KB'); os.replace(out, f)
        done[key] = f
    else:
        done[key] = None
        if os.path.exists(out): os.remove(out)
os.remove(tf)
print('saved', saved // 1024, 'KB')
