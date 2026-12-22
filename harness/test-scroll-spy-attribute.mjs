// A header that, as it sticks, switches a word-valued attribute along with its class, with its text colour hanging
// on the attribute (Alias Mae: data-header-transparent "true" to "false"; the copy switched only the class and kept
// the words white over the now white bar, Shopify working set, 2026-12-22). The attribute is recorded with the
// class names and switched by the stand-in. A number-valued attribute that follows the scroll is not taken.
// Not on Squarespace until a site check. Usage: node test-scroll-spy-attribute.mjs
import assert from 'node:assert/strict';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, sleep } = await import('./lib.mjs');
const { scrollSpy } = await import('./capture.mjs');
const { SPY_SCRIPT } = await import('./build.mjs');

const SITE = `<!doctype html><html><head><style>body{margin:0;font:16px sans-serif}
#wrap{position:relative;height:70px;color:#fff;background:#222}#wrap.stuck{position:fixed;top:0;left:0;right:0;z-index:5;background:#fff}#wrap[data-clear="false"]{color:#000}
section{height:900px;border-top:1px solid #999}</style></head><body>
<div style="height:70px"><div id="wrap" data-clear="true" data-depth="0"><b id="logo">Shop</b></div></div><section>One</section><section>Two</section><section>Three</section>
<script>addEventListener('scroll',function(){var w=document.getElementById('wrap'),on=scrollY>10;w.classList.toggle('stuck',on);w.setAttribute('data-clear',on?'false':'true');w.setAttribute('data-depth',String(scrollY))},{passive:true});</script></body></html>`;

const browser = await launch();
try {
  for (const off of [false, true]) {
    process.env.PRESERVE_OFF = off ? 'spyAttributes' : '';
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.setContent(SITE); await sleep(300);
    await scrollSpy(page);
    const mark = await page.evaluate(() => document.getElementById('wrap').getAttribute('data-pv-spy'));
    assert.ok(mark, 'the header switch is recorded');
    if (off) { assert.ok(!mark.includes('data-clear'), 'rule off: classes only'); await page.close(); continue; }
    assert.ok(mark.includes('[data-clear=false]') && !mark.includes('data-depth'), 'the word-valued attribute is in the record, the number is not: ' + mark);
    const html = await page.evaluate(() => { document.querySelectorAll('script').forEach((s) => s.remove()); const w = document.getElementById('wrap'); w.classList.remove('stuck'); w.setAttribute('data-clear', 'true'); return '<!doctype html>' + document.documentElement.outerHTML; });
    const copy = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await copy.setContent(html.replace('</body>', SPY_SCRIPT + '</body>')); await sleep(200);
    const at = async (y) => { await copy.evaluate((y) => scrollTo(0, y), y); await sleep(150); return copy.evaluate(() => { const w = document.getElementById('wrap'); return [w.classList.contains('stuck'), w.getAttribute('data-clear'), getComputedStyle(w).color]; }); };
    assert.deepEqual(await at(0), [false, 'true', 'rgb(255, 255, 255)']);
    assert.deepEqual(await at(300), [true, 'false', 'rgb(0, 0, 0)'], 'stuck: the attribute and the colour that hangs on it switch too');
    assert.deepEqual(await at(0), [false, 'true', 'rgb(255, 255, 255)'], 'and back at the top');
    await page.close(); await copy.close();
  }
  console.log('scroll spy attribute: ok');
} finally { await browser.close(); }
