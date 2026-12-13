# Deployment guide — Esraa PMU Studio

Owner account: **Esraapmu@gmail.com**  
GitHub repository name: **esraa-pmu-studio** (private)  
Production release: **blocked until the owner writes an explicit approval.**

This guide prepares accounts and environments. It does **not** upgrade paid plans, send real customer email, or deploy production by itself.

Paid Cloudflare, Neon, Clerk, or Resend plans must not be enabled unless Esraa later chooses that in the vendor dashboard.

## Environments

| Name | Worker | Neon | R2 | Email |
|---|---|---|---|---|
| Local | Vite + workerd | `DATABASE_URL_TEST` / optional `DATABASE_URL_DEV` | local Miniflare bindings | `EMAIL_ENABLED=false` |
| Development | `esraa-pmu-studio-dev` (`wrangler deploy --env development`) | `DATABASE_URL_DEV` (non-production branch) | `esraa-pmu-public-assets-dev`, `esraa-pmu-private-records-dev` | disabled |
| Production | `esraa-pmu-studio` (`wrangler deploy`) | `DATABASE_URL` (primary branch) | `esraa-pmu-public-assets`, `esraa-pmu-private-records` | disabled until domain verified **and** owner sets `EMAIL_ENABLED=true` |

Never point `DATABASE_URL_TEST` or `DATABASE_URL_DEV` at the production branch. Never put production `DATABASE_URL` in GitHub Actions.

## Secrets (never in git, never in the browser)

Store locally in `.dev.vars` (gitignored). Store on Cloudflare with `wrangler secret put` **per environment**. Store CI-only values in GitHub Actions encrypted secrets.

| Secret | Local | Dev Worker | Prod Worker | GitHub Actions |
|---|---|---|---|---|
| `DATABASE_URL_TEST` | yes | no | no | optional |
| `DATABASE_URL_DEV` | yes | **yes** as `DATABASE_URL` | no | no |
| `DATABASE_URL` | empty on laptops | no | **yes** | **never** |
| `CLERK_SECRET_KEY` | yes | yes (dev app) | yes (prod app) | no (not required for CI) |
| `CLERK_PUBLISHABLE_KEY` | yes | yes | yes | optional |
| `OWNER_CLERK_USER_ID` | yes | yes | yes | no |
| `TURNSTILE_SECRET_KEY` | yes | yes | yes | no |
| `RESEND_API_KEY` | optional | optional | only after domain verify | no |
| `ALLOW_PRODUCTION_MIGRATE` | no | no | laptop only when approved | **never** |
| `OWNER_APPROVE_PRODUCTION` | no | no | laptop only when approved | **never** |

Public config may expose the Clerk **publishable** key and Turnstile **site** key. It must never expose database URLs, Clerk secret, Resend, or owner user id.

---

## 1. Cloudflare account

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) with **Esraapmu@gmail.com** (or a workspace that Esraa owns).
2. Stay on the **Workers Free** plan. Do not enable Workers Paid, Queues, Durable Objects, AI, or Browser Rendering.
3. Install Wrangler locally (`npm ci` in this repo). Login:

```bash
npx wrangler login
```

4. Confirm the account from `npx wrangler whoami`.

## 2. Neon database (production project)

1. Create a Neon project in a region close to Cloudflare (for example Frankfurt or London).
2. Stay on Neon **Free**. Do not enable paid compute.
3. Copy the **pooled** connection string. This is production `DATABASE_URL`.
4. Store it with Wrangler after owner approval of production, not in the repo:

```bash
npx wrangler secret put DATABASE_URL
```

## 3. Neon development branch

1. In the same Neon project, create branches:
   - `development` → `DATABASE_URL_DEV`
   - `ci-test` or `phase-test` → `DATABASE_URL_TEST`
2. Each branch has its own compute. Free-plan CU-hours are shared; scale-to-zero is expected.
3. Development Worker secret:

```bash
npx wrangler secret put DATABASE_URL --env development
```

Paste the **development branch** URL, not production.

## 4. Clerk production application

1. Create **two** Clerk applications (Hobby / free): `esraa-pmu-dev` and `esraa-pmu-prod`.
2. Enable Google as the only social method unless Esraa adds another later.
3. Restrict sign-in to the owner. There is no public admin registration.
4. Add allowed origins:
   - Dev: `http://localhost:5173`, `https://esraa-pmu-studio-dev.<subdomain>.workers.dev`
   - Prod: the custom domain plus the production `workers.dev` URL
5. Copy publishable + secret keys into the matching Wrangler environment.

Do not reuse the production secret in GitHub Actions.

## 5. Owner authorization

Admin access is **not** the Gmail address typed in the UI.

1. Sign in once to the Clerk app as **Esraapmu@gmail.com**.
2. Copy the Clerk **user id** (`user_...`) from the Clerk dashboard.
3. Set secret `OWNER_CLERK_USER_ID` on local `.dev.vars`, the development Worker, and the production Worker.
4. First successful `/api/admin/me` bootstraps the owner row. Other Clerk users receive 403.

## 6. Cloudflare R2 buckets

Create four buckets on the free R2 plan (10 GB-month). Do not enable extra paid storage classes unless chosen later.

