// A picture the live page itself cannot show is not a miss of the copy (gate.mjs brokenLost; the live count comes
// from the second look at the live page). BLS Child Development Center, gap row 213: one picture's address answers
// "not found" on the owner's own site, and the copy was held for "1 images don't load" on both layouts.
// Usage: node test-gate-broken-live.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { countBrokenImages } from './check.mjs';
import { brokenLost } from './gate.mjs';

const browser = await launch();
try {
  const page = await browser.newPage();
  await page.route('https://site.test/**', (r) => (r.request().url().endsWith('/') ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><img src="/gone.png" style="display:block;width:300px;height:200px"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==" style="display:block;width:300px;height:200px">' }) : r.fulfill({ status: 404, body: '' })));
  await page.goto('https://site.test/'); await page.waitForTimeout(300);
  const live = await page.evaluate(countBrokenImages);
  assert.equal(live, 1, 'the live page has one picture it cannot show');
  assert.equal(brokenLost(1, live), 0, 'the copy missing that same one has lost nothing');
  assert.equal(brokenLost(2, live), 1, 'one more missing in the copy is a miss');
  assert.equal(brokenLost(1, 0), 1, 'as is one the live page shows');
  assert.equal(brokenLost(0, 1), 0);
  console.log('ok');
} finally { await browser.close(); }
process.exit(0);
