# Preserve platform: copies that belong to accounts

Started 2026-10-15 (thread "Core copy gaps before user flows"), building on `product/accounts-billing-copies-review.md`.
This is the layer between the copy job (`prototype/harness/make-copy.mjs`) and the user experiences: who owns a copy,
how it is addressed, and how visitors are served.

## What's here

| File | What it is | Status |
|---|---|---|
| `schema.sql` | Data model for Supabase (Postgres): person, studio, studio_member, copy, copy_name, copy_version, copy_job, copy_pin, notification; row-level access rules | Loaded and tested on local Postgres 16 (a person sees only their studio's copies; can't add copies to another studio) |
| `worker/src/index.js` | One Cloudflare Worker that serves every copy from R2 | 21 of 21 local checks pass (`worker/test-local.mjs`) |
| `worker/copy-store.mjs` | Uploads a copy version to R2 and writes the lookup records to KV | Tested locally; real-account backend written, not yet run |
| `schema-findings.sql` | Quality-check findings as pins (kind `finding`), refine/approve updated, `finding_triage` view | Loaded 2026-10-16 |
| `schema-pages-captures.sql` | Page level (`copy_page`, `copy_pin.page_id`, `copy_version.pages` + `pipeline_version`, version reserved at queue time via `copy.next_version`, `copy.page_count`) and stored captures (`copy_capture`, `capture_due` retention view) | Loaded 2026-10-18 |
| `schema-page-serving.sql` | `copy_version.storage_format`: 1 = original single-page R2 layout, 2 = page layout (shared `copies/<id>/a/`, pages under `v<n>/p/<page>/`); the runner writes 2 for new versions and the lookup record gains `fmt` and `pages` | Loaded 2026-10-18 |
| `schema-runner.sql` | Several runners at once: job leases (`claim_copy_job`, `renew_copy_job`, `release_copy_job`), max 3 jobs per website, refinements first; `serving_outbox` filled by triggers so the runner publishes only changed copies | Loaded 2026-10-18 |
| `schema-review-flow.sql` | Accept goes live if the plan has a free live spot, otherwise starts Archived (`approve_copy`); plan limit counts live Preserves for accept and restore (`live_copy_count`, `set_copy_status`); suspected-issue answers `ignore` / `fix` / `not-a-problem` | Loaded 2026-10-29 |
| `schema-fonts.sql` | The review's Fonts step on real Preserves: `copy_version.fonts` (rows the runner writes), `copy_font` (the person's choice per font), `studio_font` (uploaded files, "Your fonts", checked by the runner), `copy_font_log` (every choice, upload and the confirmation at Accept Preserve, with who and when); `set_font_choice`, `upload_font`, `certify_fonts` work only during review. The viewer swaps fonts from KV `fonts:<id>` (runner `fontSwaps`) without rebuilding the Preserve | Not loaded yet |
| `schema-wake.sql` | Instant runner wake-up: `pg_net` call to the host's `/wake` when a copy job is queued or `serving_outbox` gets a row, with the secret from Vault (`runner_wake_secret`); the one-minute check stays as backup | Not loaded yet |
| `schema-guards.sql` | Misuse guards (2026-11-11): 20 new Preserves per studio per 24 hours (`studio.daily_limit`, deleting doesn't give it back), only ordinary public addresses, a fair queue across studios, accept only during review, limits on pins and font uploads, and functions callable only by signed-in people. Test: `bash test-db.sh` | Not loaded yet |
| `schema-review-links.sql` | Private review links (2026-11-11): `review_link(copy)` gives the app a signed link to a Preserve in review, good for 12 hours. Returns nothing until the Vault secret `review_link_secret` exists. |
| `schema-adobe.sql` | Adobe Fonts connection (2026-11-22): a studio pastes its Adobe Fonts API token once (kept in Vault; `connect_adobe`, `disconnect_adobe`, `set_adobe_accepted_too`). The runner keeps a "Preserve" web project in their Adobe account with the fonts their Preserves use (`adobe.mjs`), checks the key and that the fonts load once a day, and the viewer loads the kit over the lookalikes. Test: `bash test-db.sh`, `node test-adobe.mjs` | Not loaded yet |
| `schema-refined-review.sql` | Review after a refinement (2026-12-03): an issue called fixed (`copy_pin.meta.outcome`) is left out of the next refinement (`refine_copy`); `request_manual_review` (any issue called not fixed) sets `copy.manual_review_at` and `flagged_at` and sends the case to the Airtable automation "Manual review requested" with pg_net (Vault secret `manual_review_hook` = its webhook address; nothing is sent without it); Accept and Refine wait until we clear `manual_review_at`. Test: `bash test-db.sh` | Not loaded yet |
| `schema-payments.sql` | Paying at Accept (2026-12-26): prices in `payment_settings` (home page, extra page, launch special, packs; one update changes them), `purchase` records, a Preserve balance per studio (`studio.preserves_left`), `approve_copy` free until `paying_from` is set and for Unlimited studios, otherwise from the balance or `payment-needed`; `checkout_open` / `checkout_paid` / `checkout_expired` for the host's Stripe code (`host/src/payments.js`), `unaccept_copy` (24 hours), `payments_sweep` (settles payments, marks a studio Acquired). Test: `bash test-db.sh`, `node host/test-payments.mjs` | Not loaded yet |
| `schema-add-pages.sql`, `add-pages.mjs` | Adding pages during review (2026-12-29): `add_copy_pages(copy, urls)` adds waiting `copy_page` rows (same site, within `studio.page_limit`, not once accepted, not while three other Preserves wait unpaid once paying) and queues a pages job (`copy_job.kind = 'pages'`, attempt 0). The runner (`runPagesJob`) makes only the waiting pages, carries the other pages forward from storage, re-links all of them and adds the new pages' findings. One job per Preserve at a time; Accept and checkout wait while pages are waiting (`offer_open`); a pages job never restarts the 14 days, and pages added in the last three days add three days once (`copy.pages_late_at`). Test: `node test-add-pages.mjs` | Not live |
| `schema-pages-later.sql` | Pages made after the homepage (2026-12-30). Homepage first: with `pages_settings.home_first_from` set, a new Preserve's first job makes only its homepage, review opens, and its chosen pages are made right after by a pages job, `RUNNER_PAGES_TOGETHER` (default 2) side by side. "Your new pages are ready" email after each pages job (`pages_email_outbox`, `mark_pages_emailed`, host minute cron; off until `email_settings.pages_emails_from` is set). Ready email names pages still being made (`copy_pages_waiting`). | Not live |
| `address-guard.mjs` | The runner refuses addresses that point at itself or a private network, and passes none of its keys to the copy job. Test: `node test-address-guard.mjs` | In the runner from the next deploy |
| `capture-store.mjs` | Packs a page's original capture into R2 `captures/<copy>/<page>/a<attempt>/` (tar.gz parts + index), restores and deletes it. Never served. Test: `node test-captures.mjs` | Used by the runner from 2026-10-18 |
| `worker/wrangler.toml` | Config for deploying as a standalone Worker (needs Workers Scripts: Edit on the key, which it doesn't have) | Not used yet |
| `worker/migrate.mjs`, `worker/test-live.mjs` | Upload the five test copies; check the deployed copies in a browser | Run 2026-10-16: 40 of 40 checks pass |
| `live-copies.md` / `.json` | Links, IDs and embed snippet for the copies on the new platform | Live |

## Addresses

- **Permanent:** `/c/<copyId>/` (8 characters, e.g. `k7f2qx9m`, never changes). Embed snippets use `/c/<copyId>/desktop` or `/mobile`, so nothing a designer pasted ever breaks.
- **Friendly:** `/<studio>/<name>/`, e.g. `/acme/minaab/`. Names are per studio, so two designers can both have "minaab". A renamed copy's old names redirect (301) to the new one.
- Both live on a copies domain separate from the app's sign-in domain (not yet picked; workers.dev until then).

Copy files now use relative paths (`a/<file>`, `mobile`), so the same folder works under `/c/<id>/`, under a friendly name, on the interim Pages site, or in any folder on a customer's own host. Changed in `harness/export-static.mjs` and `scrub.py` on 2026-10-15.

## How serving works

- R2 holds files at `copies/<copyId>/v<version>/{desktop.html, mobile.html, a/<file>}`. A new capture is uploaded as a new version; visitors switch only when the lookup is repointed, so a refresh is instant and can be rolled back.
- KV holds two small records the Worker reads:
  - `copy:<copyId>`: `{"v": 3, "status": "live" | "paused" | "deleted", "studio": "acme", "name": "minaab"}`
  - `name:<studio>/<name>`: `{"id": "k7f2qx9m", "current": "minaab"}` (current differs = old name, redirect)
- The app writes these whenever the database changes something visitors see (approve, rename, pause, delete). The Worker never touches the database.
- Paused copy: a neutral "This Preserve is paused for now." page, files hidden. Deleted: 410 "This Preserve has been removed." (Visitors see "Preserve" only on these pages; elsewhere "snapshot". Jeremy, 2026-11-12.)
- Every response carries `X-Robots-Tag: noindex...`; `/robots.txt` blocks AI-training crawlers. Files are cached at the edge for a year (content-hashed names); pages for a minute, so a pause or new version shows within about a minute. Byte-range requests work, which Safari needs for video.

## How the pieces connect (the user flows)

1. User submits a URL: insert `copy` (status `processing`, ID generated by `new_copy_id()`), a `copy_name`, and a `copy_job` (attempt 1, queued). Check `studio_copy_count()` against `studio.copy_limit` first.
2. A worker runs `make-copy.mjs <url> --id <copyId>`, updating `copy_job.state/step` from `job.json`. On finish: upload the folder with `uploadVersion()`, insert `copy_version` with the check's findings, set `copy.status = 'review'`, add a `notification`. A page we can't copy at all sets `copy.status = 'failed'`.
3. Review: the user sees the copy (served privately until approved; open question below), with the check's findings as "we noticed" items. They can pin issues on the page (`copy_pin` kind `issue`, same pin mechanism as Tour and Talent).
4. Approve: `copy.live_version = n`, `status = 'ready'`, `setCopy()` + `setNames()`. Or describe issues: queue `copy_job` attempt 2 with the pins as `user_context`; both versions are kept and the user approves either.
5. Every `copy_job` that ends `needs-review` or `failed` is the gap log; `triaged_at` marks the ones the team has looked at.

## Not done yet

- **Deployed 2026-10-16** at https://preserve-view.pages.dev: R2 bucket `preserve-copies`, KV namespace `preserve-lookup` (c67307a470e44d529efa87933c42942f; no longer read, lookup records moved to R2 `lookup/<kind>/<key>.json` 2026-10-16), Worker code deployed as the `_worker.js` of Pages project `preserve-view` with those bindings (the key has R2, KV and Pages edit, not Workers Scripts). Redeploy: copy `worker/src/index.js` to `<dir>/_worker.js` with `_routes.json` `{"version":1,"include":["/*"],"exclude":[]}` and `wrangler pages deploy <dir> --project-name preserve-view`. Old preserve-copies.pages.dev links still work and are untouched.
- **Previews before approval:** a copy under review shouldn't be publicly reachable. Plan: status `review` serves only with a short-lived signed token in the URL that the app adds.
- **The app itself:** Supabase project, sign-in, dashboard, Stripe. The schema is ready for them.
- **Migration:** the five test copies are on the new platform (re-exported from 2026-10-15 captures). The old Pages project stays until nothing links to it.
- Open decisions from the review still stand: domain/brand, lapsed-subscription behavior (defaulting to "paused"), teams at launch (model allows it), Google + email link (default), reuse Supabase (default).

## Private review links

A Preserve in review used to open for anyone who had its address with `?review` on the end. With a shared secret in
place it opens only through a signed, time-limited link. Nothing changes until the secret is set in all three places:

1. Make a long random value (`openssl rand -hex 32`).
2. Runner: secret `REVIEW_SECRET` on `preserve-runner` (it signs a link for each job's own look at the Preserve, `harness/ai-pins.mjs`).
3. Database: load `schema-review-links.sql`, then `select vault.create_secret('<value>', 'review_link_secret');`. The app now gets signed links.
4. Deploy the app, then, last, set `REVIEW_SECRET` on the viewer (`preserve-view`). From then on plain `?review` is turned down.

A link for the team (spot-check pages, a look by hand): `REVIEW_SECRET=... node review-token.mjs <copyId> [days] [layout]`.
Files of a Preserve in review are still fetched by their hashed names without a token; the page that lists them is what the link protects.
Tests: `node test-review-links.mjs` and the last part of `test-db.sql`.

## Database changes, with a record

The database files are listed in order in `schema-order.txt`. `db.mjs` runs them and writes each run down in the
database itself (table `schema_applied`: file, fingerprint of its contents, when), so the database says what it has.

```bash
SUPABASE_PROJECT_REF=<ref> node db.mjs status                      # loaded / changed since it was loaded / no record
SUPABASE_PROJECT_REF=<ref> node db.mjs apply schema-x.sql --yes    # run it and record it, in one transaction
SUPABASE_PROJECT_REF=<ref> node db.mjs record schema.sql ... --yes # record only: for files loaded before this existed
```

- A new change is a new file added at the end of `schema-order.txt`, written so it is safe to run again, with checks in `test-db.sql`.
- Changing the live database needs Jeremy's OK each time. Run `status` before and after.
- A staging project gets the same files with the same tool (its own ref): apply there first, then live.
- Outside the cloud workspace set `SUPABASE_ACCESS_TOKEN`; inside it, `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.
- `bash test-db.sh` checks the tool on a throwaway local Postgres (`test-db-record.mjs`).

## Going live (one way, since the 2027-01-02 code review)

Every go-live runs through the deploy button: GitHub, Actions, "deploy", "Run workflow". It deploys the commit main is on,
whole, one deploy at a time (a second press waits for the first). Do not deploy by hand with wrangler, and do not build a
deploy from the live files plus one change: on 2027-01-02 two hand deploys of the host six seconds apart left one of them
overwritten, and the live app had come to match no commit at all.

- Before it deploys anything the button runs the tests and `node db.mjs check`: the go-live stops if a database file in
  the code was never loaded, or was edited since. A file that is meant to wait is named in `schema-not-live.txt`. Load a
  file with `node db.mjs apply <file> --yes`, which writes the record too; never by pasting SQL.
- `node whats-live.mjs` says what is live now, from Cloudflare and the database: which commit each piece came from and
  how far main is ahead. Trust it over any note.
- To go back: the runner by its image tag (the button's "runner_tag"); the app and viewer by Cloudflare Pages' own
  earlier deployment; the host by running the button on the earlier commit's code (revert the merge, press again).
- Something merged that must not be live yet needs a switch that is off (a setting in the database, or a secret that is
  not set), because the next press of the button ships it.

## Second copy of accepted Preserves

`backup.mjs`: the runner's upkeep copies each accepted version (its pages and shared files) once to the bucket named by
`PRESERVE_BACKUP_BUCKET`, never overwrites or deletes there while the Preserve exists, and removes a deleted Preserve's
backup 30 days after the delete. Off until that secret is set on the host and `schema-backup.sql` is loaded.
`node backup.mjs status|backup|restore <id> <version>` by hand. Test: `node test-backup.mjs`.
