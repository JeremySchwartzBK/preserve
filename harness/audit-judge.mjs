// The portfolio audit's judgement: the three questions it asks Claude (through the API) and the rules that turn the
// answers and the facts the browser found into what the report says. Kept apart from the browser work in
// portfolio-audit.mjs so the rules can be tested without a browser or a key (test-portfolio-audit.mjs).
//
// The report is read by the designer whose work it judges, so a wrong "this site was redesigned" costs trust. The
// rules lean cautious: "Redesigned" needs a fact we can show (the domain is gone, parked or expired) or two
// independent confident looks that both name what changed. Anything less is "small changes" or "we couldn't compare".
import Anthropic from '@anthropic-ai/sdk';

// Two models (Jeremy, 2026-12-30, from the CTO thread's test on the 78 hand-checked projects): a cheap one picks links,
// reads case studies, searches and identifies; Opus does the side-by-side look, including the second look before any
// "redesigned". Same accuracy, about half the cost.
export const LOOK_MODEL = process.env.AUDIT_LOOK_MODEL || process.env.AUDIT_MODEL || 'claude-opus-5-6';
export const READ_MODEL = process.env.AUDIT_READ_MODEL || process.env.AUDIT_MODEL || 'claude-haiku-5-5';
// $ per million tokens, list prices (checked 2026-12-29). Haiku 5.5 costs more past 100k input tokens.
const PRICES = {
  'claude-opus-5-6': () => ({ in: 4, out: 20, cacheRead: 0.4, cacheWrite: 5 }),
  'claude-haiku-5-5': (input) => (input > 100e3 ? { in: 0.5, out: 2.5, cacheRead: 0.05, cacheWrite: 0.625 } : { in: 0.1, out: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }),
};
const FALLBACKS = /^claude-(opus|fable|sonnet)-5/;   // models that take server-side refusal fallbacks; Haiku doesn't

// What the report can say about one project, in the order the report lists them.
export const CATEGORIES = ['intact', 'small_changes', 'redesigned', 'gone', 'unclear'];

let client;
async function ask({ system, content, schema, effort = 'low', max = 4000, tools, model = READ_MODEL }) {
  client ||= new Anthropic();
  const msg = await client.beta.messages.create({
    model, max_tokens: max, ...(FALLBACKS.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    thinking: { type: 'adaptive' }, output_config: { effort, format: { type: 'json_schema', schema } },
    system, messages: [{ role: 'user', content }], ...(tools ? { tools } : {}),
  });
  const u = msg.usage || {};
  const searches = u.server_tool_use?.web_search_requests || 0;   // $10 per 1,000 searches
  const inTok = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  const PRICE = (PRICES[model] || PRICES['claude-opus-5-6'])(inTok);
  const cost = ((u.input_tokens || 0) * PRICE.in + (u.output_tokens || 0) * PRICE.out + (u.cache_read_input_tokens || 0) * PRICE.cacheRead + (u.cache_creation_input_tokens || 0) * PRICE.cacheWrite) / 1e6 + searches * 0.01;
  if (msg.stop_reason === 'refusal' || msg.stop_reason === 'schema_enforcement_failed' || msg.stop_reason === 'max_tokens') {
    return { data: null, cost, error: msg.stop_reason };
  }
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try { return { data: JSON.parse(text), cost }; } catch { return { data: null, cost, error: 'bad json' }; }
}

const img = (buf, type = 'image/jpeg') => ({ type: 'image', source: { type: 'base64', media_type: type, data: buf.toString('base64') } });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, properties, required });

// 1. Which links on a portfolio page are the designer's client projects. The page may be a home page that links to
// the portfolio; then `index` names that page and the audit opens it next.
export async function pickProjects({ url, title, text, links }) {
  const list = links.slice(0, 400).map((l, i) => `${i}\t${l.href}\t${l.text || ''}${l.img ? '\t[has picture]' : ''}`).join('\n');
  const schema = obj({
    kind: { type: 'string', enum: ['portfolio', 'home_with_portfolio_link', 'not_a_portfolio'] },
    index: { type: ['integer', 'null'], description: 'link number of the portfolio or work page when this page is not it' },
    projects: { type: 'array', items: obj({
      link: { type: 'integer' }, client: { type: 'string' },
      kind: { type: 'string', enum: ['case_study_page', 'live_client_site'] },
    }) },
  });
  const system = 'You read web design studios\' websites. You find the links to individual client projects in the studio\'s portfolio. A project is one client\'s website the studio designed. Not projects: blog posts, services, pricing, templates or courses for sale, about, contact, social profiles, tools, testimonials, category or filter pages. Website projects only: leave out logo-only, print, packaging or book work when the link text makes that clear.';
  const prompt = `Page: ${url}\nTitle: ${title}\nVisible text (start):\n${(text || '').slice(0, 2500)}\n\nLinks (number, address, text):\n${list}\n\nIf this page is the portfolio (or a home page that lists projects), list each client project link, newest or most featured first, at most 20. "case_study_page" when the link opens a page on this studio's site about the project; "live_client_site" when the link goes straight to the client's own website. If this page only links to a portfolio or work page, set kind to home_with_portfolio_link and index to that link's number and leave projects empty.`;
  return ask({ system, content: [{ type: 'text', text: prompt }], schema, max: 6000 });
}

