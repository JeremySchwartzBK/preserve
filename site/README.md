# preserve.studio (the website)

First version, 2026-12-19 (thread "Choose how to build Preserve's website"; plan: https://claude.ai/artifact/X3yizNiMbQ3Ycme7wCqB5i).
Static site made with Astro, hosted on the Cloudflare Pages project `preserve-site`. The look is a stand-in in the app's
Plum style until Jeremy's Figma files arrive; visual choices live in `public/site.css`.

- Words: Jeremy edits Claude Docs; Claude moves changes into `src/content/` (Help articles, blog posts), `src/pages/`
  and `src/data/faq.json`. A Help article's file name is its fixed address (`/help/<file name>/`).
- Facts (prices, limits): `src/data/facts.json`, written as `{{name}}` in page and article text.
- Terms: `src/data/terms.json`. `node site/scripts/check-terms.mjs` fails when a retired term is still in the website,
  the app or the words shown on Preserves; it runs on every pull request.
- Entry fields: the Preserve field sends people to `app.preserve.studio/?start=<address>` (the app keeps the address
  through sign-in and opens New Preserve with it). The audit and contact forms are kept in the KV namespace
  `preserve-site-forms` (binding `FORMS`, `functions/`) until the audit and the mail service take them.
- Search engines are kept out until launch; build with `PUBLIC_INDEX=1` to let them in.

Build and preview: `npm ci && npm run build`, then
`npx wrangler pages deploy dist --project-name preserve-site --branch <name>` (branch `main` = production).
