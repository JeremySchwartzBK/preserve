// A part that changes when the pointer comes over it and stays so (a hero whose columns each bring up their own
// picture) is put back as the page had it once our own pointer moves are over; what the page changed itself since,
// or by a press, is left alone. Tenn Travel, 2026-12-22.
import assert from 'node:assert';
process.env.PRESERVE_PLATFORM = 'shopify';
const { launch, watchPointerMarks, unstickPointerMarks, parkPointer, sleep } = await import('./lib.mjs');
const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.setContent(`<body style="margin:0"><div id="cols" style="display:flex;height:300px">
    <div class="col" style="flex:1"></div><div class="col" style="flex:1"></div><div class="col" style="flex:1"></div></div>
    <i class="pic on"></i><i class="pic"></i><i class="pic"></i>
    <b id="tick" class="t0"></b><button id="btn" class="" style="position:absolute;top:400px;left:20px;width:80px;height:40px">go</button>
    <script>
      const pics = [...document.querySelectorAll('.pic')];
      document.querySelectorAll('.col').forEach((c, i) => c.addEventListener('mouseenter', () => pics.forEach((p, k) => p.classList.toggle('on', k === i))));
      btn.addEventListener('mouseenter', () => btn.classList.add('over'));
      btn.addEventListener('click', () => btn.classList.add('pressed'));
    </script></body>`);
  const look = () => page.evaluate(() => [[...document.querySelectorAll('.pic')].map((p) => +p.classList.contains('on')).join(''), tick.className, btn.className]);
  await watchPointerMarks(page);
  await page.mouse.move(450, 150, { steps: 3 }); await sleep(100);
  assert.equal((await look())[0], '010', 'the pointer over the middle column brings up its picture');
  await page.evaluate(() => { tick.className = 't1'; });               // the page's own timer: not the pointer's doing
  await page.mouse.click(60, 420); await sleep(100);                    // a press: its hover mark is changed again by the press
  await parkPointer(page); await sleep(100);
  assert.equal((await look())[0], '010', 'and it stays once the pointer has gone');
  const n = await unstickPointerMarks(page);
  const [pics, tick, btn] = await look();
  assert.equal(pics, '100', 'put back as the page had it');
  assert.equal(n, 2, 'two pictures put back: ' + n);
  assert.equal(tick, 't1', 'the page\'s own change is left alone');
  assert.equal(btn, 'over pressed', 'a part changed again by a press is left alone');
  // A switch that finishes a beat later by a timer (the old column's mark comes off after the pointer has moved on):
  // still put back as the page had it, not as it stood before the pointer's first write on each part.
  const p2 = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await p2.setContent(`<body style="margin:0"><div style="display:flex;height:300px"><div class="col" style="flex:1"></div><div class="col" style="flex:1"></div><div class="col" style="flex:1"></div></div>
    <i class="pic on"></i><i class="pic"></i><i class="pic"></i>
    <script>const pics=[...document.querySelectorAll('.pic')];document.querySelectorAll('.col').forEach((c,i)=>c.addEventListener('mouseenter',()=>{pics[i].classList.add('on');setTimeout(()=>pics.forEach((p,k)=>{if(k!==i)p.classList.remove('on')}),60)}));</script></body>`);
  await watchPointerMarks(p2);
  for (const x of [750, 150, 450]) { await p2.mouse.move(x, 150, { steps: 2 }); await sleep(200); }
  await p2.mouse.move(-1, -1); await sleep(200);
  const on2 = () => p2.evaluate(() => [...document.querySelectorAll('.pic')].map((p) => +p.classList.contains('on')).join(''));
  assert.equal(await on2(), '010'); await unstickPointerMarks(p2);
  assert.equal(await on2(), '100', 'a switch finished by a timer is put back whole');
  // A fold-out menu that opens under the pointer and shuts a beat after it has gone: a save that comes before the
  // shutting finds it put back shut. One the page opened by a press, or by itself, is left as it stands. SoccerMaxx.
  const mk = async (off) => {
    if (off) process.env.PRESERVE_OFF = off; else delete process.env.PRESERVE_OFF;
    const p3 = await browser.newPage({ viewport: { width: 900, height: 600 } });
    await p3.setContent(`<body style="margin:0"><details id="a" style="position:absolute;left:0;top:200px;width:200px"><summary style="height:40px">A</summary>x</details>
      <details id="b" style="position:absolute;left:300px;top:200px;width:200px"><summary style="height:40px">B</summary>x</details>
      <details id="c" style="position:absolute;left:600px;top:200px;width:200px"><summary style="height:40px">C</summary>x</details>
      <script>a.addEventListener('mouseenter',()=>{a.open=true});a.addEventListener('mouseleave',()=>setTimeout(()=>{a.open=false},5000));
      setTimeout(()=>{c.open=true},300);</script></body>`);
    await watchPointerMarks(p3);
    // A readout for when this fails on a machine we cannot watch: every pointer event and every write of "open", with
    // the time and whether the watcher counted that moment as the pointer's.
    await p3.evaluate(() => { const L = window.__log = [], t0 = performance.now(), on = () => (window.__pvPm ? window.__pvPm.on : '?');
      for (const t of ['pointerover', 'mouseover', 'mouseenter', 'mousemove', 'mouseleave', 'pointerdown', 'click', 'scroll', 'wheel']) window.addEventListener(t, (e) => { L.push(Math.round(performance.now() - t0) + ' ' + t + ' ' + (e.target.id || e.target.tagName || 'win') + ' ' + (e.clientX ?? '') + ',' + (e.clientY ?? '') + ' on' + on()); }, true);
      new MutationObserver((rs) => { for (const r of rs) L.push(Math.round(performance.now() - t0) + ' OPEN ' + r.target.id + '=' + r.target.open + ' on' + on()); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] }); });
    // (The menus sit away from the window's corner: on the CI runner a new page can take the pointer to be at 0,0
    // from its first moment, and a menu lying there was open before the watching began: the readout showed no
    // mouseenter and no write for it at all, three runs in a row, 2026-12-24.)
    assert.equal(await p3.evaluate(() => a.open), false, 'the first menu is shut before the pointer comes');
    await p3.mouse.move(100, 220, { steps: 3 }); await sleep(100);
    await p3.mouse.click(400, 220); await sleep(500);
    await p3.mouse.move(-1, -1); await sleep(100);
    const st = () => p3.evaluate(() => [a.open, b.open, c.open].map(Number).join(''));
    assert.equal(await st(), '111'); await unstickPointerMarks(p3);
    const r = await st(); if (!off && r !== '011') console.log('READOUT ' + JSON.stringify(await p3.evaluate(() => window.__log)));
    await p3.close(); return r;
  };
  assert.equal(await mk(''), '011', 'the menu the pointer opened is shut; the pressed one and the page\'s own stay open');
  assert.equal(await mk('pointerOpens'), '111', 'rule off: left open');
  process.env.PRESERVE_OFF = 'pointerMarks';
  await page.mouse.move(750, 150, { steps: 3 }); await parkPointer(page); await sleep(100);
  assert.equal(await unstickPointerMarks(page), 0); assert.equal((await look())[0], '001', 'rule off: left as the pointer left it');
  console.log('pointer marks: ok');
} finally { await browser.close(); }
