# A stand-in email is never longer than the owner's address, so it can't wrap onto another line where the owner's fit
# (pii.py email_for; Fred's Eatery, Dec 7 audit). Usage: python3 test-pii-email.py
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pii
assert pii.email_for('info@fredseatery.com') == 'name@example.com'
assert pii.email_for('jeremy@mycompany.com.au') == 'name@yourcompany.com'
assert pii.email_for('hi@jo.co') == 'hi@example.com'
for o in ['info@fredseatery.com', 'studio@abcdefghijk.com', 'a@bb.cc', 'hello@x.studio']:
    e = pii.email_for(o)
    assert len(e) < len(o) or e == pii.EMAIL_SHORT[-1], (o, e)
print('pii email length: ok')
