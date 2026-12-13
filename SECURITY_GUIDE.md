# Security guide — Esraa PMU Studio

## Threat model (studio OS)

- Guest booking spam and overlapping double-bookings.
- Stolen manage-booking links.
- Admin IDOR on customer records, photos, and payments.
- SQL / XSS / CSRF on public JSON APIs.
- Confidential CRM data in PWA caches or public R2.
- Duplicate imports rewriting historical money.
- Unofficial WhatsApp automation (explicitly out of scope).

## Authentication

- Public site: no customer login.
- Admin: Clerk `authenticateRequest` on the Worker. Owner bootstrap matches `OWNER_CLERK_USER_ID` only.
- Never grant access from a client-supplied email or role header.
- There is no public `/api/admin/register` (403).

## Booking tokens

- Raw tokens are random 32-byte values shown once in the manage URL.
- Only SHA-256 hex is stored (`booking_access_tokens.token_hash`, length 64).
- Tokens expire (30 days) and are revoked on cancel.
- Do not log raw tokens.

## Appointments

- Availability shown in the UI is **not** authoritative.
- Inserts run in a Neon **Pool** interactive transaction (`BEGIN` / `FOR UPDATE` / overlap `tstzrange` / unique active `slot_key`).
- Statuses: `pending_approval`, `confirmed`, `completed`, `cancelled`, `no_show`, `rescheduled`.
- Frontend checks must never be the only lock.

## Payments

- Payment rows are insert-only from staff APIs. Corrections use `financial_adjustments` with a required reason.
- Import payments are `source=import` and `status=imported` so dashboards can exclude them from live cash.
- Lip Blush package: 2000 EGP, two included sessions. Session 2 is not an extra package sale.

## Media

- `PUBLIC_ASSETS` for marketing only.
- `PRIVATE_RECORDS` never mounted on `/cdn/public`.
- `/cdn/private/*` returns 404 on purpose.
- Owner fetch: `GET /api/admin/records/:key` with `Cache-Control: private, no-store`.
- Publishing photos requires a separate `marketing_photo` consent row. Treatment photos stay private by default.

## Email and WhatsApp

- `EMAIL_ENABLED` must stay `"false"` until a Resend domain is verified **and** explicitly enabled.
- `RESEND_API_KEY` is a Worker secret, never shipped to the browser.
- Notifications are idempotent (`idempotency_key` unique). Max 5 send attempts.
- WhatsApp: copy templates only. No unofficial automation.

## PWA

- Service worker caches hashed `/assets/` files only.
- Do not add `/api`, `/admin`, or private media to the cache.

## Abuse controls

- Cloudflare Turnstile siteverify when `TURNSTILE_SECRET_KEY` is set.
- Phone-based booking rate limit (3 / 15 minutes) inside the transaction.
- Upload size/type/EXIF rejection on media routes.
- Import fingerprints unique; rollback deletes only `source=import` appointments tied to the batch.

## Operational secrets

Keep in `.dev.vars` / Worker secrets, never in the SPA:

- `DATABASE_URL` / `DATABASE_URL_TEST`
- `CLERK_SECRET_KEY`
- `OWNER_CLERK_USER_ID`
- `RESEND_API_KEY`
- `TURNSTILE_SECRET_KEY`

## Backup

- Prefer Neon branch restore over application “undo”.
- The admin `/api/admin/backup` endpoint is a metadata export, not a full dump.

## Incident notes

If a manage token leaks, revoke the row (`revoked_at`) and issue a new token. If an import is wrong, rollback the batch before applying another file with the same fingerprints.
