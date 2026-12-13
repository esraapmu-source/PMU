# Architecture — Esraa PMU Studio

Phase 1 establishes the Cloudflare Workers full-stack shape. Feature modules are deferred.

## Runtime shape

```
Browser SPA (React + Vite)
        │  static assets (SPA, not billed as Worker requests)
        ▼
Cloudflare Worker (Hono)
        │  /api/*
        ▼
Neon Postgres (HTTP driver + per-request Pool for transactions), Clerk, R2 public/private, optional Resend later
```

Scaffold origin: official `cloudflare/templates/vite-react-template` (React + Vite + Hono + `@cloudflare/vite-plugin`).

- Worker entry: `src/worker/index.ts`
- SPA entry: `src/react-app/main.tsx`
- Wrangler: `wrangler.jsonc`
- Compatibility date: `2026-12-13`
- Flag: `nodejs_compat` (needed by Clerk/Neon packages in later request paths and in tests)
- Assets: `not_found_handling: single-page-application`
- R2: `PUBLIC_ASSETS` (marketing) and `PRIVATE_RECORDS` (customer files). Private keys are never served on `/cdn/public`.

`@cloudflare/vite-plugin` v2 was **not** adopted. v2 requires `cloudflare.config.ts` and ignores Wrangler files. Phase 1 stays on plugin **1.72.2**, which still reads `wrangler.jsonc` and matches the C3 template architecture.

## Frontend

- React 19, Vite 7, TypeScript `strict`
- React Router 8 (`react-router`, SPA)
- TanStack Query
- Tailwind CSS v4 + shadcn-style tokens (`components.json`, `Button`)
- i18next, default `ar` / RTL, secondary `en` / LTR
- Brand tokens: Ivory `#F8F3ED`, Nude `#E2C9BC`, Rose Brown `#B88C7D`, Champagne Gold `#C4A16A`, Deep Brown `#35272D`

Public shell: marketing routes without fake testimonials or treatment photos.  
Admin shell: responsive nav for all planned operational screens; Clerk UI is not mounted until secrets exist.

## Backend

- Hono on the Worker
- `GET /api/health` — JSON, Zod-validated, no paid calls
- Email remains `EMAIL_ENABLED=false`

## Data / auth (Phase 2)

- Driver: `@neondatabase/serverless` HTTP for ordinary queries; `Pool` per request for interactive transactions later (`drizzle-orm/neon-http` has no `db.transaction()`).
- Schema: `src/worker/db/schema.ts` + versioned SQL in `drizzle/`.
- Money: integer piasters. Lip Blush `included_session_count = 2`.
- Migrations apply to **`DATABASE_URL_TEST` only** by default (`npm run db:migrate:test`). Production requires `ALLOW_PRODUCTION_MIGRATE=I_UNDERSTAND`.
- Appointment overlap: `EXCLUDE USING gist` on `tstzrange` for `pending_approval` and `confirmed`.

**Auth**

- Guest/public APIs stay unauthenticated (`/api/health`, `/api/public/config`).
- Every `/api/admin/*` route except the disabled `/register` handler goes through `requireOwner`.
- Owner is the row with `users.clerk_user_id` equal to secret `OWNER_CLERK_USER_ID` (verified Clerk session). Email/role from the client are ignored.
- First insert (bootstrap) also checks Clerk-verified email against `OWNER_EMAIL`. After that, ID wins.
- `/api/admin/register` always returns 403. No public admin signup.

`DATABASE_URL` is never returned from `/api/public/config`.

## Public site and SEO (Phase 3)

Public GET routes are rendered as HTML in the Worker (title, description, Open Graph, JSON-LD, and `<article>` copy). If Static Assets `index.html` is present, `HTMLRewriter` injects that copy into `#root` plus `<noscript>` so crawlers do not depend only on client JavaScript. The React SPA still hydrates for visitors.

CMS: `site.draft` / `site.published` in `settings`, pages in `website_content` with `draft | preview | published`. Preview is owner-only (`GET /api/admin/cms/preview`).

Images: the Worker does **not** re-encode (Free plan 10 ms CPU). The admin browser strips EXIF by canvas re-encode, builds a thumbnail, then uploads. The Worker sniffs magic bytes, rejects leftover JPEG EXIF, and enforces quotas.

Gallery and reviews stay empty until owner-approved rows exist. No fabricated testimonials or treatment photos.

## Security baseline

- Secrets only in `.dev.vars` / Wrangler secrets (gitignored)
- No Firebase, Next.js, or Vercel adapters
- No production deploy from `npm run deploy` (script exits 1)
- Observability logs + traces enabled in Wrangler config (uses Cloudflare Observability free ingestion; not a spending cap)

## Out of scope until later phases

Booking engine, Beauty Passport, Turnstile, Resend sends, PWA caching, GitHub private repo creation.
