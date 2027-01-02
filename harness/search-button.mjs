// The header's search button, pressed on the live page and in the copy: does a search box come into view? Many Shopify
// themes make it a link to /search that their script answers with a panel; in the copies of some fifteen stores it only
// showed the note about links, and every one had passed the check (Shopify working set, 2027-01-02). A press whose page
// leaves for its search page says so ("leaves"), and is no fault of the copy's.
const boxShown = (page) => page.evaluate(() => [...document.querySelectorAll('input[type="search"],input[name="q"],input[role="combobox"]')].some((e) => {
  const r = e.getBoundingClientRect(); return r.width > 40 && r.height > 8 && r.right > 10 && r.left < innerWidth - 10 && r.bottom > 0 && r.top < innerHeight && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}));
export async function readSearchButton(page) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  const at = await page.evaluate(() => {
    const own = (e) => { const a = e.closest('a[href]'); if (a) { try { const u = new URL(a.getAttribute('href'), location.href); if (/\/search\/?$/.test(u.pathname) && u.search.length < 2) return true; } catch { /* not an address */ } if (!/^(#|javascript:|$)/i.test(a.getAttribute('href'))) return false; }
      return /(^|[^a-z])search([^a-z]|$)/i.test([e.id, e.getAttribute('class') || '', e.getAttribute('aria-label') || '', e.getAttribute('title') || ''].join(' ').replace(/([a-z])([A-Z])/g, '$1 $2')); };
    for (const e of document.querySelectorAll('a[href],button,summary,[role="button"]')) {
      const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.top < 0 || r.top > Math.min(260, innerHeight * 0.4) || r.left < 0 || r.right > innerWidth + 1 || !own(e)) continue;
      if (e.matches('[type="submit"]') || /close|clear|reset/i.test((e.getAttribute('class') || '') + (e.getAttribute('aria-label') || ''))) continue;
      const x = r.x + r.width / 2, y = r.y + r.height / 2, h = document.elementFromPoint(x, y); if (h && (e.contains(h) || h.contains(e))) return [x, y];
    }
    return null;
  });
  if (!at) return { state: 'none' };
  if (await boxShown(page)) return { state: 'always' };
  const was = page.url().split('#')[0];
  await page.mouse.click(at[0], at[1]);
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(300); if (page.url().split('#')[0] !== was) return { state: 'leaves' }; if (await boxShown(page).catch(() => false)) return { state: 'opens' }; }
  return { state: 'nothing' };
}
// Judged only where the live button brings a box into view and the copy has a button that brings none.
export const searchDead = (live, copy) => live?.state === 'opens' && copy?.state === 'nothing';
