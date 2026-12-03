# Vespara

A multi-author blog community for developers and technical writers: anyone can read; signed-in users write, comment, react, bookmark and follow.

## Stack (planned)

Next.js (App Router, TypeScript strict) · Tailwind CSS + shadcn/ui · PostgreSQL (Neon) · Drizzle ORM · Better Auth · Zod · Vitest + Playwright + Testcontainers.

## Local setup

Requires Node 22.19+ and Docker.

```bash
npm ci
cp .env.example .env.local     # set BETTER_AUTH_SECRET; validated at startup
docker compose up -d --wait    # local Postgres on :5432
npm run db:migrate             # apply migrations
npm run db:seed                # optional: demo authors + 25 posts (localhost only)
npm run dev                    # http://localhost:3000, health at /api/health
```

New accounts can sign in right away: email verification is off until a real
mailer (Resend) is set up. Password-reset emails are printed to the server console.

## Scripts

| Command                          | What it does                                     |
| -------------------------------- | ------------------------------------------------ |
| `npm run dev`                    | Dev server                                       |
| `npm run build`                  | Production build                                 |
| `npm run lint`                   | ESLint                                           |
| `npm run typecheck`              | Generate route types, then `tsc`                 |
| `npm test`                       | Unit tests (Vitest)                              |
| `npm run test:int`               | Integration tests (real Postgres, Docker)        |
| `npm run test:e2e`               | Browser tests (Playwright; needs local Postgres) |
| `npm run db:generate`            | Create a migration from schema changes           |
| `npm run db:migrate`             | Apply migrations                                 |
| `npm run db:seed`                | Demo data for local development                  |
| `npm run admin:grant -- <email>` | Make an existing user an admin (the only way to) |
| `npm run format`                 | Prettier (runs on commit via Husky too)          |

## Deploy (Vercel + Neon, free tiers)

1. **Vercel:** sign in at vercel.com with GitHub → _Add New Project_ → import this
   repository. Keep the detected Next.js settings; `vercel.json` already runs
   `npm run db:migrate && npm run build` on every deploy.
2. **Neon:** in the Vercel project, open _Storage_ → _Create Database_ → **Neon**
   (Postgres). Enable a database branch for preview deployments. This sets
   `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct,
   used by migrations).
3. **Environment variables** (_Settings → Environment Variables_, all environments):
   - `BETTER_AUTH_SECRET`: generate with
     `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
   - `EMAIL_TRANSPORT=console` — until Resend is set up; password-reset links then
     appear in Vercel's function logs instead of being emailed.
   - `BETTER_AUTH_URL` only once you add a custom domain; without it, previews and
     production use their Vercel URLs automatically.
4. **Redeploy**, then make yourself admin from your machine against the
   production database (copy `DATABASE_URL_UNPOOLED` from Vercel):
   `DATABASE_URL="…" npm run admin:grant -- you@example.com`
5. **Social sign-in (optional):** GitHub, Google, LinkedIn, Facebook and X. For
   each, create an OAuth app with callback
   `https://<your-domain>/api/auth/callback/<id>` (`<id>` = `github`, `google`,
   `linkedin`, `facebook`, or `twitter` for X) and add its `*_CLIENT_ID` /
   `*_CLIENT_SECRET` (see `.env.example`). A button appears once both are set.

Vercel's free Hobby plan is for non-commercial use; revisit if Vespara earns money.

## Status

MVP features in place: accounts (email + social sign-in), Markdown posts, feeds, tags,
search, SEO (sitemap, RSS, JSON-LD), settings (export, delete) and admin.
Before launch: real email delivery (Resend), image uploads, shared rate limits.
