# Testing

```
npm run typecheck
npm run lint
npm test              # unit tests
npm run build
```

## Browser tests

`tests/e2e/flow.mjs` needs a running build, a **disposable** database with the seed loaded, an owner account, Playwright
with Chromium (`npm i -D playwright && npx playwright install chromium`), and access to sent emails (`MAIL_DIR`, a folder
of `.eml` files). It was written for the local stack below; on a hosted project the two email steps will not pass.

`tests/e2e/payments.mjs` runs the gateway adapters against a mock; its header shows the variables to start the app with.
Enable bKash and SSLCommerz in Admin > Settings first.

## Local stack without Docker

`scripts/local-stack/up.sh` starts PostgreSQL 16, Supabase Auth (GoTrue 2.170.0), PostgREST 12.2.3 and a small gateway
that stands in for Storage and catches email. Put the two release binaries under `$STACK_BIN` (`auth/auth`,
`auth/migrations`, `pgrst/postgrest`) and run `STACK_BIN=... scripts/local-stack/up.sh`. It prints the keys for `.env.local`.
It resets the database each time.

## Results

Run on 31 December 2026 from a freshly unpacked copy of the archive (`npm ci`), Node 22, headless Chromium, local stack.

| Check | Result |
|---|---|
| Type check | Pass |
| Lint | Pass, no errors or warnings |
| Unit tests | 6 of 6 |
| Production build | Pass |
| Migrations and seed on an empty PostgreSQL 16 | Pass |
| Browser tests (`flow.mjs`) | 27 of 27, no console errors (deliberate 404 checks excluded) |
| Payment and cron tests against mock gateway | 6 of 6 |
| `npm audit --omit=dev` | 0 known vulnerabilities |

The browser tests cover guest and signed-in checkout, coupon, stock reservation and restore, order tracking, registration
with email confirmation, password reset, addresses, wishlist, return requests, every admin screen, order processing,
product create/duplicate/delete with image upload, inventory, coupon validation, theme draft/preview/publish, page builder
publish/restore/delete, banners, staff roles, Row Level Security at the database API, and horizontal overflow at 390, 834,
1280 and 1920 pixels wide.

Not covered by an automated test: the scheduling button, popups, blog editing, review moderation, shop-the-look editing,
media deletion, backup download, maintenance mode and the Bengali wording overrides.

## Not tested
Hosted Supabase and Supabase Storage, Vercel deployment, real payment gateways, real email delivery, Safari, Firefox,
physical phones, load, and formal accessibility or performance audits.
