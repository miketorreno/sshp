# syntax=docker/dockerfile:1

###########
# deps    #
###########
FROM node:24-alpine AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci

###########
# build   #
###########
# No DATABASE_URL, no BETTER_AUTH_SECRET: these are runtime variables, and the
# app reads none of them while building (ADR 0003). `.dockerignore` keeps `.env*`
# out of the context, so a missing variable here is the design working, not a
# mistake to fix. A build that needs a secret is a build that has reintroduced a
# runtime dependency.
FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
# Generate the Prisma client + zod schemas into src/generated (gitignored, so
# regenerated here). The v7 client is plain TypeScript and the query compiler is
# inlined, so there is no platform engine to match. Done before `COPY . .` so a
# source-only edit doesn't bust this layer; `prisma.config.ts` carries the schema
# location and seed command the v7 CLI no longer reads from package.json.
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
RUN npx prisma generate --no-hints
COPY . .
RUN npm run build

###########
# runner  #
###########
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# The standalone trace carries the compiled client the app imports. The copy
# below is for the opt-in seed, which runs from source with tsx.
COPY --from=builder /app/src/generated ./src/generated

# `prisma migrate deploy` in the entrypoint needs the CLI, its config, and the
# schema engine that ships inside @prisma/engines + the migrations.
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
# The prisma CLI loads @prisma/config (and @prisma/internals) from source, so
# their non-@prisma dependencies must be present too.
COPY --from=builder /app/node_modules/effect ./node_modules/effect
COPY --from=builder /app/node_modules/@standard-schema ./node_modules/@standard-schema
COPY --from=builder /app/node_modules/fast-check ./node_modules/fast-check
COPY --from=builder /app/node_modules/pure-rand ./node_modules/pure-rand
COPY --from=builder /app/node_modules/c12 ./node_modules/c12
COPY --from=builder /app/node_modules/chokidar ./node_modules/chokidar
COPY --from=builder /app/node_modules/readdirp ./node_modules/readdirp
COPY --from=builder /app/node_modules/confbox ./node_modules/confbox
COPY --from=builder /app/node_modules/defu ./node_modules/defu
COPY --from=builder /app/node_modules/destr ./node_modules/destr
COPY --from=builder /app/node_modules/dotenv ./node_modules/dotenv
COPY --from=builder /app/node_modules/exsolve ./node_modules/exsolve
COPY --from=builder /app/node_modules/giget ./node_modules/giget
COPY --from=builder /app/node_modules/ohash ./node_modules/ohash
COPY --from=builder /app/node_modules/pathe ./node_modules/pathe
COPY --from=builder /app/node_modules/perfect-debounce ./node_modules/perfect-debounce
COPY --from=builder /app/node_modules/pkg-types ./node_modules/pkg-types
COPY --from=builder /app/node_modules/rc9 ./node_modules/rc9
COPY --from=builder /app/node_modules/deepmerge-ts ./node_modules/deepmerge-ts
COPY --from=builder /app/node_modules/empathic ./node_modules/empathic
COPY --from=builder /app/node_modules/@streamparser ./node_modules/@streamparser
COPY --from=builder /app/node_modules/arg ./node_modules/arg
COPY --from=builder /app/node_modules/prompts ./node_modules/prompts
COPY --from=builder /app/node_modules/kleur ./node_modules/kleur
COPY --from=builder /app/node_modules/sisteransi ./node_modules/sisteransi
# The CLI also loads @prisma/dev (local dev database state) at startup.
COPY --from=builder /app/node_modules/@electric-sql ./node_modules/@electric-sql
COPY --from=builder /app/node_modules/ajv ./node_modules/ajv
COPY --from=builder /app/node_modules/better-result ./node_modules/better-result
COPY --from=builder /app/node_modules/cross-spawn ./node_modules/cross-spawn
COPY --from=builder /app/node_modules/env-paths ./node_modules/env-paths
COPY --from=builder /app/node_modules/fast-decode-uri-component ./node_modules/fast-decode-uri-component
COPY --from=builder /app/node_modules/fast-deep-equal ./node_modules/fast-deep-equal
COPY --from=builder /app/node_modules/fast-querystring ./node_modules/fast-querystring
COPY --from=builder /app/node_modules/fast-uri ./node_modules/fast-uri
COPY --from=builder /app/node_modules/find-my-way ./node_modules/find-my-way
COPY --from=builder /app/node_modules/foreground-child ./node_modules/foreground-child
COPY --from=builder /app/node_modules/get-port-please ./node_modules/get-port-please
COPY --from=builder /app/node_modules/graceful-fs ./node_modules/graceful-fs
COPY --from=builder /app/node_modules/grammex ./node_modules/grammex
COPY --from=builder /app/node_modules/graphmatch ./node_modules/graphmatch
COPY --from=builder /app/node_modules/json-schema-traverse ./node_modules/json-schema-traverse
COPY --from=builder /app/node_modules/proper-lockfile ./node_modules/proper-lockfile
COPY --from=builder /app/node_modules/remeda ./node_modules/remeda
COPY --from=builder /app/node_modules/require-from-string ./node_modules/require-from-string
COPY --from=builder /app/node_modules/ret ./node_modules/ret
COPY --from=builder /app/node_modules/retry ./node_modules/retry
COPY --from=builder /app/node_modules/safe-regex2 ./node_modules/safe-regex2
COPY --from=builder /app/node_modules/signal-exit ./node_modules/signal-exit
COPY --from=builder /app/node_modules/std-env ./node_modules/std-env
COPY --from=builder /app/node_modules/typescript ./node_modules/typescript
COPY --from=builder /app/node_modules/valibot ./node_modules/valibot
COPY --from=builder /app/node_modules/zeptomatch ./node_modules/zeptomatch
COPY --from=builder /app/node_modules/path-key ./node_modules/path-key
COPY --from=builder /app/node_modules/shebang-command ./node_modules/shebang-command
COPY --from=builder /app/node_modules/shebang-regex ./node_modules/shebang-regex
COPY --from=builder /app/node_modules/which ./node_modules/which
COPY --from=builder /app/node_modules/isexe ./node_modules/isexe
# @prisma/config (a prisma CLI dependency) requires jiti at runtime.
COPY --from=builder /app/node_modules/jiti ./node_modules/jiti
COPY --from=builder /app/node_modules/tsx ./node_modules/tsx
COPY --from=builder /app/node_modules/esbuild ./node_modules/esbuild
COPY --from=builder /app/node_modules/get-tsconfig ./node_modules/get-tsconfig
COPY --from=builder /app/node_modules/resolve-pkg-maps ./node_modules/resolve-pkg-maps
COPY --from=builder /app/node_modules/@esbuild ./node_modules/@esbuild
COPY --from=builder /app/node_modules/@faker-js/faker ./node_modules/@faker-js/faker
# The seed runs outside the traced bundle and needs the pg driver stack.
COPY --from=builder /app/node_modules/pg ./node_modules/pg
COPY --from=builder /app/node_modules/pg-cloudflare ./node_modules/pg-cloudflare
COPY --from=builder /app/node_modules/pg-connection-string ./node_modules/pg-connection-string
COPY --from=builder /app/node_modules/pg-int8 ./node_modules/pg-int8
COPY --from=builder /app/node_modules/pg-pool ./node_modules/pg-pool
COPY --from=builder /app/node_modules/pg-protocol ./node_modules/pg-protocol
COPY --from=builder /app/node_modules/pg-types ./node_modules/pg-types
COPY --from=builder /app/node_modules/pgpass ./node_modules/pgpass
COPY --from=builder /app/node_modules/postgres-array ./node_modules/postgres-array
COPY --from=builder /app/node_modules/postgres-bytea ./node_modules/postgres-bytea
COPY --from=builder /app/node_modules/postgres-date ./node_modules/postgres-date
COPY --from=builder /app/node_modules/postgres-interval ./node_modules/postgres-interval
COPY --from=builder /app/node_modules/split2 ./node_modules/split2
COPY --from=builder /app/node_modules/xtend ./node_modules/xtend
COPY --from=builder /app/node_modules/.bin ./node_modules/.bin
COPY --from=builder /app/docker-entrypoint.sh ./docker-entrypoint.sh
COPY --from=builder /app/prisma ./prisma

# Standalone server bundle + static assets.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Run as a non-root user.
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs \
    && chown -R nextjs:nodejs /app
USER nextjs:nodejs

EXPOSE 3000

# Runs `prisma migrate deploy`, then execs the CMD ($@) so signals and a
# compose `command:` override behave.
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]
CMD ["node", "server.js"]