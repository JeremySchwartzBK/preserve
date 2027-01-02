// The dots under a row the browser scrolls. A copy keeps such a row, so a finger still moves it, but its dots were the
// theme's own script: a tap on one did nothing and the first stayed lit however far the row had moved (Little Big Bikes'
// blog posts on a phone; Shopify working set, 2026-12-27). scrollers.mjs works the arrows beside such rows, and the
// slideshow recorder leaves these rows alone. Both layouts, platforms other than Squarespace. PRESERVE_OFF=rowDots
//
//   capture  recordRowDots(page, { touch }): finds a line of small equal parts near a scrolling row, presses each once
//            and notes how far along the row then stands and how the dots look. data-pv-rd on the row: x = where the row
//            stands for each dot (shares of its whole way), p = a press moves it, e = what changes: [part, property,
//            its value for each dot]. The dots carry data-pv-rdk (row:dot), the changing parts data-pv-rdi (row:part).
//            Dots that stand anywhere, each naming another item of the row (aria-controls, aria-describedby, "#id"), count
//            as well: the two dots on Puntaloca's photo turn the small slideshow beside it, and only showed their labels
//            in the copy (2027-01-01). They are often pointed at too, so their look is written for when the pointer is
//            away (h; data-pv-rdj for data-pv-rdi). PRESERVE_OFF=namedDots
//   copy     ROW_DOTS_SCRIPT scrolls the row on a press and lights the dot it stands at.
import { sleep, otherPlatform, OVERLAY_SELECTORS } from './lib.mjs';
import { ruleOff } from './rules.mjs';

const LOOKS = ['backgroundColor', 'width', 'height', 'opacity', 'transform', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'color', 'scale'];

