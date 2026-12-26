// The audit page's form (src/components/AuditForm.astro). Audit requests join the private beta list with the home
// page's sign-ups (api/waitlist.js), so one list holds both.
import { save, clip } from '../_save.js';
import { portfolioUrl } from './waitlist.js';
export const onRequestPost = (context) => save(context, 'waitlist', (b) => portfolioUrl(b.portfolio) && {
  portfolio_url: portfolioUrl(b.portfolio), audit_status: 'requested', from: clip(b.from, 300),
});
