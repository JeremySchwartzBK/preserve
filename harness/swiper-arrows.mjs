// A site's own arrows for a Swiper row.
//
// Swiper can be handed its arrows (navigation.nextEl), and the capture marks those for the copy's slider player. Many
// hand-built pages do not: a box of their own beside the row calls the row's "next slide" from the site's code, with
// no label saying what it is. Nothing tied such an arrow to its row, so in the copy it was only a recorded press: it
// put the row where the capture's one press had left it and took it back on the next, and the second row's arrows did
// nothing at all (Capital Group's news and timeline rows, a Wolf and Whale build, 2026-12-23).
//
// While the page still runs, each row whose Swiper was handed no arrow that shows is asked directly: the row's
// "next", "previous" and "go to" are swapped for a note-taker for a moment, each small pressable box around the row
// (a few boxes up, never past a second row, never inside the slides, no real link, and only one of a pair of like
// boxes) is pressed once, and a box whose
// press asks the row for its next or previous slide is that row's arrow. The row itself never moves, and a press
// that tries to leave the page is refused. The marks (data-pv-sw-k on the row, data-pv-sw-next-of / -prev-of on the
// arrows) are read by snapshotDom, which hands them on as the arrows our slider player listens to, and the press
// recorder leaves such arrows alone.
export async function swiperOwnArrows(page) {
  const stay = (route) => { const r = route.request(); return r.isNavigationRequest() && r.frame() === page.mainFrame() ? route.abort('aborted') : route.fallback(); };
  await page.route('**/*', stay).catch(() => 0);
  try {
    return await page.evaluate(async () => {
      const out = [], ROWS = '.swiper-initialized,.swiper-container-initialized';
      const rows = [...document.querySelectorAll(ROWS)].filter((el) => el.swiper && typeof el.swiper.slideNext === 'function' && el.getClientRects().length);
      const noLeave = (e) => { e.preventDefault(); };
      document.addEventListener('click', noLeave, true);
      const guard = window.onbeforeunload; let k = 0;
      try {
        for (const el of rows) {
          const s = el.swiper, nav = s.navigation || {};
          const shown = (x) => (x instanceof Element ? [x] : Array.from(x || [])).some((b) => b instanceof Element && b.getClientRects().length);
          let handed = false; try { handed = shown(nav.nextEl || nav.$nextEl) || shown(nav.prevEl || nav.$prevEl); } catch {}
          if (handed || (el.parentElement || el).querySelector('.swiper-button-next,.swiper-button-prev')) continue;
          let box = null;
          for (let a = el.parentElement, i = 0; a && i < 4 && a !== document.body; a = a.parentElement, i++) { if (a.querySelectorAll(ROWS).length > 1) break; box = a; }
          if (!box) continue;
          const wr = s.wrapperEl instanceof Element ? s.wrapperEl : el.querySelector('.swiper-wrapper'), sr = el.getBoundingClientRect();
          const all = [...box.querySelectorAll('*')].filter((e) => {
            if ((wr && wr.contains(e)) || e.closest('[data-pv-sw-next-of],[data-pv-sw-prev-of],[data-pv-swiper-next],[data-pv-swiper-prev],form')) return false;
            if (/^(INPUT|SELECT|TEXTAREA|VIDEO|AUDIO|IFRAME|LABEL)$/.test(e.tagName)) return false;
            const a = e.closest('a[href]'); if (a) { const h = (a.getAttribute('href') || '').trim(); if (h && h !== '#' && !/^javascript:/i.test(h)) return false; }
            const r = e.getBoundingClientRect(); if (r.width < 12 || r.height < 12 || r.width > 200 || r.height > 200) return false;
            if (Math.max(0, r.top - sr.bottom, sr.top - r.bottom) > Math.max(300, sr.height)) return false;
            const cs = getComputedStyle(e); if (cs.cursor !== 'pointer' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') return false;
            if (e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer' && box.contains(e.parentElement) && e.parentElement !== box) { const pr = e.parentElement.getBoundingClientRect(); if (pr.width <= 200 && pr.height <= 200) return false; }
            return (e.textContent || '').trim().length <= 12;
          });
          // Only a pair is pressed: two boxes of one kind and size whose names differ by at most one word each
          // ("button prev", "button next"), each with no other such partner. A lone pressable box beside the row is
          // something else, and pressing it does what it does: the first form of this step pressed the "play film"
          // button that sits beside Capital Group's news row, and the page was saved with its film window open over
          // everything (2026-12-23).
          const sig = (e) => { const r = e.getBoundingClientRect(); return [e.tagName, Math.round(r.width), Math.round(r.height)].join('|'); };
          const toks = (e) => new Set(String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className || '').split(/\s+/).filter(Boolean));
          const twin = (a, b) => { if (a === b || sig(a) !== sig(b)) return false; const A = toks(a), B = toks(b); let da = 0, db = 0; for (const t of A) if (!B.has(t)) da++; for (const t of B) if (!A.has(t)) db++; return da <= 1 && db <= 1; };
          const cands = all.filter((e) => all.filter((o) => twin(e, o)).length === 1).slice(0, 8);
          if (cands.length < 2) continue;
          const names = ['slideNext', 'slidePrev', 'slideTo', 'slideToLoop'], had = {}; let got = null;
          for (const m of names) { had[m] = Object.getOwnPropertyDescriptor(s, m); try { s[m] = function () { got = got || m; return s; }; } catch {} }
          const found = { next: null, prev: null };
          try {
            for (const e of cands) { got = null; try { e.click(); } catch {} await new Promise((r) => setTimeout(r, 0));
              if (got === 'slideNext' && !found.next) found.next = e; else if (got === 'slidePrev' && !found.prev) found.prev = e; }
          } finally { for (const m of names) { try { if (had[m]) Object.defineProperty(s, m, had[m]); else delete s[m]; } catch {} } }
          if (!found.next && !found.prev) continue;
          el.setAttribute('data-pv-sw-k', k);
          if (found.next) found.next.setAttribute('data-pv-sw-next-of', k);
          if (found.prev) found.prev.setAttribute('data-pv-sw-prev-of', k);
          out.push({ k, next: !!found.next, prev: !!found.prev, tried: cands.length }); k++;
        }
      } finally { document.removeEventListener('click', noLeave, true); window.onbeforeunload = guard; }
      return out;
    });
  } catch (e) { return { error: String(e.message).split('\n')[0] }; }
  // A press that sends the page elsewhere does so a moment later: the refusal stays up until that has passed.
  finally { await page.waitForTimeout(300).catch(() => 0); await page.unroute('**/*', stay).catch(() => 0); }
}
