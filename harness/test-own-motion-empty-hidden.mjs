// A page that hides every empty box (div:empty{display:none}, as Shopify's Dawn themes do). Our own keyframes are
// written from what an empty test box shows while it plays the page's motion, and a box that is not drawn plays
// nothing: every motion read as standing still, our flat version matched that, and the copy's swaying and twinkling
// parts stood still (Glacier, 2026-12-25). The test box is now drawn whatever the page says about empty boxes.
// Usage: node test-own-motion-empty-hidden.mjs
import assert from 'node:assert/strict';
import { launch } from './lib.mjs';
import { ownMotions } from './own-forms.mjs';

const KF = {
  sway: '@keyframes sway { 0% { transform: rotate(-3deg); } 100% { transform: rotate(3deg); } }',
  tw: '@keyframes tw { 0% { opacity: 0.45; } 100% { opacity: 1; } }',
};
const browser = await launch();
try {
  const p = await browser.newPage({ viewport: { width: 800, height: 400 } });
  await p.setContent(`<!doctype html><style>div:empty,section:empty,p:empty{display:none}${Object.values(KF).join('\n')}</style><div id="w">word</div>`);
  let n = 0; const m = await ownMotions(p, KF, () => 'k' + n++);
  await p.addStyleTag({ content: m.css });
  const at = (name, t) => p.evaluate(([name, t]) => { const e = document.getElementById('w'); e.style.animation = 'none'; void e.offsetWidth; e.style.animation = `${name} 1s linear ${-t}s 1 both paused`; const cs = getComputedStyle(e); return { tr: cs.transform, op: +cs.opacity }; }, [name, t]);
  const s0 = await at(m.rename.sway, 0), s1 = await at(m.rename.sway, 1);
  assert.ok(s0.tr !== 'none' && s1.tr !== 'none' && s0.tr !== s1.tr, `the sway still turns from one side to the other: ${s0.tr} / ${s1.tr} / ${m.css}`);
  const t0 = await at(m.rename.tw, 0), t1 = await at(m.rename.tw, 1);
  assert.ok(Math.abs(t0.op - 0.45) < 0.01 && Math.abs(t1.op - 1) < 0.01, `the twinkle still goes from faint to full: ${t0.op} / ${t1.op} / ${m.css}`);
  console.log('ok');
} finally { await browser.close(); }
