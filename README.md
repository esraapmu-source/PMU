# Esraa PMU Studio

**جمال. دقة. ثقة. / Beauty. Precision. Confidence.**

Production-bound studio platform for a single PMU practitioner in Tanta (EGP, `Africa/Cairo` timezone, Arabic-first). Phase 10 prepares a **private** GitHub repository and split development/production Workers. Production deploy stays off until Esraa approves.

Owner: `Esraapmu@gmail.com`

## Stack

React + Vite + TypeScript (strict) + React Router + Tailwind CSS + shadcn-style UI + TanStack Query + i18next  
Hono on Cloudflare Workers via `@cloudflare/vite-plugin`  
Neon PostgreSQL + Drizzle ORM (`@neondatabase/serverless`) + Clerk owner authentication

**Not used:** Firebase, Next.js, Vercel, payment gateways.

## Commands

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev          # http://localhost:5173  (Workers runtime via Vite)
npm run lint
npm run typecheck
npm test
npm run build
npm run check:ci     # CI path: lint, types, tests, build, bundle, free-plan, wrangler dry-run
npm run check        # CI path plus Playwright
npm run db:migrate:test   # applies SQL to DATABASE_URL_TEST only
npm run db:seed:test      # idempotent catalog seed on the test branch
```

`npm run deploy` **exits 1**. Do not deploy until asked.

Create a **separate Neon branch** for `DATABASE_URL_TEST`. Default migrate/seed refuse `DATABASE_URL` so production is not mutated.

## Local secrets

Copy `.dev.vars.example` → `.dev.vars`. Set `OWNER_CLERK_USER_ID` to the Clerk user id of `Esraapmu@gmail.com` after that user exists in Clerk. Admin access is **not** granted from a form email or UI role. Never commit `.dev.vars`. Never expose `DATABASE_URL` to the browser.

Resend stays off until Wrangler `EMAIL_ENABLED` is `"true"` **and** `RESEND_API_KEY` is set.

## Routes

Public: `/` `/services` `/gallery` `/about` `/book` `/reviews` `/faq` `/contact` `/privacy` `/booking-policy` `/booking/manage`  
Admin shell: `/admin` and nested placeholders (calendar, passport, payments, …)

`GET /` and other public pages — HTML from the Worker (readable without JavaScript) plus the React app.  
`GET /sitemap.xml` `GET /robots.txt` `GET /search?q=`  
`GET /api/public/site` — published branding, pages, services.  
`GET /cdn/public/:key` — public R2 only. `/cdn/private/*` is always 404.  
`/admin/cms` — owner content manager (draft / preview / publish).  

Before a real deploy, create R2 buckets `esraa-pmu-public-assets` and `esraa-pmu-private-records`, and apply `drizzle/0001_phase3_cms.sql` on a test Neon branch.

## Costs and launch

- [COSTS.md](./COSTS.md) — free-tier notes (not spending caps; paid plans not enabled)
- [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) — Cloudflare, Neon, Clerk, R2, Turnstile, Resend, domain
- [ADMIN_USER_GUIDE_AR.md](./ADMIN_USER_GUIDE_AR.md) — تشغيل اللوحة بالعربية
- [BACKUP_AND_RESTORE.md](./BACKUP_AND_RESTORE.md)
- [RELEASE_NOTES.md](./RELEASE_NOTES.md) — owner checklist; production requires written approval
- [QA_REPORT.md](./QA_REPORT.md) / [SECURITY_GUIDE.md](./SECURITY_GUIDE.md)

## Status

See [PROJECT_STATUS.md](./PROJECT_STATUS.md) and [ARCHITECTURE.md](./ARCHITECTURE.md). GitHub Actions never deploys. `npm run deploy` exits 1.