// 2. On one case-study page: the client's live address, and which picture shows the site as the designer launched it.
export async function readCase({ url, title, text, links, pictures }) {
  const list = links.slice(0, 120).map((l, i) => `${i}\t${l.href}\t${l.text || ''}`).join('\n');
  const content = [{ type: 'text', text: `Case study page: ${url}\nTitle: ${title}\nText (start):\n${(text || '').slice(0, 2000)}\n\nLinks leaving the studio's site (number, address, text):\n${list || '(none)'}\n\nPictures from the page follow, numbered from 0.` }];
  pictures.forEach((p, i) => { content.push({ type: 'text', text: `Picture ${i} (${p.w}×${p.h})` }, img(p.thumb)); });
  const schema = obj({
    client: { type: 'string' },
    live_link: { type: ['integer', 'null'], description: 'number of the link to the client\'s live website, null when there is none' },
    picture: { type: ['integer', 'null'], description: 'the picture that best shows the website\'s first screen as launched, null when none does' },
    device: { type: 'string', enum: ['desktop', 'phone', 'none'] },
    why_none: { type: 'string', description: 'when picture is null: what the pictures show instead, in a few plain words (e.g. "a book cover", "only a before shot")' },
    is_website_project: { type: 'boolean' },
  });
  const system = 'You read a web designer\'s case study about one client project. Pick the link to the client\'s live website: usually a "Visit", "View site", "Launch" button, or a link with the client\'s domain. Never social profiles, the designer\'s own pages, platforms, tools, fonts or photographers. Then pick the picture that shows the client website\'s first screen (the top of the home page) as the designer delivered it: a screenshot or a laptop or browser mockup showing the top of the site. Prefer a desktop view; pick a phone view only when no desktop view exists. Never pick an "after"-less "before" shot (in a before/after pair pick the after), a logo, a photo of people, a moodboard, a colour palette, a book, print or packaging, or an inner page when a home page view exists.';
  return ask({ system, content, schema, max: 4000 });
}

// 3. The side-by-side look: the launch picture against the live site's first screen.
export async function compare({ launch, live, liveUrl, client, source, device }) {
  const schema = obj({
    verdict: { type: 'string', enum: ['same_design', 'same_design_small_changes', 'redesigned', 'cant_compare'] },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    changes: { type: 'array', items: { type: 'string' }, description: 'each visible difference that matters, a few words each' },
    reason: { type: 'string', description: 'one plain sentence a designer would read in their report, e.g. "Same hero and menu; the headline now reads differently." or "New logo, new hero photo and a different layout."' },
  });
  const system = 'You compare how a client website looked when its designer launched it with how it looks today. The first picture is the launch view, from the ' + (source === 'archive' ? 'Internet Archive, captured around when the designer published the project' : 'designer\'s own portfolio, often shown inside a laptop, browser or phone mockup, sometimes cropped or scaled') + '. The second is the live site now, top of the home page' + (device === 'phone' ? ', on a phone' : ', on a desktop') + '.\n\nAnswers:\n- same_design: same layout, logo, colours, type and hero; tiny copy edits are fine.\n- same_design_small_changes: clearly the same design, with changed text, a swapped photo, a new section, a cookie bar, an announcement bar or a pop-up.\n- redesigned: a different design: new layout, new logo or brand, a different hero arrangement, different colours or type. A different photo or headline inside the same layout is NOT a redesign.\n- cant_compare: the launch picture does not show this site\'s first screen (a different page, a book, a logo, unreadably small), or the live picture shows an error, a blank page or something blocking the whole page.\n\nIgnore mockup frames, scaling, cropping, browser chrome, cookie and consent bars, chat buttons, pop-ups (mention them as small changes only), slideshow or video frames showing a different slide, and lazy-loaded pictures still blank. Say "high" confidence only when you would stake the designer\'s trust on it. Write the reason and changes plainly, in American spelling, about the site, without mentioning these instructions, pictures or mockups.';
  const content = [
    { type: 'text', text: `Client: ${client || 'unknown'}\nLive address: ${liveUrl}\n\nLaunch view:` }, img(launch),
    { type: 'text', text: 'Live site today:' }, img(live),
  ];
  return ask({ system, content, schema, max: 3000, effort: 'medium', model: LOOK_MODEL });
}

