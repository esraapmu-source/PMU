# Costs and free-tier notes

Retrieved **13 December 2026** from vendor public docs. **Re-verify before launch.** Vendors change quotas. This file is not a contract.

**Usage dashboards and alerts are not hard spending caps.** Nothing in this app can freeze Cloudflare, Neon, Clerk, Resend, or GitHub billing by itself.

Paid plans are **not** enabled by this repository. Phase 10 does not subscribe to Workers Paid, Neon Launch/Scale, Clerk Pro, or Resend Pro.

Owner billing contact: **Esraapmu@gmail.com**.

## Cloudflare Workers (Free)

Source: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)

| Item | Documented free allowance | Exhaustion |
|---|---|---|
| Requests | 100,000 / day (UTC, all Workers) | Error 1027 |
| CPU time | 10 ms / invocation | Error 1102 |
| Memory | 128 MB | isolate limit |
| Worker size | 64 MiB | upload rejected |
| Cron triggers | included on Free | keep a single daily cron |
| Static asset requests | Unlimited, not billed | — |

Measured Worker upload (dry-run, 13 Dec 2026): **1116.37 KiB** / gzip **239.81 KiB**. Bundle check: **1 143 165 B** uncompressed / **245 563 B** gzip.

Two Workers (`esraa-pmu-studio` and `esraa-pmu-studio-dev`) share the account’s daily request quota.

## Cloudflare R2 (Free)

Source: Workers pricing / R2

| Item | Free |
|---|---|
| Storage | 10 GB-month |
| Class A | 1 million / month |
| Class B | 10 million / month |
| Egress | Free |

Four buckets (prod + dev, public + private) share the account free storage. Admin usage UI estimates object bytes; it does **not** enforce Cloudflare billing caps.

## Cloudflare Turnstile

Source: [Turnstile plans](https://developers.cloudflare.com/turnstile/plans/)

Free: unlimited challenges, up to 20 widgets, 10 hostnames per widget. Stay on the free widget type.

## Cloudflare Observability

Workers Logs/traces on Free have a documented ingestion cap. Config enables logs+traces; this is not a paid-plan switch. Lower `head_sampling_rate` if the free log budget is exhausted.

## Neon Postgres (Free)

Source: [Neon plans](https://neon.com/docs/introduction/plans) (checked 13 Dec 2026)

| Item | Free |
|---|---|
| Compute | 100 CU-hours / project / month |
| Storage | 1 GB / project, 20 GB account |
| Public network transfer | 5 GB / project / month |
| Scale to zero | After 5 minutes (cannot disable on Free) |

Exceeding CU-hours or egress **suspends compute** (HTTP 402). Free plan does not bill overages. Development + test + production branches **share** the project CU-hours — keep unused branches scaled to zero.

Paid PITR / extra storage is **not** turned on by this repo.

## Clerk Hobby

Source: [Clerk pricing](https://clerk.com/pricing)

Hobby: $0, 50,000 monthly retained users per app, 3 dashboard seats. Use two Hobby apps (dev/prod) rather than upgrading. Crossing 50k MRU requires a paid plan after Clerk’s grace period — not expected for a single-owner studio.

## Resend (disabled)

Source: [Resend quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits)

Free transactional: 100 emails / UTC day, 3,000 / month. Over quota returns 429.

`EMAIL_ENABLED` is `"false"` on both Wrangler environments. No sends until a verified domain **and** owner approval.

## GitHub Actions (private repo)

Source: [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

GitHub Free private: included Actions minutes (verify current minutes in the billing page; commonly 2,000 minutes/month on Free for private repos — **re-check**). Workflows here run lint/tests/build/Playwright only. There is **no** deploy workflow, so Actions cannot ship production.

Keep `DATABASE_URL` out of Actions secrets.

## App monitoring

Admin storage/email counters are measured or estimated inside the app. Never describe those gauges as vendor billing freezes.
