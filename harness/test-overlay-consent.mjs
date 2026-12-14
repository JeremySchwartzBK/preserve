// Consent banners that consent services add to a page (Rightway's Usercentrics "Privacy Settings" sheet, a shadow-root
// host div#usercentrics-root): the check's live reference picture kept the sheet the copy rightly drops, and held the copy
// for a first screen 18.6% different (2026-12-08). The overlay list now covers the common services.
// Usage: node test-overlay-consent.mjs
import assert from 'node:assert/strict';
import { launch, OVERLAY_HIDE_CSS, markPromos } from './lib.mjs';
const b = await launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 664 } });
  for (const host of ['div#usercentrics-root', 'aside#usercentrics-cmp-ui', 'div#onetrust-consent-sdk', 'div#CybotCookiebotDialog', 'div#iubenda-cs-banner', 'div#cookiescript_injected_wrapper', 'div#cmplz-cookiebanner-container']) {
    const [tag, id] = host.split('#');
    await p.setContent(`<!doctype html><body style="margin:0;height:2000px;background:#123"><h1>Site</h1><script>var d=document.createElement('${tag}');d.id='${id}';var r=d.attachShadow({mode:'open'});r.innerHTML='<div style="position:fixed;left:10px;right:10px;bottom:10px;height:300px;background:#fff">Privacy Settings</div>';document.body.appendChild(d)</script></body>`);
    assert.notEqual(await p.evaluate(() => document.elementFromPoint(195, 500).tagName), 'BODY', `${host} shows before`);
    await p.addStyleTag({ content: OVERLAY_HIDE_CSS });
    assert.equal(await p.evaluate(() => document.elementFromPoint(195, 500).tagName), 'BODY', `${host} hidden`);
  }
  // Named by class, id or attribute (CookieYes, Osano, Finsweet Cookie Consent on Webflow sites; HubSpot's cookie sheet
  // and Hotjar's survey box, Dec 11).
  for (const open of ['<div class="cky-consent-container"', '<div class="cc-window"', '<div fs-cc="banner"', '<div fs-consent-element="banner"', '<div id="hs-eu-cookie-confirmation"', '<div id="hs-banner-parent"', '<div class="_hj-widget-container _hj-widget-theme-light"', '<div class="_hj_feedback_container"']) {
    await p.setContent(`<!doctype html><body style="margin:0;height:2000px;background:#123"><h1>Site</h1>${open} style="position:fixed;left:10px;right:10px;bottom:10px;height:300px;background:#fff">Cookies</div></body>`);
    assert.notEqual(await p.evaluate(() => document.elementFromPoint(195, 500).tagName), 'BODY', `${open} shows before`);
    await p.addStyleTag({ content: OVERLAY_HIDE_CSS });
    assert.equal(await p.evaluate(() => document.elementFromPoint(195, 500).tagName), 'BODY', `${open} hidden`);
  }
  // Finsweet Consent Pro: the sheet sits in a shadow root under a host that is named only by an attribute (Katapult, Dec 11).
  await p.setContent(`<!doctype html><body style="margin:0;height:2000px;background:#123"><h1>Site</h1><script>var d=document.createElement('div');d.setAttribute('fs-consent-element','root');d.style.display='contents';var r=d.attachShadow({mode:'open'});r.innerHTML='<div style="position:fixed;left:10px;right:10px;bottom:10px;height:300px;background:#fff">Accept</div>';document.body.appendChild(d)</script></body>`);
  assert.notEqual(await p.evaluate(() => document.elementFromPoint(195, 500).tagName), 'BODY', 'the Consent Pro sheet shows before');
  await p.addStyleTag({ content: OVERLAY_HIDE_CSS });
  assert.equal(await p.evaluate(() => document.elementFromPoint(195, 500).tagName), 'BODY', 'and is hidden after');
  // Cookiebot's helper frames at the foot of the page take no room in the copy (Karriere PVS, Curia; Dec 10).
  await p.setContent(`<!doctype html><body style="margin:0"><div style="height:500px"></div><iframe class="CybotCookiebotHiddenIframe" name="__uspapiLocator"></iframe><iframe class="CybotCookiebotOffscreenIframe"></iframe></body>`);
  assert.ok(await p.evaluate(() => document.documentElement.scrollHeight) > 600, 'the helper frames add to the page before');
  await p.addStyleTag({ content: OVERLAY_HIDE_CSS });
  assert.equal(await p.evaluate(() => document.body.scrollHeight), 500, 'and take no room after');
  // A consent sheet placed by a window-sized layer that lets taps through (flora.ai, gap row 190): the layer is marked
  // as a promotion; a pass-through layer holding the page's own content is not.
  for (const [inner, want] of [['<div style="position:absolute;bottom:0;left:0;width:600px;pointer-events:auto;background:#000;color:#fff"><p>Cookie preferences</p><p>Essential cookies keep the site working.</p><button>Accept all</button><button>Reject non-essential</button></div>', true],
                               ['<main><h1>Welcome</h1><p>We use cookies.</p><button>Accept</button></main>', false]]) {
    await p.setContent(`<!doctype html><body style="margin:0;height:2000px"><h1>Site</h1><div id="lay" style="position:fixed;inset:16px;z-index:60;pointer-events:none">${inner}</div></body>`);
    await p.evaluate(markPromos);
    assert.equal(await p.evaluate(() => document.getElementById('lay').hasAttribute('data-preserve-promo')), want, `pass-through layer marked: ${want}`);
  }
  console.log('overlay consent: ok');
} finally { await b.close(); }
