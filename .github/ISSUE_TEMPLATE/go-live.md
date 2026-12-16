---
name: Production go-live
about: Standard checklist to take a product live in production
title: "Go-live: <product> v1.0"
labels: ["go-live"]
assignees: []
---

<!-- One issue per product. Tick an item only with evidence (PR, CI run, report or screenshot) linked under it.
     [must] items block launch. [if relevant] items can be skipped with a one-line note.
     Write the owner as @handle after each item. -->

## Product header

| Field | Value |
| --- | --- |
| Product | |
| Repository | |
| Launch owner | |
| Target go-live date | |
| Markets | India / UAE / other |
| Production URL | |
| Staging URL | |
| Hosting | |
| Payments provider | |
| Rollback contact | |

## Stage 1: Code readiness
- [ ] [must] Every PR needed for launch is merged; the rest are closed or labelled `post-launch`. Owner: @
- [ ] [must] CI on `main` is green (lint, type check, build, tests) on the release commit. Owner: @
- [ ] [must] v1 scope frozen and written here; everything else moved to a later milestone. Owner: @
- [ ] [must] Release tag and changelog entry exist for the launch commit. Owner: @
- [ ] Dependabot and security PRs reviewed: merged, or closed with a reason. Owner: @
- [ ] Feature flags for unfinished features are off in production. Owner: @
- [ ] No debug code, test accounts, seed data or hard-coded secrets in the release. Owner: @

## Stage 2: Environments, config and secrets
- [ ] [must] Separate staging and production (app, database, storage, queues). Owner: @
- [ ] [must] Every env var is listed in `.env.example` and set in production. Owner: @
- [ ] [must] Secrets are in the platform secret store, not in the repo. Owner: @
- [ ] [must] Production uses live keys (payments, email, AI, SMS), not sandbox keys. Owner: @
- [ ] [must] Production deploy runs from `main` or a tag, guarded by a GitHub environment with required reviewers. Owner: @
- [ ] Staging mirrors production config except keys and data. Owner: @
- [ ] Resource limits set (CPU, memory, DB connections, rate limits). Owner: @
- [ ] Third-party quotas raised for real traffic. Owner: @

## Stage 3: Database and migrations
- [ ] [must] Production database created with its own credentials. Owner: @
- [ ] [must] All migrations run cleanly on a fresh DB and on a copy of staging data. Owner: @
- [ ] [must] Migrations run as a deploy step or documented step, never by hand. Owner: @
- [ ] [must] Production reference data loaded (plans, roles, statutory tables); no demo data. Owner: @
- [ ] Pooled URL for the app, unpooled URL for migrations. Owner: @
- [ ] Indexes checked for main queries with EXPLAIN on staging. Owner: @
- [ ] Data-changing migrations have a down-path or restore plan. Owner: @

## Stage 4: Security
- [ ] [must] No open high or critical dependency alerts. Owner: @
- [ ] [must] Secret scanning and push protection on, no open alerts. Owner: @
- [ ] [must] Auth flows tested: sign-up, sign-in, reset, session expiry, sign-out. Owner: @
- [ ] [must] Tenant isolation tested. Owner: @
- [ ] [must] Role checks tested for admin and platform-admin routes. Owner: @
- [ ] HTTPS only, HSTS, secure cookies, CSP, CORS limited to known origins. Owner: @
- [ ] Rate limits on auth and public APIs. Owner: @
- [ ] Uploads checked for type and size and stored privately. Owner: @
- [ ] Branch protection on `main`. Owner: @
- [ ] Two-factor sign-in on GitHub, Cloudflare, Neon and payment accounts. Owner: @

## Stage 5: Testing
- [ ] [must] Unit tests pass in CI on the release commit. Owner: @
- [ ] [must] Integration tests pass against a real database. Owner: @
- [ ] [must] E2E tests pass on staging for sign-up, onboarding, core feature, billing, sign-out. Owner: @
- [ ] [must] UAT done by someone outside the build team; all `launch-blocker` bugs closed. Owner: @
- [ ] [must] Smoke test list (10 to 15 checks) written for launch day. Owner: @
- [ ] Load test at 2 to 3x expected traffic; error rate < 1%, p95 recorded. Owner: @
- [ ] Cross-browser and mobile check. Owner: @
- [ ] Accessibility check on main pages. Owner: @
- [ ] Email, SMS and WhatsApp messages tested with real delivery. Owner: @

## Stage 6: Performance
- [ ] [must] Lighthouse performance 80+ (mobile) on core pages. Owner: @
- [ ] [must] API p95 < 500 ms on main endpoints. Owner: @
- [ ] Static assets on CDN with caching and compression. Owner: @
- [ ] Images optimised. Owner: @
- [ ] Heavy jobs run in background workers with retries. Owner: @
- [ ] Cold-start and timeout limits checked. Owner: @

