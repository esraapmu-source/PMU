## Summary

-

## Environment impact

- [ ] Development Worker / Neon branch only
- [ ] Production (requires owner approval from `Esraapmu@gmail.com`)

## Checklist

- [ ] No secrets, `.dev.vars`, or customer data in the diff
- [ ] Paid Cloudflare / Neon / Clerk / Resend plans were not enabled
- [ ] `EMAIL_ENABLED` stays `"false"` until a verified sending domain exists
- [ ] Migrations are additive and were applied on a test or development branch first

## Owner production release

Do not merge a production-release change unless Esraa has written **I approve production release** in this pull request.