export async function recordRowDots(page, { touch = false, maxRows = 40, budgetMs = 60000 } = {}) {
  const out = { rows: 0, kept: 0, presses: 0 };
  if (!otherPlatform() || ruleOff('rowDots')) return out;
  const t0 = Date.now();
  const y0 = await page.evaluate((css) => { const st = document.createElement('style'); st.id = 'pv-rd-pass'; st.textContent = css; document.head.appendChild(st); return scrollY; }, OVERLAY_SELECTORS.flatMap((x) => [x, x + ' *']).join(',') + '{visibility:hidden!important;pointer-events:none!important}');
  try {
    const list = await page.evaluate(([max, named]) => {
      const got = [], used = new Set();
      const isDots = (p, row) => {
        const k = [...p.children]; if (k.length < 2 || k.length > 20 || used.has(p) || row.contains(p) || p.contains(row)) return false;
        const r = k.map((e) => e.getBoundingClientRect());
        if (!r.every((q, i) => q.width >= 3 && q.width <= 48 && q.height >= 3 && q.height <= 48 && Math.abs(q.top + q.height / 2 - r[0].top - r[0].height / 2) < 4 && (!i || q.left > r[i - 1].left))) return false;
        // Nor the parts of one button or drawing: the three dots a "Quick add" button shows while it works, a row of stars.
        if (p.closest('svg,button,a,label,[role="button"]')) return false;
        // Not a line of icons, stars, links to other pages or words.
        return k.every((e) => (e.textContent || '').trim().replace(/\D/g, '') === (e.textContent || '').trim().replace(/\s/g, '') || (e.matches('button,[role]') && e.querySelectorAll('.visually-hidden,.sr-only').length > 0)) && !p.querySelector('img,svg,video,input,select') && ![...p.querySelectorAll('a[href]'), ...(p.matches('a[href]') ? [p] : [])].some((a) => !/^#/.test(a.getAttribute('href')));
      };
      for (const row of document.querySelectorAll('body *')) {
        if (row.scrollWidth <= row.clientWidth + 40 || row.clientWidth < 200 || row.clientHeight < 60 || !/auto|scroll/.test(getComputedStyle(row).overflowX)) continue;
        if (row.closest('[data-pv-gal],nav,[role="menu"],pre,table,[data-preserve-promo]') || row.querySelector('[data-pv-gal]') || !row.checkVisibility({ visibilityProperty: true })) continue;
        let p = null;
        for (let a = row.parentElement, up = 0; a && a !== document.body && up < 4 && !p; a = a.parentElement, up++) {
          // (Two rows in one holder: whose dots they are cannot be told.)
          if ([...a.querySelectorAll('*')].filter((e) => e !== row && !row.contains(e) && e.scrollWidth > e.clientWidth + 40 && e.clientWidth >= 200 && /auto|scroll/.test(getComputedStyle(e).overflowX)).length) break;
          p = [...a.querySelectorAll('*')].find((e) => isDots(e, row)) || null;
        }
        if (!p) continue;
        used.add(p); const id = got.length; row.setAttribute('data-preserve-rd', id); p.setAttribute('data-preserve-rdp', id);
        got.push([p.children.length, [row, p].map((e) => (e.getAttribute('class') || e.tagName) + ':' + e.querySelectorAll('*').length * (e === p)).join('|')]); if (window.__pvDebug) console.log('RDDBG ' + [row.className, p.outerHTML.slice(0, 160)].join(' >> ')); if (got.length >= max) break;
      }
      if (named) {
        const by = new Map();
        for (const d of document.querySelectorAll('button,[role="button"],[role="tab"],a[href^="#"]')) {
          if (d.closest('[data-pv-gal],[data-preserve-promo],nav,[role="menu"]') || !d.checkVisibility({ visibilityProperty: true })) continue;
          const id = [d.getAttribute('aria-controls'), d.getAttribute('aria-describedby'), (d.getAttribute('href') || '').slice(1)].find((v) => v && document.getElementById(v)); if (!id) continue;
          let item = document.getElementById(id), row = item.parentElement;
          while (row && row !== document.body && !(row.scrollWidth > row.clientWidth + 40 && row.clientWidth >= 200 && row.clientHeight >= 60 && /auto|scroll/.test(getComputedStyle(row).overflowX))) { item = row; row = row.parentElement; }
          if (!row || row === document.body || row.contains(d) || row.hasAttribute('data-preserve-rd') || row.closest('[data-pv-gal]') || !row.checkVisibility({ visibilityProperty: true })) continue;
          if (!by.has(row)) by.set(row, []); by.get(row).push([[...item.parentElement.children].indexOf(item), d]);
        }
        for (const [row, L] of by) { if (got.length >= max || L.length < 2 || L.length > 20 || new Set(L.map((x) => x[0])).size !== L.length) continue;
          L.sort((a, b) => a[0] - b[0]); const id = got.length; row.setAttribute('data-preserve-rd', id); L.forEach(([, d], k) => d.setAttribute('data-preserve-rdd', `${id}:${k}`)); got.push([L.length, 'named ' + id, 1]); }
      }
      return got;
    }, [maxRows, !ruleOff('namedDots')]);
    out.rows = list.length;
    // The marks for one row. Rows of one kind (a product grid's cards, each with its own few photos and dots) are the same
    // part over again: the first is pressed, the others with as many dots take its record.
    const mark = (i, rec) => page.evaluate(([i, rec]) => {
      const r = document.querySelector(`[data-preserve-rd="${i}"]`), p = document.querySelector(`[data-preserve-rdp="${i}"]`); if (!r || (!p && !rec.h)) return;
      const ds = rec.h ? [...document.querySelectorAll(`[data-preserve-rdd^="${i}:"]`)].sort((a, b) => a.getAttribute('data-preserve-rdd').split(':')[1] - b.getAttribute('data-preserve-rdd').split(':')[1]) : [...p.children], parts = rec.h ? ds : p.querySelectorAll('*');
      ds.forEach((d, k) => d.setAttribute('data-pv-rdk', `${i}:${k}`)); for (const [q] of rec.e) parts[q]?.setAttribute(rec.h ? 'data-pv-rdj' : 'data-pv-rdi', `${i}:${q}`); if (rec.h) for (const [q, d] of ds.entries()) d.setAttribute('data-pv-rdj', `${i}:${q}`);
      // One player for a dot: the arrows' recorder (scrollers.mjs, which comes first) takes a dot for an arrow by its words
      // ("Scroll to page 2 of 5") and wrote down "two items on", and in Steeltown Garage's copy a press on the first dot went
      // to the start and then two back from where it was (2026-12-27). The press recorder passes them over (interact.mjs).
      if (rec.p) for (const d of ds) for (const e of [d, ...d.querySelectorAll('[data-pv-scr-by]')]) { e.removeAttribute('data-pv-scr-by'); e.removeAttribute('data-pv-scr-st'); }
      r.setAttribute('data-pv-rd', JSON.stringify({ id: i, ...rec }));
    }, [i, rec]);
    const kinds = new Map();
    for (let i = 0; i < list.length && Date.now() - t0 < budgetMs; i++) {
      const kind = `${list[i][0]}|${list[i][1]}`, named = !!list[i][2];
      if (kinds.has(kind)) { const rec = kinds.get(kind); if (rec) { await mark(i, rec); out.kept++; } continue; }
      kinds.set(kind, null);
      const read = () => page.evaluate(([i, L]) => { const r = document.querySelector(`[data-preserve-rd="${i}"]`), p = document.querySelector(`[data-preserve-rdp="${i}"]`); if (!r) return null; const D = p ? [...p.querySelectorAll('*')] : [...document.querySelectorAll(`[data-preserve-rdd^="${i}:"]`)].sort((a, b) => a.getAttribute('data-preserve-rdd').split(':')[1] - b.getAttribute('data-preserve-rdd').split(':')[1]); if (!D.length) return null; return { an: p ? null : D.map((e) => getComputedStyle(e).animationName !== 'none'), x: r.scrollLeft, max: r.scrollWidth - r.clientWidth, e: D.slice(0, 80).map((e) => { const s = getComputedStyle(e); return L.map((k) => s[k]); }) }; }, [i, LOOKS]);
      const settled = async () => { await sleep(250); let a = JSON.stringify(await read()); for (const end = Date.now() + 2500; Date.now() < end;) { await sleep(200); const b = JSON.stringify(await read()); if (a === b) break; a = b; } return JSON.parse(a); };
      const toRow = (f) => page.evaluate(([i, f]) => { const r = document.querySelector(`[data-preserve-rd="${i}"]`); r.scrollTo({ left: f * (r.scrollWidth - r.clientWidth), behavior: 'instant' }); }, [i, f]);
      const press = async (k) => {
        // (Where the dot stands once it has come to rest: a line of dots that slides into place as it comes on screen
        // had moved on by the time of the tap, which landed on the post beside it and opened that.)
        const spot = () => page.evaluate(([i, k]) => { const e0 = document.querySelector(`[data-preserve-rdd="${i}:${k}"]`), p = e0 || document.querySelector(`[data-preserve-rdp="${i}"]`), e = e0 || p?.children[k]; if (!e) return null; const c = p.getBoundingClientRect(); if (c.top < 80 || c.bottom > innerHeight - 80) p.scrollIntoView({ block: 'center', behavior: 'instant' }); const q = e.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, t = document.elementFromPoint(x, y); return [x, y, !!t && (e.contains(t) || t.contains(e))]; }, [i, k]);
        let at = await spot(); for (let same = 0, n = 0; at && same < 3 && n < 25; n++) { await sleep(120); const v = await spot(); same = v && Math.abs(v[0] - at[0]) < 0.5 && Math.abs(v[1] - at[1]) < 0.5 ? same + 1 : 0; at = v; }
        at = at && at[2] ? at.slice(0, 2) : null;
        if (!at) return false;
        out.presses++; if (touch) await page.touchscreen.tap(...at); else await page.mouse.click(...at); if (named && !touch) { await sleep(60); await page.mouse.move(1, 1); } return true;
      };
      const rest = await page.evaluate((i) => document.querySelector(`[data-preserve-rd="${i}"]`).scrollLeft, i), url = page.url();
      const n = list[i][0]; await toRow(0); const first = await settled(); if (!first || first.max < 20) continue;
      const hit = await press(1), then = hit ? await settled().catch(() => null) : first;
      // (A press that leaves the page: whatever these are, they are not this row's dots, and the marks are gone with it.)
      if (page.url() !== url || !then) { out.left = true; break; }
      const works = Math.abs(then.x - first.x) > 8;
      const looks = [];
      for (let k = 0; k < n && Date.now() - t0 < budgetMs; k++) { if (works) { if (!await press(k)) break; } else await toRow(k / (n - 1)); const v = await settled(); if (!v) break; looks.push(v); }
      await toRow(first.max ? rest / first.max : 0); await sleep(300);
      if (looks.length !== n) continue;
      const x = looks.map((v) => +(v.x / Math.max(1, v.max)).toFixed(4));
      // Each dot stands for a place further along than the one before (the last ones can share the end).
      if (x.some((v, k) => k && v < x[k - 1] - 0.01) || x[n - 1] - x[0] < 0.2) continue;
      const e = []; looks[0].e.forEach((_, q) => LOOKS.forEach((p, j) => { const v = looks.map((l) => l.e[q]?.[j]); if (v.every((s) => typeof s === 'string') && v.some((s) => s !== v[0])) e.push([q, p, v]); }));
      if (!works && (named || !e.length)) continue;
      const an = named && looks.every((v, k) => v.an && v.an.every((on, q) => on === (q === k)));
      const rec = { x, ...(works ? { p: 1 } : {}), ...(named ? { h: 1 } : {}), ...(an ? { an: 1 } : {}), e }; kinds.set(kind, rec); await mark(i, rec);
      out.kept++;
    }
  } catch (e) { out.error = String(e.message).split('\n')[0].slice(0, 160); } finally {
    if (!touch) await page.mouse.move(0, 0).catch(() => {});
    await page.evaluate((y) => { document.getElementById('pv-rd-pass')?.remove(); for (const a of ['data-preserve-rd', 'data-preserve-rdp', 'data-preserve-rdd']) for (const e of document.querySelectorAll(`[${a}]`)) e.removeAttribute(a); scrollTo(0, y); }, y0).catch(() => {});
  }
  out.ms = Date.now() - t0;
  return out;
}

export const ROW_DOTS_SCRIPT = `<script id="preserve-row-dots">(function(){
[].forEach.call(document.querySelectorAll('[data-pv-rd]'),function(s){
var c;try{c=JSON.parse(s.getAttribute('data-pv-rd'))}catch(e){return}
var X=c.x,on=-1,E=c.e.map(function(r){return [document.querySelector('[data-pv-rdi="'+c.id+':'+r[0]+'"]'),r[1].replace(/[A-Z]/g,function(m){return '-'+m.toLowerCase()}),r[2]]}).filter(function(r){return r[0]});
var H=null,N=[];if(c.h){H=document.createElement('style');document.head.appendChild(H);var M='';[].forEach.call(document.querySelectorAll('[data-pv-rdj^="'+c.id+':"]'),function(d){N.push(d.getAttribute('data-pv-rdj'));var q=getComputedStyle(d);if(q.animationName!=='none')M=q.animation})}
function named(b){var t='';c.e.forEach(function(r){t+='[data-pv-rdj="'+c.id+':'+r[0]+'"]:not(:hover){'+r[1].replace(/[A-Z]/g,function(m){return '-'+m.toLowerCase()})+':'+r[2][b]+'!important}'});if(c.an&&M)N.forEach(function(n){t+='[data-pv-rdj="'+n+'"]{animation:'+(n===c.id+':'+b?M:'none')+'!important}'});H.textContent=t}
function max(){return Math.max(1,s.scrollWidth-s.clientWidth)}
function light(){var f=s.scrollLeft/max(),b=0;X.forEach(function(x,i){if(Math.abs(x-f)<Math.abs(X[b]-f)-.001)b=i});
if(on>=0&&Math.abs(X[on]-f)<=Math.abs(X[b]-f)+.001)b=on;if(b===on)return;on=b;if(H)return named(b);E.forEach(function(e){e[0].style.setProperty(e[1],e[2][b],'important')})}
light();var q=0;s.addEventListener('scroll',function(){if(!q)q=requestAnimationFrame(function(){q=0;light()})},{passive:true});
if(c.p)[].forEach.call(document.querySelectorAll('[data-pv-rdk^="'+c.id+':"]'),function(d){var k=+d.getAttribute('data-pv-rdk').split(':')[1];d.style.cursor='pointer';
d.addEventListener('click',function(e){e.preventDefault();s.scrollTo({left:X[k]*max(),behavior:'smooth'})})});
})})();</script>`;
