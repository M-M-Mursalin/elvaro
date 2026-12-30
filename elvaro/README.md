# ELVARO

Premium fashion e-commerce: storefront, checkout for Bangladesh, customer accounts and a full admin panel.
Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion, Supabase (PostgreSQL, Auth, Storage).

| Guide | File |
|---|---|
| Deploy to Vercel | [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md) |
| Using the admin panel | [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md) |
| What is built, and what is not | [docs/FEATURES.md](docs/FEATURES.md) |
| Payments, email and other integrations | [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) |
| Testing and results | [docs/TESTING.md](docs/TESTING.md) |
| Design specification from the reference video | [docs/DESIGN-SPEC.md](docs/DESIGN-SPEC.md) |

## Before you launch

- **Photography is stand-in artwork.** The reference video was too low in resolution to reuse. Upload real product and model photos in the admin.
- Prices, delivery charges, contact details and policy pages are placeholders. Review all of them.
- Online payments have only been tested against a mock gateway.

## Install locally

Requirements: Node.js 22.18 or newer, and a Supabase project (free tier is fine).

1. `npm install`
2. Set up the database (below).
3. `cp .env.example .env.local` and fill in the four required values.
4. `npm run create-admin -- you@example.com "a-long-password" "Your Name"`
5. `npm run dev`, then open http://localhost:3000. Sign in at `/login`; the admin is at `/admin`.

## Database setup

In the Supabase dashboard, open **SQL Editor** and run these files **in order**, each once, on a new project:

1. `supabase/migrations/0001_schema.sql`: tables and constraints
2. `supabase/migrations/0002_functions.sql`: order placement, stock, publishing, statistics
3. `supabase/migrations/0003_security.sql`: Row Level Security, roles, storage bucket
4. `supabase/seed.sql`: starting content (pages, settings) and demo catalogue

The site needs the content from `seed.sql`. Delete or edit the demo products in the admin afterwards.
With the Supabase CLI you can instead run `supabase link` then `supabase db push`, and run the seed file once.

Then, in **Authentication**:

- **URL configuration**: set *Site URL* to your site address (`http://localhost:3000` locally) and add `<site>/**` to redirect URLs.
- **Email templates**: paste `supabase/templates/confirmation.html` into *Confirm signup* and `recovery.html` into *Reset password*. Without this, the email links will not sign people in.
- **SMTP**: the built-in Supabase mailer is rate limited and meant for testing. Add your own SMTP before launch.

## Commands

| Command | Does |
|---|---|
| `npm run dev` / `build` / `start` | Develop, build, serve |
| `npm run typecheck` / `lint` / `test` | Static checks and unit tests |
| `npm run test:e2e` | Browser tests (see docs/TESTING.md) |
| `npm run create-admin` | Create or promote an owner |
| `npm run seed:generate` | Rebuild `supabase/seed.sql` from `scripts/seed.mjs` |

## Environment variables

Each one is described in [.env.example](.env.example). The service-role key and all gateway secrets are read only on the server.

## Project layout

```
src/app/(store)   storefront and account pages
src/app/admin     admin panel, server actions, invoices
src/app/preview   draft preview used by the visual editor
src/app/api       checkout, quote, search, payments, cron, CSV export
src/components    store/ and admin/ components
src/lib           data access, content schemas, payments, email
supabase          migrations, seed, email templates
tests             unit and end-to-end tests
scripts           seed, first admin, artwork generator, local test stack
```

## Backups

*Admin > Backup* downloads a JSON export. For restorable backups use Supabase scheduled backups or `pg_dump`.

## Licences

Fonts (Montserrat, Hind Siliguri) come from the `@fontsource` packages under the SIL Open Font License. The artwork in `public/media/seed` was generated for this project by `scripts/art/render.py`.
