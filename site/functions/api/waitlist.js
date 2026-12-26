// Private beta sign-ups from the website (src/components/WaitlistForm.astro): a free portfolio audit request that also
// joins the waitlist. Kept with the other form submissions (functions/_save.js) as kind "waitlist"; the audit page's
// requests (api/audit.js) land in the same list.
import { save, clip } from '../_save.js';
const PLATFORMS = ['Squarespace', 'Webflow', 'Shopify', 'Framer', 'Wix', 'WordPress', 'Custom-built', 'Other'];
const SITES = ['1-4', '5-15', '16+'];
export const portfolioUrl = (v) => { const p = clip(v, 500); try { return /^https?:$/.test(new URL(p).protocol) ? p : null; } catch { return null; } };
export const onRequestPost = (context) => save(context, 'waitlist', (b) => portfolioUrl(b.portfolio) && ({
  portfolio_url: portfolioUrl(b.portfolio), audit_status: 'requested',
  consent: 'By giving us your email address, you consent to receiving marketing messages. You’ll also join the waitlist, and we’ll email you when Preserve opens to everyone.',
  platform: PLATFORMS.includes(b.platform) ? b.platform : null,
  sites_per_year: SITES.includes(b.sites) ? b.sites : null,
  utm_source: clip(b.utm_source, 100), utm_medium: clip(b.utm_medium, 100), utm_campaign: clip(b.utm_campaign, 100),
  ref: clip(b.ref, 40), referrer: clip(b.referrer, 200), landing: clip(b.landing, 200), page: clip(b.page, 200),
  // The site-wide source record (cookie pv_src: v visitor id, f first landing, p partner landings), kept whole.
  visitor_id: b.src && typeof b.src.v === 'string' ? clip(b.src.v, 40) : null,
  src: b.src && typeof b.src === 'object' && JSON.stringify(b.src).length < 4000 ? b.src : null,
}));
