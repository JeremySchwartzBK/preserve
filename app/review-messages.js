// What the review screen says about each kind of suspected issue the quality check can find (harness/gate.mjs codes).
// One source for both the runner (platform/runner.mjs writes it on each marker) and the app (which shows it, so
// Preserves already in review get today's wording too).
//
// Rules (Jeremy, 2026-11-18 to 11-21, audit "Suspected-issue messages", flow critique question 5, Gucha Gucha review):
// one sentence about the spot the marker sits on (the marker already shows where, so no quotes from elsewhere on the
// page); about the layout on screen only; plain words, never jargon or tech terms (no "stylesheet", "widget", "pixels",
// "viewport" or screen widths); never "tablet". One shape for every message: "The <part> is … here, but … on your site."
// e.g. "The text is static here, but moves on its own on your site." Say "static", never "still" (which also reads as
// "as before"). The part (n) comes from the block's kind (runner nounOf: Image, Text, Button, Gallery, Video, Form,
// Section, Header, Footer), else "content". The "Your site" / "Preserve" pictures beside each one
// (harness/finding-crops.mjs) show the rest.

// On a marker. n: what the marker is on, lower case.
export const SPOT_MESSAGES = {
  'first-screen-differs': () => 'The first screen looks different here than on your site.',
  'page-differs': (n) => `The ${n} looks different here than on your site.`,
  'blocks-stay-invisible': (n) => `The ${n} is hidden here, but visible on your site.`,
  'widget-frozen': (n) => `The ${n} is static here, but moves on its own on your site.`,
  'entrance-missing': (n) => `The ${n} is already in place here, but comes in as you scroll on your site.`,
  'missing-on-scroll': (n) => `The ${n} doesn't show up here as you scroll, but does on your site.`,
  'scroll-effect-lost': (n) => `The ${n} doesn’t move or fade in as you scroll here, but does on your site.`,
  'section-backdrop-differs': (n) => `The ${n} has a different background colour here than on your site.`,
  'top-bar-not-held': () => 'The bar across the top stays in place as you scroll on your site, but scrolls away here.',
  'top-bar-missing': () => 'The bar across the top of your site is missing here when the page opens.',
  'top-bar-not-back': () => 'On your site the bar across the top comes back when you scroll up again, but here it stays away.',
  'top-bar-stays': () => 'The bar across the top stays in place as you scroll down here, but goes away on your site.',
  'hover-effect-lost': (n) => `The ${n} doesn’t change when you point at it here, but does on your site.`,
  'drag-lost': (n) => `The ${n} can’t be dragged or swiped here, but can on your site.`,
  'parts-overlap-differently': (n) => `The ${n} overlaps other parts differently here than on your site.`,
  'part-size-differs': (n) => `The ${n} is a different size here than on your site.`,
  'part-moved': (n) => `The ${n} sits in a different place here than on your site.`,
  'row-starts-elsewhere': () => 'A row starts at a different item here than on your site.',
  'left-over-part': () => 'Something shows here that isn\'t on your site.',
  'picture-size-differs': () => 'The image is a different size here than on your site.',
  'text-wraps-differently': () => 'The text breaks onto a different number of lines here than on your site, often a sign the font is slightly different.',
  'part-cut-off': (n) => `The ${n} runs off the edge of the screen here, but fits on your site.`,
  'broken-images': () => 'The image is missing here, but shows on your site.',
  'blank-images': () => 'The image is blank here, but shows on your site.',
  'menu-row-dead': () => 'Part of the opened menu does nothing here, but opens more on your site.',
  'menu-stays-open': () => 'The opened menu can\u2019t be closed here with its close button.',
  'card-colours': () => 'Choosing a color on a product doesn\u2019t change its photo as it does on the original site.',
  'film-bar': () => 'The video shows its player controls from the start here, but not on your site.',
  'search-dead': () => 'The search button doesn\u2019t open anything here, but does on your site.',
  'top-button': () => 'The button that goes back to the top doesn\u2019t behave as it does on the original site.',
  'menu-down-page': () => 'Opened part way down the page, the menu doesn\u2019t behave as it does on the original site.',
  'menu-backdrop': () => 'The page behind the open menu isn\u2019t darkened or blurred here, as it is on the original site.',
  'row-dead': () => 'A row that opens on your site does nothing here.',
  'row-stays-open': () => 'A row that opens here doesn’t close again, but does on your site.',
  'phone-menu-broken': () => 'The menu doesn’t open here, but opens on your site.',
  'menu-misplaced': () => 'The dropdown menu opens in a different place here than on your site.',
  'menu-height-off': () => 'The opened menu is taller or shorter here than on your site.',
  'dropdown-broken': () => 'The dropdown menu doesn’t open here, but opens on your site.',
  'gallery-does-not-advance': () => 'The gallery’s arrows don’t move it here, but do on your site.',
  'gallery-does-not-autoplay': () => 'The gallery is static here, but plays on its own on your site.',
  'gallery-blank-slide': () => 'The gallery shows an empty frame here, but not on your site.',
  'gallery-dots-broken': () => 'The slideshow’s dots don’t change the picture here, but do on your site.',
  'gallery-drag-broken': () => 'Dragging the slideshow doesn’t move it here, but does on your site.',
  'pointer-missing': () => 'The pointer disappears here, but on your site your own pointer follows the mouse.',
  'video-hidden': () => 'The video is hidden behind a picture here, but plays on your site.',
  'arrows-lost': () => 'The arrows beside a row of items don’t move it here, but do on your site.',
  'video-not-playing': () => 'The video doesn’t play here, but plays on your site.',
  'animation-flattened': () => 'The animated image is static here, but moves on your site.',
  'frame-missing': () => 'The embedded content (such as a sign-up form, booking tool or map) is missing here, but shows on your site.',
  'frame-size-differs': () => 'The embedded content (such as a form, booking tool or map) is cropped or a different size here than on your site.',
  'page-takes-no-clicks': 'Links and buttons don’t respond here, but do on your site.',
  'overlay-left': () => 'A popup or banner from your site shows here, covering part of the page.',
  'links-saved-as-picture': () => 'A menu or list of links from your site shows here as a flat picture, so it doesn’t react or open.',
  'control-does-nothing': (n) => `The arrows or dots don’t move the ${n} here, but do on your site.`,
  'control-moves-differently': (n) => `The ${n} looks broken while it moves here, but moves smoothly on your site.`,
  'control-missing': (n) => `The ${n}’s arrows or dots are missing here, but show on your site.`,
  'control-looks-different': (n) => `The ${n}’s arrows or dots look different here than on your site.`,
};

