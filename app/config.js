// Public settings for the app. The publishable key is meant to be in the browser; row-level rules protect the data.
export const SUPABASE_URL = 'https://uzgprpbhhrctklzumikn.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_jTU8T_Yd-vjaiZ9ysU94ww_2pJzFvCL';  // sb_publishable_... from Supabase, Settings > API Keys
export const HOME = 'https://preserve.studio';  // the marketing site: where signing out lands
export const VIEW = 'https://view.preserve.studio';  // preserve-view.pages.dev also still serves every Preserve
export const HOST = 'https://preserve-runner.jeremy-schwartz.workers.dev';  // the runner's host: the quick Adobe Fonts check at submit
export const GOOGLE = true;  // Google sign-in provider set up in Supabase 2026-12-21 (Google Cloud project preserve-518418)
// The Terms of Use version every start screen asks people to agree to (Jeremy, 2026-12-30: one blanket font promise in
// the terms replaces asking "I have the rights" for each font). Empty keeps it off: no terms line, and review asks per
// font as before. Going live: set this to the version on preserve.studio/terms/, deploy the app, then set the same
// version in the database (platform/schema-terms.sql), in that order.
export const TERMS_VERSION = '';
export const TURNSTILE_SITEKEY = '0x4AAAAAAG8h6p9olJfkOm6f';  // Cloudflare Turnstile site key for starting with just an email; empty keeps it off
