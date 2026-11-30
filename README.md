# Vespara

A multi-author blog community for developers and technical writers: anyone can read; signed-in users write, comment, react, bookmark and follow.

## Stack (planned)

Next.js (App Router, TypeScript strict) · Tailwind CSS + shadcn/ui · PostgreSQL (Neon) · Drizzle ORM · Better Auth · Zod · Vitest + Playwright + Testcontainers.

## Local setup

Requires Node 22 and Docker.

```bash
npm ci
cp .env.example .env.local     # adjust if needed; validated at startup
docker compose up -d --wait    # local Postgres on :5432
npm run dev                    # http://localhost:3000, health at /api/health
```

## Scripts

| Command             | What it does                            |
| ------------------- | --------------------------------------- |
| `npm run dev`       | Dev server                              |
| `npm run build`     | Production build                        |
| `npm run lint`      | ESLint                                  |
| `npm run typecheck` | Generate route types, then `tsc`        |
| `npm test`          | Unit tests (Vitest)                     |
| `npm run format`    | Prettier (runs on commit via Husky too) |

## Status

Phase 0: project setup.
