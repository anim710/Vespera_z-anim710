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

In development, verification and password-reset emails are printed to the server console.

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

## Status

MVP features in place: accounts (email + GitHub), Markdown posts, feeds, tags,
search, SEO (sitemap, RSS, JSON-LD), settings (export, delete) and admin.
Before launch: real email delivery (Resend), image uploads, shared rate limits.
