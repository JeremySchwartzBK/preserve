// The check's phone-menu test taps the menu button a visitor would tap, and judges the menu by what it does. It only
// knew Squarespace's menus and took the first "menu" button Playwright calls visible: on a site whose closed menu panel
// sits just off screen, that was the panel's own close button, nothing opened, and the copy was held with "phone menu
// doesn't open" while it opens fine (gap row 151). Usage: node test-check-phone-menu.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve } from './gate.mjs';
import { check } from './check.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-cpm-'));
const head = `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif;background:#fff}
header{position:fixed;top:0;left:0;right:0;height:60px;background:#123;z-index:5}.page{height:3000px;padding-top:80px}
.open{position:absolute;right:12px;top:10px;width:40px;height:40px;background:#fc0;border:0}
.panel{position:fixed;inset:0;background:#0a6;transform:translateX(-100%);transition:transform .2s;z-index:6}
.panel .close{position:absolute;left:-60px;top:10px;width:40px;height:40px;background:#f00;border:0}
body.on .panel{transform:none}body.on .panel .close{left:12px}body.on .open{display:none}</style>`;
// Another platform's menu: the close button sits inside the panel, off screen while the menu is closed, and comes first.
fs.writeFileSync(path.join(dir, 'other.html'), `${head}<header><div class="panel"><button class="close" aria-label="Toggle Menu" onclick="document.body.classList.remove('on')"></button></div>
<button class="open" aria-label="Open Menu" onclick="document.body.classList.add('on')"></button></header><div class="page">Hello</div>`);
// The same menu, broken: the button does nothing.
fs.writeFileSync(path.join(dir, 'broken.html'), `${head}<header><div class="panel"><button class="close" aria-label="Toggle Menu"></button></div>
<button class="open" aria-label="Open Menu"></button></header><div class="page">Hello</div>`);
// Squarespace's own: still judged by its open mark.
fs.writeFileSync(path.join(dir, 'sq.html'), `${head}<style>.header-menu{position:fixed;inset:60px 0 0;background:#0a6;visibility:hidden}.header--menu-open .header-menu{visibility:visible}</style>
<header class="header"><button class="header-burger-btn open" onclick="this.closest('header').classList.toggle('header--menu-open')"></button><div class="header-menu"></div></header><div class="page">Hello</div>`);
// Shopify's stock theme: the drawer is not pinned itself; it hangs from a header that stays with the scroll, inside a
// details element the button opens. Every store on that theme was held while its menu opened (measuring batch a, K5).
const stock = (works) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif;background:#fff}
.hd{position:sticky;top:0;height:60px;background:#123;z-index:5}.page{height:3000px}
summary{list-style:none;width:44px;height:44px;margin:8px;background:#fc0}
#drawer{position:absolute;top:100%;left:0;width:100%;height:calc(100vh - 60px);background:#0a6;visibility:hidden;transform:translateX(-100%)}
details[open] #drawer{visibility:visible;transform:none}</style>
<div class="hd"><details class="drawer-container"${works ? '' : ' onclick="event.preventDefault()"'}><summary role="button" aria-label="Menu" aria-controls="drawer"></summary><div id="drawer"><a href="/a">Shop</a></div></details></div><div class="page">Hello</div>`;
fs.writeFileSync(path.join(dir, 'stock.html'), stock(true));
fs.writeFileSync(path.join(dir, 'stock-broken.html'), stock(false));
// Webflow's: the bar scrolls away with the page and the menu drops out of it, so nothing is pinned. The panel isn't
// showing at all until the tap (Doftek, Webflow round 0). A hero slide swapped in by the same tap is no menu.
const wf = (how) => `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;font:16px sans-serif;background:#fff}
.bar{position:absolute;top:0;left:0;right:0;height:70px;background:#fff}.btn{float:right;width:44px;height:44px;margin:12px;background:#fc0}
.overlay{position:absolute;top:100%;left:0;right:0;display:none;height:900px;background:#0a6}.slide{height:600px;margin-top:70px;background:#246}.slide.b{display:none;background:#642}.page{height:3000px}</style>
<div class="bar" role="banner"><div class="btn" role="button" aria-label="menu" onclick="${how}"></div><div class="overlay"><a href="/a">Home</a><a href="/b">Work</a><a href="/c">About</a></div></div>
<div class="slide a"><a href="/a">See</a></div><div class="slide b"><a href="/b">See</a></div><div class="page">Hello</div>`;
fs.writeFileSync(path.join(dir, 'wf.html'), wf("document.querySelector('.overlay').style.display='block'"));
// An accessibility widget's button, labelled as a menu and first in the page, is not the site's menu button.
fs.writeFileSync(path.join(dir, 'wf-widget.html'), wf("document.querySelector('.overlay').style.display='block'").replace('<div class="bar"', '<div role="button" aria-label="Accessibility menu" style="position:fixed;right:10px;bottom:10px;width:44px;height:44px;background:#40c;z-index:9"></div><div class="bar"'));
fs.writeFileSync(path.join(dir, 'wf-broken.html'), wf("document.querySelector('.slide.a').style.display='none';document.querySelector('.slide.b').style.display='block'"));
// A bare link home that only says which part it opens (Studio Swaai, 2026-12-27; other platforms).
const tied = (works) => `${head}<header><a href="/" aria-controls="nav" class="open"${works ? ` onclick="event.preventDefault();document.body.classList.add('on')"` : ' onclick="event.preventDefault()"'}></a><div class="panel" id="nav"><a href="/a">Shop</a></div></header><div class="page">Hello</div>`;
fs.writeFileSync(path.join(dir, 'tied.html'), tied(true)); fs.writeFileSync(path.join(dir, 'tied-broken.html'), tied(false));
// The heading of a fold with only a label (Contourkin), and a header button that says it opens a drawer (Dorina).
fs.writeFileSync(path.join(dir, 'fold.html'), stock(true).replace(' role="button"', '').replace(' aria-controls="drawer"', ''));
fs.writeFileSync(path.join(dir, 'fold-broken.html'), stock(false).replace(' role="button"', '').replace(' aria-controls="drawer"', ''));
fs.writeFileSync(path.join(dir, 'drawer-broken.html'), `${head}<header><button class="open header--drawer-toggle" aria-label="Toggle drawer" aria-haspopup="menu"></button><button class="cart-drawer" aria-label="Cart" style="float:right" onclick="document.body.classList.add('on')">Cart</button><div class="panel"><a href="/a">Shop</a></div></header><div class="page">Hello</div>`);
// A part of the theme's own making round a menu icon (Tenn Travel).
fs.writeFileSync(path.join(dir, 'icon-broken.html'), `${head}<header><modal-trigger class="open" style="cursor:pointer"><svg width="30" height="30"><use href="#svg-icon-menu"></use></svg></modal-trigger><div class="panel"><a href="/a">Shop</a></div></header><div class="page">Hello</div>`);
// A bare link round a letter of an icon font, whose menu answers a finger and not a mouse (Buzzclear).
const glyph = (on) => `${head}<header><a class="open" style="cursor:pointer"${on ? ` ontouchstart="document.body.classList.add('on')"` : ''}><i class="fc fc-hamburguer" style="display:block;width:30px;height:30px"></i></a><div class="panel"><a href="/a">Shop</a></div></header><div class="page">Hello</div>`;
fs.writeFileSync(path.join(dir, 'glyph.html'), glyph(true)); fs.writeFileSync(path.join(dir, 'glyph-broken.html'), glyph(false));
// The plain word, with no label or name (Little Cup Coffee).
fs.writeFileSync(path.join(dir, 'word-broken.html'), `${head}<header><button>Menu</button><div class="panel"><a href="/a">Shop</a></div></header><div class="page">Hello</div>`);
const srv = await serve(dir);
const base = `http://127.0.0.1:${srv.address().port}`;
try {
  for (const [name, want] of [['other', 'pass'], ['broken', 'fail'], ['sq', 'pass'], ['stock', 'pass'], ['stock-broken', 'fail'], ['wf', 'pass'], ['wf-broken', 'fail'], ['wf-widget', 'pass']]) {
    const r = await check(`${base}/${name}.html`, 'mobile', { shotPrefix: path.join(dir, name), isCopy: false });
    assert.equal(r.mobileMenu, want, `${name}: the phone menu test says ${want}`);
  }
  process.env.PRESERVE_PLATFORM = 'shopify';
  for (const [name, want, off] of [['tied', 'pass'], ['tied-broken', 'fail'], ['fold', 'pass'], ['fold-broken', 'fail'], ['drawer-broken', 'fail'], ['icon-broken', 'fail'], ['glyph', 'pass'], ['glyph-broken', 'fail'], ['word-broken', 'fail'], ['glyph', 'fail', 'menuFingerTap'], ['tied-broken', 'n/a', 'menuByWhatItOpens']]) {
    if (off) process.env.PRESERVE_OFF = off;
    const r = await check(`${base}/${name}.html`, 'mobile', { shotPrefix: path.join(dir, name), isCopy: false });
    delete process.env.PRESERVE_OFF;
    assert.equal(r.mobileMenu, want, `${name}${off ? ' switched off' : ''}: the phone menu test says ${want}`);
  }
} finally { srv.close(); }
console.log('check phone menu: ok');
process.exit(0);
