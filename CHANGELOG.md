# Changelog

## 0.10.0 — 2026-12-13

### Added

- Deployment and operator docs; GitHub Actions validation without deploy; Wrangler development environment; production migrate/seed owner gates.

## 0.9.0 — 2026-12-13

### Added

- Guest booking wizard, hashed manage tokens, Turnstile hook, waitlist, admin calendars.
- Beauty Passport CRM, CSV import with fingerprints, treatment plans, Lip Blush entitlements.
- Staff payments/expenses/reports with cash surplus (explicitly not accounting net profit).
- Resend outbox (off), WhatsApp copy templates, PWA asset cache, usage estimates.
- `QA_REPORT.md` and `SECURITY_GUIDE.md`. Audit does **not** claim production readiness.

## 0.3.0 — 2026-12-13

### Added

- Luxury public pages (home, services, service detail, gallery, about, reviews, FAQ, contact, booking entry) driven by published CMS copy.
- Admin content manager: branding, logo, banner, social links, page draft/preview/publish, catalog copy and prices.
- Worker HTML + Open Graph + JSON-LD + sitemap/robots so important public copy is readable without JavaScript.
- Cloudflare R2 bindings `PUBLIC_ASSETS` and `PRIVATE_RECORDS`, upload validation, quotas, EXIF rejection, client-side thumbnails.
- Public search over published pages and services.

### Notes

- No fake reviews or treatment photos.
- Private objects are 404 on `/cdn/private/*`. Owner reads them only from `/api/admin/media/records/:key`.
- Image transcoding stays in the browser (Workers Free CPU budget).

## 0.2.0 — 2026-12-13

### Added

- Drizzle schema and versioned SQL migration for 30 operational tables, FKs, indexes, checks, and appointment gist exclusion.
- Idempotent seed of ten catalog services (Lip Blush includes two sessions). Prices stored as integer piasters.
- Clerk-verified admin APIs. Owner bootstrap uses secret `OWNER_CLERK_USER_ID`, not client-submitted email/role.
- Public `/api/public/config` without database secrets. Admin registration endpoint disabled.
- `DATABASE_URL_TEST` migrate/seed path; production migrate blocked without an explicit override.

### Notes

- Live Neon constraint tests run only when `DATABASE_URL_TEST` is set. No production migrations were executed.
- Test auth headers work only when `APP_ENV=test` and `ALLOW_TEST_AUTH=true` (Vitest miniflare), never in Wrangler production vars.

## 0.1.0 — 2026-12-13

### Added

- Official Cloudflare React + Vite + Hono Worker scaffold (`vite-react-template`).
- Wrangler `esraa-pmu-studio`, compatibility date `2026-12-13`, observability logs and traces.
- `GET /api/health` with Zod validation.
- TypeScript strict project references, Tailwind CSS v4, shadcn-style button, React Router, TanStack Query, i18next (Arabic default, English secondary).
- Luxury public website shell and responsive admin dashboard shell.
- Workers runtime tests for health, Neon/Drizzle imports, and Clerk SDK imports.
- Bundle size and free-plan config checks.
- `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `README.md`, `COSTS.md`, `.dev.vars.example`.
- CI workflow (lint/typecheck/test/build/dry-run). Deploy job is not included.

### Notes

- `@cloudflare/vite-plugin` 1.52.1 (C3 pin) could not start `workerd` with compatibility date `2026-12-13` (binary max `2026-08-18`). Plugin upgraded to **1.72.2** (still Wrangler-config based, not v2).
- Plugin v2.0.3 was tried and reverted: it requires `cloudflare.config.ts` and ignores `wrangler.jsonc`.
- Neon `SELECT 1` and Clerk client construction are skipped until secrets exist. No production deploy. No real client data.
