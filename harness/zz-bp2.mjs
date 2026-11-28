import { launch, PROFILES } from './lib.mjs';
const b = await launch();
const ctx = await b.newContext(PROFILES.mobile.context);
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0,150)); });
await p.goto(process.argv[2], { waitUntil: 'load' }); await p.waitForTimeout(3000);
const t = await p.$('#bpsc-track'); await t.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
const bb = await t.boundingBox(); console.log('box', bb, await p.evaluate(() => document.getElementById('bpsc-track').style.transform));
const cdp = await ctx.newCDPSession(p); const cy = bb.y + 100; const vw = 390;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vw * 0.8, y: cy }] });
for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: vw * (0.8 - 0.06 * k), y: cy }] }); await p.waitForTimeout(25); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(800);
console.log('after', await p.evaluate(() => document.getElementById('bpsc-track').style.transform));
const hit = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.className + ' ' + e.tagName + ' ' + (e.closest('#bpsc-track') ? 'in-track' : 'NOT')); }, [vw * 0.8, cy]);
console.log('hit', hit, errs.slice(0, 5));
await b.close();
