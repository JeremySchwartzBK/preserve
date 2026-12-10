// Text a script splits into one box per word inside its paragraph (SplitType): written down as HTML and read back, the
// paragraph ends at the first box, and the words stood loose, one to a line (MerchantXporter, Webflow round 2,
// 2026-12-10). capture.mjs keepInParagraphs saves such boxes as spans, so the paragraph reads back as it looked.
// Usage: node test-capture-box-in-paragraph.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { keepInParagraphs } from './capture.mjs';

const b = await launch();
try {
  const page = await b.newPage();
  await page.setContent(`<!doctype html><body style="margin:0;width:600px;display:flex;flex-direction:column"><p id="t" style="font-size:20px;margin:0">alpha beta gamma delta</p><h2><div id="h">kept</div></h2>
<script>var p = document.getElementById('t'); p.innerHTML = p.textContent.split(' ').map(function (w) { return '<div class="word" style="display:inline-block">' + w + '&nbsp;</div>'; }).join('') + '<div class="line">end</div>';</script></body>`);
  const size = () => page.evaluate(() => { const r = document.getElementById('t').getBoundingClientRect(); return [document.getElementById('t').querySelectorAll('.word').length, Math.round(r.height)]; });
  const live = await size();
  assert.equal(live[0], 4);
  // Read back as it stands: the paragraph is empty and the page grows.
  const raw = await page.evaluate(() => document.documentElement.outerHTML);
  const bare = raw.replace(/<script>[\s\S]*?<\/script>/, '');
  await page.setContent(bare); assert.equal((await size())[0], 0, 'unchanged, the words fall out of the paragraph');
  // The live page again (the loose boxes put back inside), now saved through keepInParagraphs.
  await page.evaluate(() => { const p = document.getElementById('t'); document.querySelectorAll('body > .word, body > .line').forEach((d) => p.appendChild(d)); });
  assert.deepEqual(await size(), live);
  assert.equal(await page.evaluate(keepInParagraphs), 5);
  const saved = (await page.evaluate(() => document.documentElement.outerHTML)).replace(/<script>[\s\S]*?<\/script>/, '');
  await page.setContent(saved);
  assert.deepEqual(await size(), live, 'saved as spans, the paragraph reads back with its words and its height');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#t .line')).display), 'block', 'a box that sat on its own line still does');
  assert.equal(await page.evaluate(() => document.getElementById('h').tagName), 'DIV', 'a box in a heading reads back fine and is left alone');
  console.log('capture box in paragraph: ok');
} finally { await b.close(); }
process.exit(0);
