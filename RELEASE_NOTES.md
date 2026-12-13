# Release notes — Esraa PMU Studio

**Product:** Esraa PMU Studio  
**Owner:** Esraapmu@gmail.com  
**Intended GitHub repo:** private `esraa-pmu-studio`  
**Date:** 13 December 2026  
**Production status:** **not released.** Owner approval is required.

## What this release contains (code complete, accounts pending)

- Arabic-first public site and guest booking wizard (EGP, Tanta, Africa/Cairo timezone).
- Owner admin: calendar, Beauty Passport, treatments, money, import, CMS, usage.
- Cloudflare Workers + Neon + Clerk + R2. Resend wired but **disabled**.
- Lip Blush catalog: 2000 EGP package, two included sessions; second session is not an extra package sale.
- CI: GitHub Actions lint, unit/Worker tests, production build, Wrangler dry-run, Playwright. **No deploy job.**

## What it is not

- Not a substitute for accounting software or tax filings.
- Not unofficial WhatsApp automation.
- Not a claim that vendor free quotas will last.
- Not production-ready until the checklist below is done **and** Esraa approves.

## Remaining manual account actions

Esraa (or a technician she authorizes) must still:

1. Create the private GitHub repository `esraa-pmu-studio` and push `main` (GitHub CLI was not available on the build machine).
2. Turn on branch protection and PR reviews for Esraa.
3. Create the Cloudflare account / Workers Free project; `wrangler login`.
4. Create four R2 buckets (prod + `-dev`).
5. Create the Neon project and `development` / test branches.
6. Create Clerk **dev** and **prod** apps; save `OWNER_CLERK_USER_ID` for Esraapmu@gmail.com.
7. Create Turnstile widgets; store secrets in Wrangler.
8. Verify a Resend domain **before** flipping `EMAIL_ENABLED`.
9. Apply SQL migrations and catalog seed on test, then development, then production (production migrate needs `ALLOW_PRODUCTION_MIGRATE=I_UNDERSTAND` and `OWNER_APPROVE_PRODUCTION=I_APPROVE`).
10. Attach the custom domain only to the production Worker.
11. Practice Neon restore on a development branch (`BACKUP_AND_RESTORE.md`).
12. Write **I approve production release** before anyone runs `npx wrangler deploy` without `--env development`.

Do **not** enable paid plans as part of this release.

## Owner production checklist

- [ ] Private GitHub repo exists; `.dev.vars` is not in git
- [ ] CI green on `main`
- [ ] Development Worker published and owner can sign in
- [ ] Production secrets set in Wrangler (not in GitHub)
- [ ] Production database migrated and seeded (catalog only)
- [ ] R2 private bucket has no public access
- [ ] Turnstile secret on production
- [ ] `EMAIL_ENABLED` still `"false"` unless mail was approved
- [ ] Restore drill documented
- [ ] Esraa (`Esraapmu@gmail.com`) approved in writing

## How to approve

Reply in the private repo pull request or in the deployment conversation:

> I approve production release

Until that sentence exists, keep using `--env development` only.