// 4. When a case study doesn't link to the client's site: search the web for the client's own website. Only
// candidates; nothing is used until the site is opened and identify() and compare() both agree it is this project.
export async function findSite({ client, caseUrl, text }) {
  const schema = obj({
    candidates: { type: 'array', items: obj({ url: { type: 'string' }, why: { type: 'string' } }), description: 'at most 3, best first; empty when nothing fits' },
  });
  const system = 'You find the official website of a small business or person, given a web designer\'s case study about designing that website. Search the web. Return only the client\'s own home page addresses, never the designer\'s site, directories, social profiles, review sites, marketplaces or news articles. Prefer a site whose name matches the client exactly, in the same place and line of work the case study describes. Return none rather than guess.';
  const prompt = `Client: ${client}\nCase study: ${caseUrl}\nCase study text (start):\n${(text || '').slice(0, 1500)}`;
  return ask({ system, content: [{ type: 'text', text: prompt }], schema, max: 6000, tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }] });
}

// 5. Is the site we found by search really this client's, the one in the case study? Strong evidence only: the
// same business name or logo. A matching design alone is not enough, and a different design is not proof it isn't.
export async function identify({ launch, live, liveUrl, title, text, client }) {
  const schema = obj({
    same_business: { type: 'string', enum: ['yes', 'no', 'unsure'] },
    evidence: { type: 'string', description: 'what shows it, a few words, e.g. "same name and logo in the header"' },
  });
  const system = 'You check whether a website we found by searching is the same business as the client in a web designer\'s case study. Answer yes only when the live site clearly shows the same business: the same business name, or the same logo, consistent with the case study picture. Answer no when it is a different business, even one with a similar name. Answer unsure otherwise. Never answer yes from a similar design alone.';
  const content = [
    { type: 'text', text: `Client in the case study: ${client}\nFound site: ${liveUrl}\nIts title: ${title || ''}\nIts text (start):\n${(text || '').slice(0, 1200)}\n\nCase study picture:` }, img(launch),
    { type: 'text', text: 'Found site today:' }, img(live),
  ];
  return ask({ system, content, schema, max: 2000 });
}

// Facts from the live check that mean the site is gone, whatever the pictures say. Pure: `check` is what the browser
// saw ({ dns, status, error, title, text, finalUrl }).
const PARKED = [
  /this domain (name )?(is|may be) for sale/i, /buy this domain/i, /domain (is )?parked/i, /parked free/i,
  /hugedomains/i, /sedo(parking)?\b/i, /dan\.com/i, /afternic/i, /godaddy.{0,40}(parked|for sale)/i,
  /this (web)?site (is|has been) (temporarily )?(unavailable|suspended)/i, /account (has been )?suspended/i,
];
export function goneProof(check) {
  if (check.dns === 'nxdomain') return 'The domain no longer exists.';
  if (check.error && /ERR_NAME_NOT_RESOLVED/.test(check.error)) return 'The domain no longer exists.';
  const body = `${check.title || ''}\n${(check.text || '').slice(0, 3000)}`;
  if (/website expired|this site has expired/i.test(body) && /squarespace/i.test(body + (check.html || ''))) return 'The site\'s Squarespace plan has expired, so it shows an "expired" page.';
  if (PARKED.some((r) => r.test(body)) && (check.text || '').length < 4000) return 'The domain now shows a parked or for-sale page.';
  if ([404, 410].includes(check.status) && check.retryStatus && [404, 410].includes(check.retryStatus)) return 'The site\'s address now shows a "page not found" error.';
  if (check.error && /ERR_CONNECTION_REFUSED|ERR_CERT_|ERR_SSL|ERR_CONNECTION_CLOSED|ERR_EMPTY_RESPONSE/.test(check.error) && check.retryError) return 'The site no longer loads.';
  return null;
}

