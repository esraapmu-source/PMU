# Project status

**Phase:** 10 — production **preparation** only. **No production release.**  
**Date:** 13 December 2026  
**Deployed to production:** no  
**Paid services enabled:** no  
**Owner approval:** **required** before `wrangler deploy` (production)

## What exists

- Private-repo layout, GitHub Actions (lint / tests / build / Playwright, no deploy)
- Wrangler `development` env (`esraa-pmu-studio-dev` + `-dev` R2 buckets)
- Production migrate/seed gates: `ALLOW_PRODUCTION_MIGRATE` **and** `OWNER_APPROVE_PRODUCTION`
- Guides: `DEPLOYMENT_GUIDE.md`, `ADMIN_USER_GUIDE_AR.md`, `COSTS.md`, `BACKUP_AND_RESTORE.md`, `RELEASE_NOTES.md`

## Remaining

Create the private GitHub repo `esraa-pmu-studio`, vendor accounts, secrets, and a written **I approve production release** from Esraapmu@gmail.com — see `RELEASE_NOTES.md`.
