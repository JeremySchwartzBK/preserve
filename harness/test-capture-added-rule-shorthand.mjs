// A rule a script adds to the page with a shorthand that uses a named value, followed by a longhand of it, reads back
// from the browser with the shorthand's values empty. Capture notes the rule's own words as it is added (RULE_INIT)
// and snapshotDom saves those, so the saved page still has the animation, background and margin.
// Usage: node test-capture-added-rule-shorthand.mjs
import assert from 'node:assert';
import { launch } from './lib.mjs';
import { snapshotDom, RULE_INIT } from './capture.mjs';

const PAGE = `<!doctype html><style id="s"></style><div class="row" style="--d:4s;--p:running;--bg:rgb(1,2,3);--m:10px">logos</div>
<script>
const sh = document.getElementById('s').sheet;
sh.insertRule('.row{animation:scroll var(--d) linear infinite;animation-play-state:var(--p);background:var(--bg) no-repeat;background-size:cover;margin:var(--m);margin-top:3px}', 0);
sh.insertRule('@keyframes scroll{to{transform:translateX(-100%)}}', 1);
sh.insertRule('.plain{color:var(--c, red)}', 2);
sh.insertRule('.changed{margin:var(--m);margin-top:3px}', 3);
sh.cssRules[3].style.setProperty('margin-top', '7px');
</script>`;

const browser = await launch();
async function saved(withInit) {
  const ctx = await browser.newContext(); if (withInit) await ctx.addInitScript(RULE_INIT);
  const page = await ctx.newPage(); await page.setContent(PAGE);
  await page.evaluate(`(${snapshotDom})()`);
  const css = await page.evaluate(() => document.getElementById('s').textContent);
  // The saved words, loaded as a fresh page: what the copy would show.
  const p2 = await ctx.newPage();
  await p2.setContent(`<!doctype html><style>${css}</style><div class="row" style="--d:4s;--p:running;--bg:rgb(1,2,3);--m:10px">logos</div>`);
  const seen = await p2.evaluate(() => { const c = getComputedStyle(document.querySelector('.row')); return { name: c.animationName, dur: c.animationDuration, bg: c.backgroundColor, ml: c.marginLeft, mt: c.marginTop }; });
  await ctx.close(); return { css, seen };
}
const off = await saved(false), on = await saved(true);
await browser.close();

// Without the note the saved rule has lost them (this is the miss).
assert.equal(off.seen.name, 'none', 'without the note the animation is lost: ' + JSON.stringify(off.seen));
// With it, the saved page animates, and keeps its background and margins.
assert.deepEqual(on.seen, { name: 'scroll', dur: '4s', bg: 'rgb(1, 2, 3)', ml: '10px', mt: '3px' }, JSON.stringify(on.seen));
assert.ok(/@keyframes scroll/.test(on.css), 'keyframes kept');
// A rule with nothing lost is saved as the browser words it; one changed after it was added is not replaced by its old words.
assert.ok(/\.plain \{ color: var\(--c, red\); \}/.test(on.css), 'whole rule left as read: ' + on.css);
assert.ok(/margin-top: 7px/.test(on.css) && !/\.changed\{margin:var/.test(on.css), 'changed rule keeps its present words: ' + on.css);
console.log('ok: a rule added by script keeps its shorthand with named values');
process.exit(0);
