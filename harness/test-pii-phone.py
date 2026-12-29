# Phone numbers written with their country's leading 0 are replaced too (pii.py NATIONAL_PHONE); dates, prices and
# other runs of digits are left alone. Usage: python3 test-pii-phone.py
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pii
def run(t):
    text, _, found = pii.make('example.com')
    return text(t), [v for k, v in found if k == 'phone']
for n in ['01483 222022', '(02) 9999 9999', '01 23 45 67 89', '0412 345 678', '020 7946 0958', '030-123 4567', '0800 123 456']:
    out, found = run('Call us on ' + n + ' today')
    assert found == [n], (n, out, found)
    assert not any(c in out for c in '123456789'), (n, out)
    assert len(out) == len('Call us on ' + n + ' today'), 'the stand-in takes the same room'
for keep in ['Open 01.12.2026 to 05.12.2026', 'From 09 30 to 17 00', 'Only 0.50 each', 'Item 0042 153', 'Ref 00 1234', '10 000 000 000 stars', 'Score 0 12 34', 'Est. 2004 2010 2016']:
    out, found = run(keep)
    assert out == keep and not found, (keep, out, found)
out, found = run('Tel: +44 1483 222022 or (212) 736-5000')
assert len(found) == 2 and '222022' not in out and '736' not in out, (out, found)
# A number the page names as one is replaced whatever its country's way of writing it (an Italian or Spanish mobile).
for t, n in [('Cellulare: 379 2271525', '379 2271525'), ('Mob. 612 34 56 78', '612 34 56 78'), ('WhatsApp 3792271525', '3792271525'), ('Tel: 912 345 678', '912 345 678'), ('VIBER 695 1112220', '695 1112220')]:
    out, found = run(t)
    assert found == [n] and len(out) == len(t) and not any(c in out for c in '123456789'), (t, out, found)
for keep in ['Phone 15 cases', 'Mobile 2024 - 2026', 'Call 24 7', 'Handy 1200 ml', 'iPhone 14 1234567', 'Fax 12.05.2026', 'Hotel 912 345 678', 'Phone case, 120 000 sold']:
    out, found = run(keep)
    assert out == keep and not found, (keep, out, found)
out, found = run('Phone: (212) 736-5000'); assert len(found) == 1, (out, found)
print('pii phone: ok')
