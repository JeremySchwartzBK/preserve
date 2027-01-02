// The button that takes a visitor back to the top, compared on the live page and in the copy: does it show half way down,
// does it stand as far from the window's edges, and does a press go back to the top? Guests on Earth's and Letao's showed
// in the copy and did nothing, B2B Lifelikes' stood 80 px too low, and both had passed every check (Shopify working set,
// 2027-01-01). Known by its own name (class, id, label), so no other floating button of a live site is pressed.
export async function readTopButton(page) {
  const h = await page.evaluate(() => { const y = Math.round((document.documentElement.scrollHeight - innerHeight) / 2); scrollTo({ top: y, behavior: 'instant' }); return y; });
  if (h < 400) return { state: 'short' };
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const NAME = /(back|scroll|go|return|up)[-_\s]*(to)?[-_\s]*(the)?[-_\s]*top(?![a-z])|scroll[-_\s]?up(?![a-z])/i;
    const says = (e) => NAME.test([e.id, e.getAttribute('class') || '', e.getAttribute('aria-label') || '', e.getAttribute('title') || '', e.tagName].join(' ').replace(/([a-z])([A-Z])/g, '$1-$2'));
    for (const e of document.body.querySelectorAll('*')) {
      if (getComputedStyle(e).position !== 'fixed') continue;
      const r = e.getBoundingClientRect(); if (r.width < 12 || r.height < 12 || r.width > 160 || r.height > 160 || r.bottom < 1 || r.top > innerHeight - 1) continue;
      if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || +getComputedStyle(e).opacity < 0.5) continue;
      if (!says(e) && ![...e.querySelectorAll('*')].some(says)) continue;
      const b = e.matches('button,a') ? e : e.querySelector('button,a,[role="button"]') || e, a = b.closest('a[href]');
      if (a && !/^(#|javascript:)/i.test(a.getAttribute('href'))) continue;
      b.setAttribute('data-preserve-topb', '');
      return { bottom: Math.round(innerHeight - r.bottom), side: Math.round(Math.min(r.left, innerWidth - r.right)) };
    }
    return null;
  });
  if (!r) return { state: 'none' };
  await page.evaluate(() => { const b = document.querySelector('[data-preserve-topb]'); b.removeAttribute('data-preserve-topb'); b.click(); });
  let at = h; for (let i = 0; i < 14 && at >= 40; i++) { await page.waitForTimeout(400); const y = await page.evaluate(() => scrollY); if (i > 3 && y === at) break; at = y; }
  return { state: 'shown', ...r, goes: at < 40 };
}
// What is wrong with the copy's, or null. Judged only where the live one shows and works.
export function topButtonFault(live, copy) {
  if (live?.state !== 'shown' || !live.goes || !copy || copy.error || copy.state === 'short') return null;
  if (copy.state !== 'shown') return 'gone';
  if (!copy.goes) return 'dead';
  return Math.abs(live.bottom - copy.bottom) > 24 || Math.abs(live.side - copy.side) > 24 ? 'misplaced' : null;
}
