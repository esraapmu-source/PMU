# Backup and restore — Esraa PMU Studio

Owner: **Esraapmu@gmail.com**  
Do not copy production customer rows into git, chat, or the development Worker.

This project does **not** enable paid backup add-ons. Recovery uses tools already on Neon Free / R2 Free. Re-read vendor docs before an incident; restore windows change.

## What is authoritative

| Data | System of record | Not a backup |
|---|---|---|
| Customers, appointments, payments, consents | Neon Postgres | Admin JSON export (`GET /api/admin/backup`) — counts/metadata only |
| Marketing images | R2 `PUBLIC_ASSETS` | Git |
| Treatment / identity photos | R2 `PRIVATE_RECORDS` | Public CDN (disabled on purpose) |
| Source code | Private GitHub `esraa-pmu-studio` | Laptop copies of `.dev.vars` |
| Secrets | Wrangler secrets + `.dev.vars` | GitHub Actions |

## Neon

**Development drill (required before production):**

1. Create a throwaway branch from `development`.
2. Confirm the app can migrate and the owner can sign in against that branch.
3. Delete the throwaway branch.

**If production data is damaged:**

1. In Neon, create a new branch from a point-in-time or from the last healthy parent (Free-plan restore options are whatever Neon currently exposes on Free — verify in the console; paid PITR is **not** auto-enabled here).
2. Point a **temporary** Worker or local `.dev.vars` at the restored branch using `DATABASE_URL_DEV` first. Do not overwrite production `DATABASE_URL` until Esraa confirms the data.
3. Re-run `npm run db:migrate:dev` only if the restored schema is behind `drizzle/`.
4. After owner approval, swap the production secret `DATABASE_URL` to the restored compute **or** promote the branch in Neon, then `npx wrangler secret put DATABASE_URL`.

Never run `DROP TABLE` / `TRUNCATE` in migrations. Rollback of a **legacy import batch** is the application `rollback` API, which deletes only `source=import` rows tied to that batch.

## R2

- Keep production and development buckets separate (`-dev` suffix).
- There is no automatic cross-bucket replication on Free.
- After accidental public upload of a private photo: delete the object from `PRIVATE_RECORDS`, rotate any leaked URL, and confirm `/cdn/private/*` still returns 404.
- Re-upload marketing assets from the owner’s files if a public object is lost.

## Application export

`GET /api/admin/backup` (owner session) returns a timestamp and customer **count**. It is for sanity checks, not restore.

Do not download full customer tables to email.

## Secrets recovery

If `.dev.vars` is lost, recreate secrets from Clerk, Neon, Turnstile, and Resend dashboards. Then `wrangler secret put` per environment. Rotate Clerk and database passwords if a laptop may have leaked them.

## After restore

- Sign in as the owner; confirm `/api/admin/me`.
- Spot-check one appointment, one payment, and that private media still requires auth.
- Leave `EMAIL_ENABLED=false` until you intend to notify people.
- Record the incident date for Esraa; do not commit customer extracts.
