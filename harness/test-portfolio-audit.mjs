// The portfolio audit's safety checks and verdict rules, with no browser and no key. Run: node test-portfolio-audit.mjs
import assert from 'node:assert/strict';
import { refuseRequest } from './net-guard.mjs';
import { decide, goneProof, lockedPage, platformOf } from './audit-judge.mjs';

// Every request: public addresses only.
const fake = (map) => async (h) => { if (!(h in map)) throw Object.assign(new Error('nx'), { code: 'ENOTFOUND' }); return map[h].map((address) => ({ address, family: address.includes(':') ? 6 : 4 })); };
const look = fake({ 'site.com': ['198.49.23.181'], 'evil.com': ['127.0.0.1'], 'meta.com': ['169.254.169.254'], 'mix.com': ['8.8.8.8', '10.1.2.3'], 'v6.com': ['::1'] });
assert.equal(await refuseRequest('https://site.com/a.jpg', look), null);
assert.match(await refuseRequest('https://evil.com/', look), /private/);
assert.match(await refuseRequest('https://meta.com/latest', look), /private/);
assert.match(await refuseRequest('https://mix.com/', look), /private/, 'any private answer refuses');
assert.match(await refuseRequest('https://v6.com/', look), /private/);
assert.match(await refuseRequest('http://127.0.0.1/', look), /private/);
assert.match(await refuseRequest('http://[::ffff:10.0.0.1]/', look), /private/);
assert.match(await refuseRequest('http://169.254.169.254/latest/meta-data/', look), /private/);
assert.match(await refuseRequest('http://localhost:3000/', look), /port|local/);
assert.match(await refuseRequest('http://db.internal/', look), /local/);
assert.match(await refuseRequest('http://intranet/', look), /local/);
assert.match(await refuseRequest('https://site.com:8443/', look), /port/);
assert.match(await refuseRequest('https://u:p@site.com/', look), /sign-in/);
assert.match(await refuseRequest('file:///etc/passwd', look), /scheme/);
assert.match(await refuseRequest('ftp://site.com/', look), /scheme/);
assert.equal(await refuseRequest('data:image/png;base64,AAAA', look), null);
assert.equal(await refuseRequest('https://nowhere-at-all.com/', look), null, 'a name that does not resolve is left to the browser to fail');

// Gone: facts we can show.
assert.match(goneProof({ dns: 'nxdomain' }), /no longer exists/);
assert.match(goneProof({ title: 'Website Expired', text: 'This site has expired. Squarespace', status: 200 }), /expired/);
assert.match(goneProof({ title: 'example.com', text: 'This domain is for sale! Buy this domain today.', status: 200 }), /parked/);
assert.equal(goneProof({ title: 'Studio', text: 'Welcome to our bakery. We sell bread.', status: 200 }), null);
assert.equal(goneProof({ status: 404, retryStatus: 200 }), null, 'one 404 then a page is not gone');
assert.match(goneProof({ status: 404, retryStatus: 404 }), /not found/);
assert.equal(goneProof({ title: 'Domains for sale guide', text: 'x'.repeat(5000) + ' buy this domain' }), null, 'a long real page mentioning domains is not parked');
assert.match(lockedPage({ squarespace: true, title: 'Site', text: 'This site is password protected. Enter password' }), /password/);

// The cautious rules.
const base = { liveUrl: 'https://a.com/', check: { status: 200, finalUrl: 'https://a.com/' }, launch: { source: 'portfolio' } };
const L = (verdict, confidence, reason = 'r') => ({ verdict, confidence, reason, changes: [] });
assert.equal(decide({ ...base, look: L('same_design', 'high') }).category, 'intact');
assert.equal(decide({ ...base, look: L('same_design_small_changes', 'medium') }).category, 'small_changes');
assert.equal(decide({ ...base, look: L('redesigned', 'high'), second: L('redesigned', 'high') }).category, 'redesigned');
assert.equal(decide({ ...base, look: L('redesigned', 'high'), second: L('same_design_small_changes', 'high') }).category, 'unclear', 'two looks must agree');
assert.equal(decide({ ...base, look: L('redesigned', 'medium') }).category, 'unclear', 'a medium "redesigned" is never reported as a redesign');
assert.equal(decide({ ...base, look: L('redesigned', 'high') }).category, 'unclear', 'no second look, no redesign');
assert.equal(decide({ ...base, look: L('same_design', 'low') }).category, 'unclear');
assert.equal(decide({ ...base, look: L('cant_compare', 'high') }).category, 'unclear');
assert.equal(decide({ ...base, launch: null, whyNone: 'a book cover' }).reason, 'We couldn\'t compare this one: the project page shows a book cover.');
assert.equal(decide({ liveUrl: null }).category, 'unclear');
assert.equal(decide({ ...base, check: { dns: 'nxdomain' } }).category, 'gone');
assert.equal(decide({ ...base, refused: true }).category, 'unclear');
assert.match(decide({ ...base, check: { status: 200, finalUrl: 'https://b.org/' }, look: L('same_design', 'high', 'Same.') }).reason, /now leads to b\.org/);
assert.equal(decide({ ...base, check: { error: 'net::ERR_TIMED_OUT' } }).category, 'unclear');

assert.equal(platformOf({ html: '<script src="https://static1.squarespace.com/x.js">' }), 'Squarespace');
assert.equal(platformOf({ urls: ['https://cdn.prod.website-files.com/a.css'] }), 'Webflow');
assert.equal(platformOf({ html: '<p>hi</p>' }), 'other');
console.log('portfolio audit: all checks pass');
