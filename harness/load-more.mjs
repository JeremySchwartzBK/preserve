// "Load more": a link that, pressed on the live page, adds the next items to a list where the visitor stands, instead
// of going to the list's next page. Salesboat's "Weitere Projekte laden" under its two projects is a Webflow
// "next page" link (href "?..._page=2") that an add-on (Finsweet's list loader) answers by fetching that page and
// putting its items under the ones shown, two more a press, until none are left and the button goes. The copy has no
// such code and no next page, so the button did nothing and the copy was held (control-does-nothing; Webflow working
// set, 2026-12-23).
//
// Watch, never the add-on's code or names. A seen link whose address is only a question-mark part asking for a
// numbered page ("?page=2": the same page, asked for again with a setting) is pressed with a guard that stops the browser leaving if the page's own
// code does not answer the press. If the page stays and new children arrive in a list that already had some like
// them, that is a batch; pressed again until nothing more comes or the link goes, twelve times at most. Each added
// item is marked with its batch (data-pv-more="id:k") and then taken out of view again, so the page is saved, and
// measured by every later step, as a visitor first finds it. The link is marked (data-pv-more-btn) with the look it
// ends in. The copy's stand-in (MORE_SCRIPT) shows the next batch at each press and gives the link its last look
// after the last one.
// Not on Squarespace until a site check there. PRESERVE_OFF=loadMore

export async function loadMore(page) {
  if (!(await page.evaluate(() => !!document.querySelector('a[href^="?"]')).catch(() => false))) return [];
  // Should a press try to leave the page all the same (code that stops the press reaching our guard and then lets the
  // browser go on), the request for the next page is refused, so the page being captured stays.
  const stay = (route) => (route.request().isNavigationRequest() && route.request().frame() === page.mainFrame() ? route.abort() : route.fallback());
  await page.route('**/*', stay).catch(() => {});
  try { return await inPage(page); } finally { await page.unroute('**/*', stay).catch(() => {}); }
}
function inPage(page) {
  return page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const seen = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width >= 8 && r.height >= 8 && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; };
    // Only a link that asks for a numbered page ("?page=2", Webflow's "?1a2b_page=2"): one that sorts or filters a list
    // would, pressed, leave the page changed for everything recorded after it.
    const cands = [...document.querySelectorAll('a[href^="?"]')].filter((a) => /^\?([^#]*[&_])?page=\d+/i.test(a.getAttribute('href')) && seen(a) && !a.closest('header,nav:not([role="navigation"]),form')).slice(0, 3);
    const out = [], y0 = scrollY;
    let id = 0;
    for (const a of cands) {
      if (!a.isConnected) continue;
      const style0 = a.getAttribute('style'), href0 = location.href;
      let left = false;
      const guard = (e) => { if (e.target === a || a.contains(e.target)) { if (!e.defaultPrevented) { e.preventDefault(); left = true; } } };
      window.addEventListener('click', guard, false);
      let added = [];
      const mo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && m.target.nodeType === 1) added.push(n); });
      mo.observe(document.body, { childList: true, subtree: true });
      const batches = [];
      a.scrollIntoView({ block: 'center', behavior: 'instant' }); await sleep(300);
      for (let k = 0; k < 12 && a.isConnected && seen(a) && !left; k++) {
        added = [];
        a.click();
        for (let t = 0; t < 30 && !added.length && !left && location.href === href0; t++) await sleep(150);
        if (left || location.href !== href0) break;
        await sleep(900);
        // A batch: new children of one list that already had children of the same kind before them.
        const byList = new Map();
        for (const n of added) { const p = n.parentElement; if (!n.isConnected || !p || n.hasAttribute('data-pv-more')) continue; if (!byList.has(p)) byList.set(p, []); byList.get(p).push(n); }
        let best = null;
        for (const [p, ns] of byList) { const old = [...p.children].filter((c) => !ns.includes(c) && c.tagName === ns[0].tagName); if (old.length && (!best || ns.length > best.ns.length)) best = { p, ns }; }
        if (!best || (batches.length && best.p !== batches[0].p)) break;
        batches.push(best);
      }
      mo.disconnect(); window.removeEventListener('click', guard, false);
      if (!batches.length) { if (style0 == null) a.removeAttribute('style'); else a.setAttribute('style', style0); continue; }
      const end = a.isConnected ? (a.getAttribute('style') || '') : 'display:none', gone = !a.isConnected || !seen(a);
      batches.forEach((b, k) => b.ns.forEach((n) => { n.setAttribute('data-pv-more', id + ':' + k); n.setAttribute('data-pv-more-s', n.getAttribute('style') || ''); n.style.setProperty('display', 'none', 'important'); }));
      if (a.isConnected) { if (style0 == null) a.removeAttribute('style'); else a.setAttribute('style', style0);
        a.setAttribute('data-pv-more-btn', JSON.stringify({ id, n: batches.length, end: gone ? end : null })); }
      out.push({ id, batches: batches.map((b) => b.ns.length), gone });
      id++;
    }
    scrollTo({ top: y0, behavior: 'instant' });
    return out;
  }).catch((e) => ({ error: String(e.message).split('\n')[0] }));
}

// The stand-in. A press shows the next batch (each item gets back the style it had); after the last one the link takes
// the look it ended in on the live page (gone, where the add-on took it away). A link whose items are not in the copy
// is left alone. It listens at the window, ahead of everything on the page: the add-on's own code can still be in the
// copy, takes the press at the document and stops it there (Salesboat: the stand-in on the link never heard it).
export const MORE_SCRIPT = `<script id="preserve-more">(function(){[].forEach.call(document.querySelectorAll('[data-pv-more-btn]'),function(a){var c;try{c=JSON.parse(a.getAttribute('data-pv-more-btn'))}catch(e){return}
var k=0;function batch(i){return document.querySelectorAll('[data-pv-more="'+c.id+':'+i+'"]')}if(!batch(0).length)return;
window.addEventListener('click',function(e){if(!e.target||!e.target.closest||e.target.closest('[data-pv-more-btn]')!==a)return;e.preventDefault();e.stopImmediatePropagation();if(k>=c.n)return;
[].forEach.call(batch(k),function(n){var s=n.getAttribute('data-pv-more-s');if(s)n.setAttribute('style',s);else n.removeAttribute('style')});k++;
if(k>=c.n&&c.end!=null)a.setAttribute('style',c.end)},true)})})();</script>`;
