// Whatever a fix wrote into a copy, contact details go back to placeholders before the fix counts (fix-pins.mjs
// rescrub). A first-copy fix once wrote a site's real email address and phone numbers back over the placeholders,
// because the live page shows the real ones and the fix made the copy match it.
// Usage: node test-fix-rescrub.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rescrub } from './fix-pins.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rescrub-'));
const page = (extra) => `<!doctype html><html><body><p>Email: name@yourcompany.com</p><p>Phone: (555) 555-0100</p>${extra}<script>var keep = 'a@b';</script></body></html>`;
fs.writeFileSync(path.join(dir, 'desktop.html'), page('<p>Write to <a href="mailto:frontdesk@example-clinic.com">frontdesk@example-clinic.com</a> or call <a href="tel:+12125550187">(212) 555-0187</a>.</p>'));
fs.writeFileSync(path.join(dir, 'mobile.html'), page(''));
const before = fs.readFileSync(path.join(dir, 'mobile.html'), 'utf8');
const n = rescrub(dir, 'https://www.example-clinic.com/');
assert.ok(n >= 2, `the email address and the phone number were put back (${n})`);
const d = fs.readFileSync(path.join(dir, 'desktop.html'), 'utf8');
assert.doesNotMatch(d, /frontdesk|example-clinic\.com|212\) 555-0187|12125550187/, 'no real detail is left, in the text or in the links');
assert.match(d, /name@yourcompany\.com/); assert.match(d, /\(555\) 555-0100/);
assert.equal(fs.readFileSync(path.join(dir, 'mobile.html'), 'utf8'), before, 'a page that held only placeholders is not touched');
assert.equal(rescrub(dir, 'https://www.example-clinic.com/'), 0, 'a second pass finds nothing to do');
fs.rmSync(dir, { recursive: true, force: true });
console.log('fix rescrub: ok');
