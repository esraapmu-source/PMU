# QA report — Esraa PMU Studio

**Date:** 13 December 2026  
**Scope:** Phases 4–9 implemented in this repository, then audited.  
**Production deploy:** not performed.  
**Production-ready claim:** **no**.

## How this was tested

- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm test` — **38 passed** (9 files)
- `npm run build` — pass
- `npm run check:bundle` — Worker **1 143 165 B** / gzip **245 563 B**
- `npm run check:free-plan` — pass (`EMAIL_ENABLED=false`, free cron)
- `wrangler deploy --dry-run` — **1116.37 KiB / gzip 239.81 KiB**, no deploy
- Playwright — **2 passed** (mobile booking copy + `/api/health`)

Live Neon concurrent booking and Pool transactions run only when `DATABASE_URL_TEST` is present. They are skipped otherwise.

## Results by requirement

| Area | Result | Notes |
|---|---|---|
| Authentication / authorization | Pass (unit + HTTP) | Owner access is Clerk user id only. `/api/admin/*` returns 401/503 without identity. Client email/role headers are ignored. |
| Private API access | Pass | Unauthenticated calendar, customers, reports, usage, private records denied. |
| SQL injection | Pass (parameterized) | Booking payload uses bound parameters. A DROP TABLE string in `name` does not 500 the Worker. |
| XSS | Partial | React escapes UI text. CMS HTML is owner-controlled; not a full HTML sanitizer audit. |
| CSRF | Partial | Admin mutations require Clerk bearer. Public booking is unauthenticated JSON; relies on Turnstile when `TURNSTILE_SECRET_KEY` is set. No cookie session CSRF token. |
| IDOR | Pass for booking tokens | Manage uses SHA-256 token hashes. Admin customer ids require owner auth. |
| Booking spam | Pass (basic) | Turnstile + 15-minute phone rate limit (3). Not a full WAF. |
| Concurrent appointments | Conditional | Engine uses `BEGIN` + `FOR UPDATE` + `tstzrange` overlap + unique `slot_key`. Vitest race runs only on Neon test branch. |
| Duplicate submissions | Pass (logic) | Idempotency keys unique; replay returns the same appointment. |
| Cancel / reschedule | Pass (logic) | Token expiry/revoke; reschedule re-checks overlap. |
| Legacy import duplication | Pass (logic) | Unique `import_rows.fingerprint`. Applied rows cannot be re-applied. |
| Historical price preservation | Pass (design) | Imports write `appointments.unit_price_piasters`; catalog `current_price_piasters` is not updated by import. |
| Financial calculations | Pass (unit) | Cash vs import vs unpaid vs earned; Lip Blush session 2 excluded from package sales; surplus is not accounting profit. |
| Lip Blush entitlements | Pass (logic) | Unique `(plan, session_index)` + transaction. Duplicate redeem returns 409. |
| Private R2 | Pass | `/cdn/private/*` is 404. Owner path `/api/admin/records/:key` is authenticated. |
| Photo consent | Pass (data model) | Separate `consent_forms.purpose = marketing_photo`. Gallery publish still requires owner CMS/gallery rows. |
| Upload abuse | Pass (existing Phase 3) | Type/size/EXIF checks remain on media routes. |
| Arabic RTL | Pass (structure) | `html lang=ar dir=rtl` default; i18n ar resources. Playwright viewport 390px. |
| Mobile | Pass (structure) | Booking wizard and admin nav are stacked on small screens. Visual polish not fully screenshot-tested. |
| PWA cache privacy | Pass (design) | `sw.js` caches `/assets/` only. `/api`, `/admin`, `/cdn/private`, `/booking/manage` bypass cache. |
| Cloudflare runtime | Pass (dry-run) | Workers + nodejs_compat + free cron trigger. |
| Worker CPU / bundle | Measured at check time | Spreadsheet parse is client CSV; XLSX native binary is not parsed in the Worker. |
| Query performance | Partial | Indexes exist on appointments, payments, follow-ups. No production EXPLAIN on a loaded database. |
| Notification duplication | Pass (schema) | Unique `notifications.idempotency_key`; enqueue uses `on conflict do nothing`. Email stays skipped while `EMAIL_ENABLED=false`. |
| Backup / restore | Partial | JSON count export + documented Neon branch restore. Not an automated restore drill. |

## Issues found and fixed in this audit pass

- `0002` NOT NULL columns for `public_ref`, `slot_key`, and `notifications.idempotency_key` received defaults so additive migrate does not fail on existing rows.
- Admin operational routes are nested under the existing owner middleware so `/api/admin/me` is not shadowed.
- Financial dashboard copy states cash surplus is not accounting net profit.

## Remaining gaps (do not ship as-is)

1. Turnstile siteverify is inactive until `TURNSTILE_SECRET_KEY` is configured; test dummy token is accepted only when `APP_ENV=test` and `ALLOW_TEST_AUTH=true`.
2. Neon Pool WebSocket transactions are not proven in this environment unless `DATABASE_URL_TEST` is set and btree_gist exclusion is present on the branch.
3. Native `.xlsx` parse is refused in the browser helper (`xlsx_convert_to_csv`). CSV templates are provided; server still re-validates mapped JSON.
4. Email sending is **disabled**. Cron will mark queued mail as `skipped`.
5. No complete accounting ledger (AR aging, tax, payroll). Dashboards must not be used as audited financial statements.
6. Playwright requires a local Chromium install; if browsers are missing, e2e is not evidence.
7. Clerk, R2 buckets, and Resend domain verification are not production-configured here.

## Verdict

The application has a complete operational skeleton for booking, Beauty Passport, treatments, money, notifications, PWA, and usage, with tests for core money math and auth gates.

**It is not production-ready** while Turnstile, a verified sending domain, a migrated test/prod Neon branch with exclusion constraints, private media access review, and a restore drill remain incomplete.
