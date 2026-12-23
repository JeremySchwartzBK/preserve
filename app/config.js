// Public settings for the app. The publishable key is meant to be in the browser; row-level rules protect the data.
export const SUPABASE_URL = 'https://uzgprpbhhrctklzumikn.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_jTU8T_Yd-vjaiZ9ysU94ww_2pJzFvCL';  // sb_publishable_... from Supabase, Settings > API Keys
export const HOME = 'https://preserve.studio';  // the marketing site: where signing out lands
export const VIEW = 'https://view.preserve.studio';  // preserve-view.pages.dev also still serves every Preserve
export const HOST = 'https://preserve-runner.jeremy-schwartz.workers.dev';  // the runner's host: the quick Adobe Fonts check at submit
export const GOOGLE = true;  // Google sign-in provider set up in Supabase 2026-12-21 (Google Cloud project preserve-518418)
export const TURNSTILE_SITEKEY = '0x4AAAAAAG8h6p9olJfkOm6f';  // Cloudflare Turnstile site key for starting with just an email; empty keeps it off
