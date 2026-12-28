// A "prove you are human" box that stood in a form keeps its room in the copy as an empty box (build.mjs
// keepCaptchaSpace). wepropel.org, Dec 23: the newsletter form's reCAPTCHA box (304 by 78) was taken out whole, the
// button under it moved up 78 px and the footer with it. The floating badge of an invisible one, a box held off the
// page, and one that drew nothing still go, as they hold no room.
// Usage: node test-captcha-space.mjs
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { keepCaptchaSpace } from './build.mjs';

const frame = '<iframe title="reCAPTCHA" width="304" height="78" src="https://www.google.com/recaptcha/api2/anchor?k=x"></iframe>';
const html = `<form id="f"><input name="email">
<div id="box" data-sitekey="k" class="w-form-formrecaptcha g-recaptcha g-recaptcha-error"><div style="width: 304px; height: 78px;"><div>${frame}</div><textarea class="g-recaptcha-response" style="display: none;"></textarea></div></div>
<input type="submit" value="Go"></form>
<div id="shop-hcaptcha-badge-container"><div class="info"><span>Protected by hCaptcha</span></div></div>
<div class="grecaptcha-badge" style="width: 256px; height: 60px; position: fixed; bottom: 14px; right: -186px;"><div>${frame}</div></div>
<div id="off" class="g-recaptcha" style="position: absolute; left: -9999px"><div style="width: 304px; height: 78px;">${frame}</div></div>
<div id="none" class="g-recaptcha"></div>`;
let $ = cheerio.load(html); keepCaptchaSpace($);
assert.equal($('#box').length, 1, 'the box in the form stays');
assert.equal($('#box').children().length, 1); assert.equal($('#box iframe, #box textarea').length, 0, 'emptied of its frame and field');
assert.match($('#box > div').attr('style'), /width:304px;.*height:78px/, 'room of the size its code had drawn');
assert.equal($('.grecaptcha-badge').length + $('#shop-hcaptcha-badge-container').length + $('#off').length + $('#none').length, 0, 'badge, off-page box and empty box go');
assert.equal($('#f input').length, 2);
process.env.PRESERVE_OFF = 'captchaSpace'; $ = cheerio.load(html); keepCaptchaSpace($);
assert.equal($('[class*="recaptcha"]').length, 0, 'with the rule off all go, as before');
console.log('captcha space: ok');
