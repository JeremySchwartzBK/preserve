# Streets named in two words and Austrian stair/door numbers are replaced whole (pii.py EU_STREET; tailg.at,
# 2026-12-11: "Landstr. Hauptstr. 13/3/36, 1030 Wien" came out as "Landstr. 123 Main Street/3/36, 12345 Anytown" and
# the copy was held for an address it could not rewrite). Usage: python3 test-pii-street.py
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pii
def run(t):
    out, found = pii.strip('<p>' + t + '</p>', 'example.com')
    return out[3:-4], [v for k, v in found if k == 'unhandled-address']
for t in ['Landstr. Hauptstr. 13/3/36, 1030 Wien', 'Landstraßer Hauptstraße 13/3/36, 1030 Wien', 'Berliner Straße 5, 10115 Berlin',
          'Mariahilfer Str. 12a, 1070 Wien', 'Körnerstr. 19, 50823 Köln', 'Hauptplatz 4/2, 8010 Graz']:
    out, left = run(t)
    assert out == '123 Main Street, 12345 Anytown' and not left, (t, out, left)
# Text that only looks like one stays: a place in a ranking, a year, a fraction.
for t in ['Platz 1 von 20', 'Seit 2019 in Berlin', 'Unser Weg seit 1990', 'Teil 3/4 der Serie']:
    out, left = run(t)
    assert out == t and not left, (t, out, left)
# A postcode shape in small letters is a name, not a postcode (Bridgewater's "P2P 1x1 Promo Card", 2026-12-23);
# the real ones in capitals are still held.
for t in ['P2P 1x1 Promo Card', 'P2P 16:9', 'Layout a1b 2c3']:
    out, left = run(t)
    assert out == t and not left, (t, out, left)
for t in ['Visit us at M5V 3L9 Toronto', 'Office SW1A 1AA']:
    out, left = run(t)
    assert out != t or left, (t, out, left)
print('pii street: ok')
