# Deploy to Vercel

1. Set up the Supabase database as described in the README.
2. Put the project in a Git repository (`git init`, commit, push). `.gitignore` already excludes secrets.
3. In Vercel choose **Add New > Project** and import it. The framework is detected as Next.js; keep the default build settings.
4. Add the environment variables from `.env.example` (at least the four required ones and `CRON_SECRET`).
5. Deploy. Then set `NEXT_PUBLIC_SITE_URL` to the final address (your domain or `*.vercel.app`) and **redeploy**, because public variables are fixed at build time.
6. In Supabase > Authentication > URL configuration, set the same address as *Site URL* and add `https://your-site/**`.
7. Create the owner account from your computer, with `.env.local` pointing at the same Supabase project:
   `npm run create-admin -- you@example.com "a-long-password" "Your Name"`

Without Git: `npx vercel` from the project folder, then `npx vercel --prod`.

## Cron

`vercel.json` calls `/api/cron` once a day, the most the free Hobby plan allows. It publishes scheduled content and
cancels online orders left unpaid for over an hour. Scheduled content is also published when the site's cache refreshes
(about a minute, when there is traffic). If you take online payments, run it more often (every 10 to 15 minutes) on a
paid Vercel plan or with an external cron service that sends `Authorization: Bearer <CRON_SECRET>`.

## After deploying, check

- Register a test customer and open the confirmation email.
- Place a cash-on-delivery order and find it in Admin > Orders.
- Upload an image in Admin > Media library (checks the storage bucket and policies).
- Publish a small text change and see it on the site.

This project has not been deployed to Vercel or run against a hosted Supabase project by its builder; these checks are the first time that happens.