| Bucket | Environment |
|---|---|
| `esraa-pmu-public-assets-dev` | development marketing |
| `esraa-pmu-private-records-dev` | development customer files |
| `esraa-pmu-public-assets` | production marketing |
| `esraa-pmu-private-records` | production customer files |

Private buckets are never bound to `/cdn/public`. Customer photos stay on `PRIVATE_RECORDS`.

## 7. Cloudflare Turnstile

1. Create two Turnstile widgets (free): one for development hostnames, one for production.
2. Put the **site key** in Wrangler vars if the booking form should render it (optional public value).
3. Put the **secret key** in `TURNSTILE_SECRET_KEY` via `wrangler secret put`.
4. Until the secret exists, production guest booking should stay closed or fail closed (siteverify). Test dummy tokens work only when `APP_ENV=test` and `ALLOW_TEST_AUTH=true` — never set those on production.

## 8. Resend sending domain

1. Create a Resend account owned by Esraapmu@gmail.com.
2. Add a domain you control (for example `mail.esraapmu.com`) and complete DNS (SPF, DKIM, optional DMARC).
3. Keep Wrangler `EMAIL_ENABLED` as `"false"` until verification is green **and** Esraa explicitly asks to enable mail.
4. Then `npx wrangler secret put RESEND_API_KEY` and change `EMAIL_ENABLED` to `"true"` in `wrangler.jsonc` **only after that approval**.
5. Free Resend quota is small (see `COSTS.md`). This app does not raise that quota.

## 9. Worker environment variables

**Vars** (non-secret, in `wrangler.jsonc`): `APP_NAME`, `DEFAULT_LOCALE=ar`, `TIMEZONE=Africa/Cairo`, `CURRENCY=EGP`, `EMAIL_ENABLED=false`, `OWNER_EMAIL=Esraapmu@gmail.com`.

**Secrets** (Wrangler secret store):

```bash
npx wrangler secret put DATABASE_URL --env development
npx wrangler secret put CLERK_SECRET_KEY --env development
npx wrangler secret put CLERK_PUBLISHABLE_KEY --env development
npx wrangler secret put OWNER_CLERK_USER_ID --env development
npx wrangler secret put TURNSTILE_SECRET_KEY --env development
```

Repeat without `--env development` for production **after owner approval**.

## 10. SQL migrations

Apply in order from `drizzle/*.sql` via:

```bash
npm run db:migrate:test          # DATABASE_URL_TEST
npm run db:migrate:dev           # DATABASE_URL_DEV
```

Production:

```bash
# Only after Esraa approves production release
$env:ALLOW_PRODUCTION_MIGRATE="I_UNDERSTAND"
$env:OWNER_APPROVE_PRODUCTION="I_APPROVE"
node scripts/migrate.mjs --target=production
```

Migrations refuse `DROP TABLE` / `TRUNCATE`. Never run production migrate from GitHub Actions.

## 11. Service catalog seeding

```bash
npm run db:seed:test
npm run db:seed:dev
```

Production seed uses the same owner flags as migrate. Seed is idempotent (ten services, Lip Blush = 2000 EGP / two included sessions). It does not load real customer rows.

## 12. Custom domain

1. Add the studio domain in Cloudflare DNS (account that owns the zone).
2. Workers custom domains on Free: attach the hostname to the **production** Worker in the dashboard (Routes / Custom Domains).
3. Keep `workers_dev` for a backup URL. Set `preview_urls` false so preview links are not public.
4. Add the same hostname to Clerk and Turnstile.

Do not attach the production hostname to the development Worker.

## 13. Deployment

GitHub Actions **only** lints, tests, and builds. It never runs `wrangler deploy`.

Development (after reviewing CI on `main`):

```bash
npm run build
npx wrangler deploy --env development --dry-run
# If Esraa approved a development publish:
npx wrangler deploy --env development
```

Production is **not** enabled from `npm run deploy` (exits 1). After written owner approval:

```bash
npm run build
npx wrangler deploy --dry-run
npx wrangler deploy
```

Confirm `EMAIL_ENABLED` is still `"false"` unless mail was explicitly approved.

## 14. Backup and recovery

See [BACKUP_AND_RESTORE.md](./BACKUP_AND_RESTORE.md). Practice a Neon branch restore on development before any production cutover. Admin `/api/admin/backup` is **not** a full database dump.

---

## GitHub repository (private)

Intended remote: a **private** GitHub repo named `esraa-pmu-studio` owned by the GitHub account for Esraapmu@gmail.com.

If the GitHub CLI is available after `gh auth login`:

```bash
gh repo create esraa-pmu-studio --private --source . --remote origin --push
```

Required GitHub settings (dashboard, owner only):

- Visibility: **Private**
- Disable Issues public discussion of customer data (or keep issues private)
- Actions: allow this repo’s workflows; do not add deployment environments that auto-deploy
- Secrets: optional `DATABASE_URL_TEST` only
- Branch protection on `main`: require PR, require CI `validate` success, require a review from Esraa
- Do not upload customer CSV/XLSX, photos, or `.dev.vars`

## Final checklist (owner)

Printable copy lives in [RELEASE_NOTES.md](./RELEASE_NOTES.md). Production stays off until Esraa replies with approval such as **I approve production release**.
