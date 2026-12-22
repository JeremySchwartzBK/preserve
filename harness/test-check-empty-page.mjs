// A copy with nothing on its page is not a copy: an empty page was saved for a store whose script blanked our
// browser's window, the live page's reference pictures were empty too, and blank matched blank as "ready"
// (thestonefly.com, Shopify held-back stores, 2026-12-22). The check's test for an empty page: no words and nothing
// drawn; a page of pictures only, or of one coloured panel, is not empty. Usage: node test-check-empty-page.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { emptyPage } from './check.mjs';

const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  const is = async (html) => { await p.setContent(html); return p.evaluate(emptyPage); };
  assert.equal(await is('<!doctype html><html><head></head><body></body></html>'), true, 'an empty body');
  assert.equal(await is('<!doctype html><body><div><span></span></div><script>var x=1</script><style>p{color:red}</style></body>'), true, 'boxes with nothing in them');
  assert.equal(await is('<!doctype html><body><p>Fly fishing gear</p></body>'), false, 'words');
  assert.equal(await is('<!doctype html><body><svg width="300" height="200"><rect width="300" height="200" fill="#246"/></svg></body>'), false, 'a drawing');
  assert.equal(await is('<!doctype html><body><div style="height:400px;background:#246"></div></body>'), false, 'a coloured panel');
  assert.equal(await is('<!doctype html><body><img alt="" style="width:400px;height:300px" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22300%22/%3E"></body>'), false, 'a picture');
  console.log('check empty page: ok');
} finally { await b.close(); }
