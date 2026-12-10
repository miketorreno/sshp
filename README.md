# Electronic Health Record and Hospital Information System

![Dashboard](public/dashboard-light.png)

A full-stack web application for secure patient management, appointment
scheduling, and clinical record keeping. It provides a focused workspace for
managing patients, appointments, visits, vitals, and orders, and serves as a
reference implementation and internal tool for a small clinic.

## Features

- Patient registration, search, admission and outpatient lists
- Appointment scheduling, table views, and a read-only calendar
- Visit check-in and checkout, with per-visit vitals and orders
- Lab, imaging, and medication order workflows
- Archive and restore for clinical records, with an append-only history
- Email/password authentication and role-based authorization
- Patient reports over a trailing reporting period

## Tech Stack

| Layer         | Technology                                |
| ------------- | ----------------------------------------- |
| Framework     | Next.js (App Router, React 19, Turbopack) |
| Language      | TypeScript                                |
| Styling       | Tailwind CSS, shadcn/ui, Radix UI         |
| Data fetching | TanStack Query, React Hook Form, Zod      |
| Calendar      | FullCalendar                              |
| Charts        | Recharts                                  |
| Database      | PostgreSQL with Prisma                    |
| Auth          | Better Auth                               |
| Testing       | Vitest                                    |

## Requirements

- Node.js 20.9 or later (Node.js 22+ recommended)
- PostgreSQL 15 or later, local or remote
- npm

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Create the local environment file
cp .env.example .env
# Then set DATABASE_URL and generate an auth secret:
npx auth secret

# 3. Apply migrations and seed development data
npx prisma migrate dev
npm run db:seed

# 4. Start the development server
npm run dev
```

Open <http://localhost:3000> and sign in with a seeded account.

The seed script creates a `seed.user@example.com` account (and a handful of
demo staff accounts) with the password `password123`. Seed data is for local
development only; change or remove it before exposing the app.

## Scripts

| Command              | Description                                  |
| -------------------- | -------------------------------------------- |
| `npm run dev`        | Start the Next.js development server         |
| `npm run build`      | Build the production application             |
| `npm run start`      | Serve the production build                   |
| `npm run lint`       | Run ESLint                                   |
| `npm run typecheck`  | Run the TypeScript compiler without emitting |
| `npm test`           | Run the Vitest suite once                    |
| `npm run test:watch` | Run Vitest in watch mode                     |
| `npm run db:seed`    | Seed the database                            |

Prisma client generation runs automatically before `npm run build`. You can also
run `npx prisma generate` manually. The generated client lives in
`src/generated/prisma` and should not be edited by hand.

## Environment Variables

These are **runtime** variables. `npm run build` requires none of them: no
server module reads configuration or opens a database connection at import, so
a build succeeds without a database or secret. A misconfigured deployment fails
on its first request, naming the missing variable instead of printing a library
diagnostic. See [ADR 0003](docs/adr/0003-build-independent-runtime-state.md).

| Variable             | Required    | Purpose                                                                                                                                                                                                |
| -------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`       | Yes         | PostgreSQL connection string.                                                                                                                                                                          |
| `BETTER_AUTH_SECRET` | Yes         | Secret used by Better Auth to sign session cookies. `AUTH_SECRET` is accepted as a legacy fallback.                                                                                                    |
| `BETTER_AUTH_URL`    | In practice | Canonical application URL. Better Auth derives the origin from each request when unset, which breaks callbacks and redirects.                                                                          |
| `CLINIC_TIME_ZONE`   | In practice | The clinic's IANA time zone, e.g. `Asia/Manila`. All moments are stored in UTC and rendered in this zone. Defaults to `UTC`. See [ADR 0004](docs/adr/0004-clinic-time-zone-and-read-only-calendar.md). |

Generate the auth secret rather than inventing one:

```bash
npx auth secret      # or: openssl rand -base64 32
```

Additional provider-specific variables may be required for social providers
configured in `src/lib/auth.ts`.

## Architecture

The application uses authenticated GET route handlers for browser reads and
authenticated server actions for writes. Every read and write requires a named
permission before it reaches the database; the permission matrix lives in a
single module, `src/server/access.ts`, rather than in the UI. See
[ADR 0001](docs/adr/0001-authenticated-read-routes-and-write-actions.md) and
[ADR 0005](docs/adr/0005-role-permissions-at-the-read-and-write-boundary.md).

Clinical records are archived rather than deleted, and archive history is
appended and never rewritten. The shared vocabulary and domain rules are
documented in [CONTEXT.md](CONTEXT.md), with decisions recorded in
[`docs/adr/`](docs/adr/).

Roles include administrator, doctor, nurse, receptionist, and the laboratory,
imaging, and pharmacy technicians. A role maps to capabilities such as
`patients:write` or `visits:archive`; an account with an unknown or deactivated
role holds no permissions.

## Database

The Prisma schema and migrations live in `prisma/`. A typical workflow is:

```bash
npx prisma migrate dev --name descriptive_change_name
npx prisma generate
npm run db:seed
```

Inspect the schema in `prisma/schema.prisma` and the generated SQL in
`prisma/migrations/`. In production, `prisma migrate deploy` applies pending
migrations without prompting.

## Testing and Linting

```bash
npm run lint
npm run typecheck
npm test
```

Run these before opening a pull request.

## Deployment

The application can be deployed to Vercel, Render, Docker, or any platform that
supports Next.js and Node.js. The only rule is that the runtime variables above
must be set wherever the application is **served**, not where it is built.

### Docker

The image is a multi-stage build that compiles the standalone Next.js bundle.
`.dockerignore` excludes `.env*` from the build context, so the builder never
holds a secret or a database. Runtime variables reach the container through
Compose's `env_file`, and `DATABASE_URL` is overridden there to point at the
`db` service.

Set `BETTER_AUTH_SECRET` in `.env` before the first `up`. Without it the app
still builds and starts, then fails on its first request naming the variable.
This is intentional: the build is not coupled to runtime configuration.

```bash
docker compose up --build             # db + app on http://localhost:3000
docker compose --profile dev up       # db + next dev on http://localhost:3001
```

`docker-entrypoint.sh` runs `prisma migrate deploy` before serving, so the
schema is current when the first request arrives.

### Vercel

- Build command: `npm run build`
- Output directory: Next.js default
- Configure all runtime variables in the project's environment settings

## Troubleshooting

- **Prisma migration errors** — check `prisma/migrations` and confirm
  `DATABASE_URL` points at the intended database.
- **Authentication issues** — verify `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`,
  and any configured social-provider credentials.
- **`MissingRuntimeConfigError`** — a runtime variable is unset in the process
  serving the request. Set it there, not in the build.
- **Build-time Prisma or auth warnings** — a module is reading runtime state at
  import. See [ADR 0003](docs/adr/0003-build-independent-runtime-state.md).

## Contributing

Open an issue for bugs or feature requests. Create a branch named
`feat/your-feature` or `fix/your-fix`, and submit a pull request against `dev`
or `main` depending on the workflow. Run the linters, type checker, and tests
before opening a PR.

## License

See the `LICENSE` file if present. If no license is included, this repository is
not publicly licensed; contact the maintainer for terms.