// For what the check couldn't place on the page (listed with the others, without a letter).
export const PAGE_MESSAGES = {
  'page-length-differs': 'The page is longer or shorter here than on your site, so something may be missing or extra. Scroll through both to compare.',
  'font-not-on-google-fonts': 'One of your site’s fonts wasn’t available to us, so some text here uses a plain stand-in.',
  'unhandled-address': 'Some contact details may not be replaced with placeholders here. Check the emails, phone numbers and addresses on the page.',
  'no-reference': 'Your site couldn’t be opened to compare, so please check the whole page yourself.',
  'copy-did-not-load': 'The Preserve didn’t finish loading when we checked it.',
  'overlay-left': 'A popup or banner from your site may show here, covering part of the page.',
};

// Found by the check but never shown to the person: they can't see or judge these in review (other screen sizes,
// resizing the window) or they are ours to fix (leftovers from Squarespace or our capture, our own styling swap, the
// visitor note). They stay in the job's verdict for our triage.
export const HIDDEN = new Set(['differs-at-other-widths', 'breaks-on-resize', 'own-stylesheet-mismatch', 'squarespace-styles-left',
  'squarespace-addresses-left', 'capture-addresses-left', 'outside-requests', 'replica-notice-missing', 'buy-button-no-note']);

const part = (noun) => (noun || 'content').toLowerCase();
export const spotMessage = (code, noun) => (SPOT_MESSAGES[code] || ((n) => `The ${n} looks different here than on your site.`))(part(noun));
// One slideshow or gallery, several things wrong with how it moves: one marker, one sentence (Jeremy, 2026-11-23:
// five findings on one hero slideshow read as five issues). What each kind says it doesn't do here.
export const MOVES = {
  'gallery-does-not-autoplay': 'play on its own', 'widget-frozen': 'play on its own', 'entrance-missing': 'come in as you scroll', 'gallery-does-not-advance': 'move with its arrows',
  'gallery-dots-broken': 'change with its dots', 'drag-lost': 'move when dragged', 'gallery-drag-broken': 'move when dragged',
  'hover-effect-lost': 'change when you point at it', 'control-does-nothing': 'move with its arrows or dots',
};
export const groupMessage = (codes) => {
  const ways = [...new Set(codes.map((c) => MOVES[c]).filter(Boolean))];
  if (!ways.length) return spotMessage(codes[0], 'slideshow');
  const list = ways.length === 1 ? ways[0] : ways.slice(0, -1).join(', ') + ' or ' + ways[ways.length - 1];
  return `The slideshow doesn’t ${list} here, but does on your site.`;
};
export const pageMessage = (code) => PAGE_MESSAGES[code] || (SPOT_MESSAGES[code] ? SPOT_MESSAGES[code]('content') : 'Something looks different here than on your site.');