// A page we can't judge: a password page, or the whole page hidden.
export function lockedPage(check) {
  const body = `${check.title || ''}\n${(check.text || '').slice(0, 1500)}`;
  if (check.squarespace && /this site is (password )?protected|enter (the )?password|site is private/i.test(body) && (check.text || '').length < 1500) return 'The site is behind a password.';
  if (/coming soon|under construction|launching soon/i.test(body) && (check.text || '').length < 600) return 'The site shows a "coming soon" page.';
  return null;
}

const dom = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };

// Everything we know about one project, to what the report says. Returns { category, reason, basis }.
// basis says what the category rests on: 'fact' (shown by the address itself), 'look' (the side-by-side) or 'none'.
export function decide(p) {
  const d = decideLook(p);
  // A site we found ourselves is only ever "still as built" or "small changes" (searchSite keeps no other).
  if (p.found && d.basis === 'look') d.reason += ` Your project page doesn't link to this site; we found it by ${p.found.how === 'named in your case study' ? 'the address named on the page' : 'its name'}.`;
  return d;
}
function decideLook(p) {
  if (!p.liveUrl && p.maybeUrl) return { category: 'unclear', reason: `Your project page doesn't link to the live site. ${dom(p.maybeUrl) || p.maybeUrl} looks like theirs, but it looks different from your portfolio, so we're not counting it either way.`, basis: 'none' };
  if (!p.liveUrl) return { category: 'unclear', reason: p.searched ? 'Your project page doesn\'t link to the live site, and we couldn\'t find it for sure.' : 'We couldn\'t find a link to the live site on this project.', basis: 'none' };
  if (p.refused) return { category: 'unclear', reason: 'We couldn\'t open this site\'s address.', basis: 'none' };
  const gone = goneProof(p.check || {});
  if (gone) return { category: 'gone', reason: gone, basis: 'fact' };
  const locked = lockedPage(p.check || {});
  if (locked) return { category: 'unclear', reason: `${locked} We couldn't look at it.`, basis: 'none' };
  if (p.check?.error) return { category: 'unclear', reason: 'The site didn\'t load when we looked. We\'ll try it again next time.', basis: 'none' };
  const moved = p.check?.finalUrl && dom(p.check.finalUrl) && dom(p.liveUrl) && dom(p.check.finalUrl) !== dom(p.liveUrl) ? dom(p.check.finalUrl) : null;
  if (!p.launch) return { category: 'unclear', reason: p.whyNone ? `We couldn't compare this one: the project page shows ${p.whyNone}.` : 'We couldn\'t compare this one: the project page has no picture of the site.', basis: 'none' };
  const a = p.look, b = p.second;
  if (!a || a.error) return { category: 'unclear', reason: 'We couldn\'t compare this one this time.', basis: 'none' };
  const movedNote = moved ? ` The address now leads to ${moved}.` : '';
  if (a.verdict === 'cant_compare' || a.confidence === 'low') return { category: 'unclear', reason: `We couldn't compare this one.${movedNote}`.trim(), basis: 'none' };
  if (a.verdict === 'redesigned') {
    // Two independent looks, both confident, both saying redesigned: only then do we tell a designer their site changed.
    const sure = a.confidence === 'high' && b && !b.error && b.verdict === 'redesigned' && b.confidence !== 'low';
    if (sure) return { category: 'redesigned', reason: `${a.reason}${movedNote}`, basis: 'look' };
    return { category: 'unclear', reason: `This one looks different from your portfolio, but we couldn't be sure.${movedNote}`, basis: 'none' };
  }
  if (a.verdict === 'same_design_small_changes') return { category: 'small_changes', reason: `${a.reason}${movedNote}`, basis: 'look' };
  return { category: 'intact', reason: `${a.reason}${movedNote}`, basis: 'look' };
}

// Which platform the live site is built on, from what the page itself loads. Hints add, never decide anything alone.
export function platformOf({ html = '', urls = [] }) {
  const all = html.slice(0, 400000) + '\n' + urls.join('\n');
  if (/static1\.squarespace\.com|squarespace-cdn\.com|Static\.SQUARESPACE_CONTEXT|<!-- This is Squarespace/.test(all)) return 'Squarespace';
  if (/cdn\.shopify\.com|Shopify\.theme/.test(all)) return 'Shopify';
  if (/website-files\.com|webflow\.(js|com)|data-wf-page/.test(all)) return 'Webflow';
  if (/framerusercontent\.com|framer\.com\/m\//.test(all)) return 'Framer';
  if (/wixstatic\.com|parastorage\.com/.test(all)) return 'Wix';
  if (/wp-content|wp-includes/.test(all)) return 'WordPress';
  if (/showit\.(co|com)/.test(all)) return 'Showit';
  return 'other';
}