## Stage 7: Monitoring, logging and alerts
- [ ] [must] Uptime check on production URL and health endpoint, with alerts. Owner: @
- [ ] [must] Error tracking on frontend and backend with release tags. Owner: @
- [ ] [must] Searchable logs kept 14+ days. Owner: @
- [ ] [must] Alerts for error spikes, failed jobs, failed payments, DB errors. Owner: @
- [ ] Health endpoint checks DB, queue and key third parties. Owner: @
- [ ] Dashboard for requests, errors, latency, signups. Owner: @
- [ ] Cost alerts on cloud and AI providers. Owner: @

## Stage 8: Backups and rollback
- [ ] [must] Automated backups or point-in-time restore on. Owner: @
- [ ] [must] A restore tested once into a scratch DB. Owner: @
- [ ] [must] Rollback steps written (previous tag or image, migrations). Owner: @
- [ ] [must] Rollback rehearsed on staging. Owner: @
- [ ] File storage versioned or backed up. Owner: @
- [ ] Last 5 builds or images kept. Owner: @

## Stage 9: Domains, DNS, SSL and email
- [ ] [must] Production domain and subdomains point to production. Owner: @
- [ ] [must] SSL valid and auto-renewing. Owner: @
- [ ] [must] One canonical address (www vs bare). Owner: @
- [ ] [must] SPF, DKIM and DMARC set and tested. Owner: @
- [ ] DNS TTLs lowered a day before changes. Owner: @
- [ ] robots.txt, sitemap, favicon, social preview in place. Owner: @
- [ ] Staging hidden from search and access-restricted. Owner: @

## Stage 10: Billing and payments [if relevant]
- [ ] [must] Payment account verified and in live mode. Owner: @
- [ ] [must] Plans and prices match the pricing page (INR / AED / USD). Owner: @
- [ ] [must] Webhooks point to production, signature-checked, idempotent. Owner: @
- [ ] [must] Real low-value payment and refund tested: subscribe, upgrade, downgrade, cancel, failed payment. Owner: @
- [ ] [must] Invoices show legal entity and tax (GST for India, VAT/TRN for UAE where registered). Owner: @
- [ ] Plan limits enforced in the app. Owner: @
- [ ] Dunning emails and grace period set. Owner: @

## Stage 11: Legal and compliance
- [ ] [must] Terms, privacy, refund/cancellation and cookie notice published and linked. Owner: @
- [ ] [must] India: notice and consent follow the DPDP Act 2023, with a contact for data requests. Owner: @
- [ ] [must] UAE: privacy terms follow the PDPL (Federal Decree-Law 45 of 2021). Owner: @
- [ ] [must] Pages required by the payment provider are live. Owner: @
- [ ] Data location decided and written. Owner: @
- [ ] Data export and delete available or documented. Owner: @
- [ ] Product-specific rules checked (payroll/labour law, call recording consent, ad platform policies, eSign rules). Owner: @
- [ ] Company details (legal name, address, GST/TRN) shown where required. Owner: @

## Stage 12: Docs and support
- [ ] [must] Support channel live with a named person answering. Owner: @
- [ ] [must] Getting-started guide or onboarding checklist. Owner: @
- [ ] FAQ for top 10 questions. Owner: @
- [ ] Internal runbook: deploy, roll back, restore, rotate secrets, contacts. Owner: @
- [ ] Transactional email templates reviewed. Owner: @
- [ ] Status page or incident channel. Owner: @

## Stage 13: Launch day runbook
1. Code freeze on `main`; launch owner and rollback contact available for 4 hours.
2. Confirm every [must] item above is ticked.
3. Fresh DB backup; note current production version.
4. Tag the release and run the production deploy.
5. Run migrations and watch them finish.
6. Run the smoke test list on production.
7. One real payment and refund, if billing is live.
8. Watch errors, latency and logs for 60 minutes.
9. Roll back (Stage 8) if a smoke test fails or errors rise.
10. Open sign-ups and announce.
11. Write a launch note in this issue.

- [ ] [must] Runbook steps 1 to 11 done and noted here. Owner: @

## Stage 14: Post-launch checks
- [ ] [must] Day 1: review errors, failed jobs, failed payments, support messages. Owner: @
- [ ] [must] Day 3: backups ran and a test alert fired. Owner: @
- [ ] Day 7: signups, activation, performance and cost reviewed. Owner: @
- [ ] Day 14: retro written here, with template improvements. Owner: @
- [ ] Post-launch bugs filed with `post-launch` label. Owner: @
- [ ] Close this issue and the go-live milestone. Owner: @

## Sign-off
- [ ] Engineering owner: @
- [ ] QA / UAT owner: @
- [ ] Business owner: @
