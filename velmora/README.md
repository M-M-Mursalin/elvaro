# Velmora showroom — Phase 1 (architecture and database, with Bangladesh e-commerce)

Milestones 1–7: admin, catalogue, publishing, 3D showroom and editor, cart, Cash on Delivery checkout, orders and customer accounts.

## Apply the database
1. Create a Supabase project. Keep **Confirm email** switched on, and keep new sign-ups **disabled** until your SMTP provider works.
   Signing up never grants admin access. Set up custom SMTP before launch and MFA for staff.
2. In the SQL editor run `supabase/migrations/0001` to `0005` in order, then `supabase/seed.sql`.
3. Create your user under Authentication → Users, then run `supabase/bootstrap_owner.sql` with your email.

`supabase/tests/` is for a throwaway plain PostgreSQL database only. Never run it on Supabase.

These migrations replace the earlier Phase 1 copies. If you ran an earlier version, start with a new
Supabase project. After setup, set VAT, delivery charges and gateways, or in SQL.

## Run locally (Node 22+)
1. `cp .env.example .env.local` and fill in the Supabase URL and publishable key.
2. `npm ci`, then `npm run dev`, and open http://localhost:3000/admin.

After updating an existing install, publish once so the showroom gets its new labels and settings.
`SUPABASE_SECRET_KEY` must be set for Add to cart. For real-browser tests see the headers of `tests/e2e_*.py`.

## Updating from 6.x (milestone 7)
1. **Back up first:** `docs/BACKUP-AND-RECOVERY.md`. Then run `0015_commerce_accounts.sql`.
2. Set `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SITE_URL` (your https address) and `CRON_SECRET`.
3. In the admin: Store, tax & COD (VAT, business details, enable COD), then Delivery (set charges and offer them). Publish once.

## Email (not set up yet)
Registration, password reset and email change stay closed until you tick “Email delivery is working” in the admin.
Do that only after SMTP is configured in Supabase and a real test email arrives. At the same time, enable sign-ups,
set the Site URL, and paste `supabase/templates/*.html` into the matching Supabase email templates.
The switch hides the forms; the Supabase sign-up setting is what blocks direct requests.
