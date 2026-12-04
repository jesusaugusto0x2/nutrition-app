# Deployment

How «Mi consulta» runs in production and why: what runs where, the decisions
behind it, and how to deploy, roll back and recover. This is the reference
for the Deployment epic (#37). Every ticket of the epic fills in its own
section in the same pull request as the change.

**Status: production is live and the epic is parked (owner, 2026-11-23).**
The app has served from Railway's domain since 2026-11-13 and every go-live
check that does not need a verified email domain passed on 2026-11-21
([Go-live](#go-live)). #41, #42 and #45 stay open, all blocked on choosing
a custom domain; what each one still needs and the resume trigger are in
[Open questions and debt](#open-questions-and-debt). Runbooks marked
"draft" have not been used yet.

Never write secret values here: names only.

## Overview

```text
pull request ──> CI (.github/workflows/ci.yml) ──> merge to main
                                                        │
                                                        v
                                        CI runs again on the push to main
                                                        │  passes ("Wait for CI")
                                                        v
Railway: build the Dockerfile ──> pre-deploy: run migrations ──> start new version
                                        │                               │
                              direct connection                 pooled connection
                                (owner role)                       (app role)
                                        v                               v
                                        └───────> Neon PostgreSQL <─────┘

Browser ──HTTPS──> our domain ──> Railway edge ──> one container
                                                   (Nest: /api + the web app)
Container ──SMTP──> Resend ──> patients and staff
```

- **GitHub:** source of truth for code. CI approves commits; it never pushes
  an image.
- **Railway:** one service, one container. Nest serves the API under `/api`
  and the web app on every other route.
- **Neon:** the production database.
- **Domain:** Railway's own `*.up.railway.app` domain, HTTPS with HSTS; the
  custom domain is postponed (#41, [Domain and HTTPS](#domain-and-https)).
- **Resend:** transactional email over SMTP (chosen in
  [docs/authentication.md](authentication.md#email-15)).

How a change reaches production: a merge to `main` triggers CI on the push;
Railway waits for that run, builds the image, runs pending migrations in a
separate container and, if they succeed, starts the new version, which takes
over from the old one once its healthcheck passes.

## Decisions

- **One Railway service built from the repository `Dockerfile`.** The image
  is already smoke-tested in CI (#6), and Railway building it means there is
  no registry to run. Rejected: pushing an image from CI (more moving parts
  for the same result); separate API and web services (the single origin is
  what lets CORS stay disabled).
- **Railway Infrastructure as Code (`.railway/railway.ts`).** Service
  settings are reviewed in pull requests. Rejected: `railway.toml` /
  `railway.json` (Config as Code), deprecated, unavailable to new services
  and no longer read from 2026-12-01; dashboard-only configuration (no
  history, no review).
- **Deploy only what CI approved:** autodeploy from `main` with Railway's
  "Wait for CI". Rejected: autodeploy without it (a commit that fails CI
  would reach production).
- **Neon PostgreSQL, pooled connection for the app, direct for migrations,**
  as Neon recommends. Rejected: the pooled string for migrations (Neon lists
  schema migrations as a direct-connection use case; tools may not support
  transaction pooling).
- **Migrations run as a Railway pre-deploy command from the image.** If they
  fail, the deploy stops and the previous version keeps serving. Rejected:
  `drizzle-kit migrate` in a release step (a dev tool that is not in the
  image); running them at app startup (a failed migration would mean a
  crashing app, and replicas would race).
- **No staging environment, no error tracking or log drains yet, one
  replica.** Out of the epic's scope (#37). One replica is also what the
  in-memory rate limiter assumes.
- **Park the Deployment epic once only the domain-dependent tickets remain
  (owner, 2026-11-23).** Production is live and verified; #41, #42 and #45
  wait for the domain decision while other epics proceed. Resume trigger
  and per-ticket remaining work:
  [Open questions and debt](#open-questions-and-debt).

Sources, checked on 2026-11-01:
[Railway IaC](https://docs.railway.com/infrastructure-as-code),
[Railway pre-deploy command](https://docs.railway.com/deployments/pre-deploy-command),
[Railway GitHub autodeploys](https://docs.railway.com/deployments/github-autodeploys),
[Railway deployment actions](https://docs.railway.com/deployments/deployment-actions),
[Railway cron jobs](https://docs.railway.com/cron-jobs),
[Railway Serverless](https://docs.railway.com/deployments/serverless),
[Neon connection pooling](https://neon.com/docs/connect/connection-pooling),
[Neon instant restore](https://neon.com/docs/introduction/branch-restore).

## Database (Neon)

**Status (#38): the Neon project and `nutri_app` exist and production is
migrated and verified** — role limits checked and a restore to a branch
tested on 2026-11-21. What is done and what is left is in
[Production record](#production-record). The scripts were also rehearsed end
to end on a scratch local Postgres 18 with a non-superuser owner role.

### What is set up

| Setting        | Value                                       |
| -------------- | ------------------------------------------- |
| Project        | `nutrition-app`, Neon **Free** plan         |
| Region         | AWS US East (N. Virginia), `aws-us-east-1`  |
| Postgres       | 18, the same major as Docker Compose and CI |
| Branch         | `production` (the root branch)              |
| Database       | `nutri`                                     |
| Owner role     | created with the project; runs migrations   |
| App role       | `nutri_app`, created with SQL; data only    |
| Restore window | 6 hours (Free plan maximum, up to 1 GB)     |

**Region.** Railway offers four regions (California, Virginia, Amsterdam,
Singapore) and Neon eight AWS regions. Railway's `us-east4-eqdc4a`
(Virginia) and Neon's `aws-us-east-1` (N. Virginia) are in the same area, so
every query pays the least round-trip time, and the users are in the
Americas. #40 must put the Railway service in `us-east4-eqdc4a`. Rejected:
Amsterdam + Frankfurt (`aws-eu-central-1`), close to each other but far from
the users. Both lists were checked on 2026-11-05.

**Plan.** Free, chosen by the owner for now. What it means in production:

- **Restore window of 6 hours** (and at most 1 GB of changes). A mistake
  noticed the next day cannot be undone from Neon. See
  [Open questions and debt](#open-questions-and-debt).
- **Scale to zero after 5 minutes idle, and it cannot be turned off.** The
  first query after a quiet period waits for the compute to start (usually
  well under a second). `GET /api/health` is also slower then.
- 1 GB of storage and 100 CU-hours a month per project, 10 branches
  (counting `production`). Check usage in the Neon Console before inviting
  more clinics.

### Roles

Two roles, least privilege:

- **Owner role** (created with the project, a member of `neon_superuser`).
  Owns every table, because migrations create them. Used only by migrations
  (`DATABASE_MIGRATION_URL`, #39) and by a person following a runbook, over the
  direct connection.
- **`nutri_app`**: the app's role (`DATABASE_URL`). `SELECT`, `INSERT`,
  `UPDATE` and `DELETE` on the tables in `public`, `USAGE`/`SELECT` on its
  sequences, nothing else: no DDL, no `TRUNCATE`, no temporary tables, no
  access to the `drizzle` schema (the migrations journal).

Why `nutri_app` is created with SQL: roles created in the Neon Console, API
or CLI join `neon_superuser`, which can read and write every table (it has
`pg_read_all_data` and `pg_write_all_data`), bypass row-level security, and
create roles and databases. A role created with SQL gets only what is granted
to it.

`scripts/neon/create-app-role.sql` grants on the tables that exist now and
sets `ALTER DEFAULT PRIVILEGES`, so tables and sequences created later **by
the owner role** get the same grants. Default privileges belong to the role
that created the object: a table created by any other role gets no grants,
and `check-app-role.sql` then fails with `missing data privileges on <table>`.
So migrations must always run as the owner role.

What the app needs, checked in the code: plain reads and writes and
`SELECT ... FOR UPDATE` (needs `UPDATE`). No session-level `SET`,
`LISTEN`/`NOTIFY`, SQL `PREPARE` or advisory locks, which the pooler would
break anyway.

### Connection strings

Copy them from **Connect** in the Neon Console (choose the `production`
branch, the `nutri` database, then the role; "Connection pooling" on for the
app, off for the owner). Then change the query string as shown:

```text
DATABASE_URL            postgresql://nutri_app:<password>@<endpoint>-pooler.<region>.aws.neon.tech/nutri?sslmode=verify-full
DATABASE_MIGRATION_URL  postgresql://<owner>:<password>@<endpoint>.<region>.aws.neon.tech/nutri?sslmode=verify-full
```

- **`sslmode=verify-full`, not Neon's `sslmode=require`.** With our `pg`
  (8.23, `pg-connection-string` 2.14), `require` already means `verify-full`,
  but it prints a security warning: pg 9 adopts libpq's meaning, where
  `require` encrypts without checking the certificate. `verify-full` keeps
  the check across that upgrade. Neon's certificates come from a public CA,
  which Node trusts by default, so no `sslrootcert` is needed.
- **Production refuses to boot without it.** `loadConfig` rejects a
  `DATABASE_URL` whose `sslmode` is not `verify-full`, or `disable` (accepted
  only because the CI smoke test runs the production image against a local
  Postgres without TLS; it is visible in review). A missing `sslmode` is
  rejected too.
- **Drop `channel_binding=require`.** `pg` ignores that parameter (channel
  binding is a client option, `enableChannelBinding`, which we do not set);
  `verify-full` already prevents a man in the middle.
- Passwords are generated URL-safe (see the runbook), so they need no
  percent-encoding.

### Runbook: set up the project

Do this once. Keep every password only in the password manager and in
Railway variables (#40): never in the repository, an issue, a pull request or
a chat. Run it from the repository root, which has `scripts/neon/`.

1. **Create the project** in the Neon Console: name `nutrition-app`, Postgres
   18, AWS, US East (N. Virginia), database name `nutri`. Note the owner role
   Neon creates (Roles page) in [Production record](#production-record).
2. **Save the owner's direct connection string** in the password manager as
   `DATABASE_MIGRATION_URL`, with `sslmode=verify-full` as shown above.
3. **Generate the app role's password** and copy it to the clipboard
   without printing it:

   ```bash
   openssl rand -base64 33 | tr '+/' '-_' | tr -d '\n' | pbcopy
   ```

   Save it in the password manager right away (it is 44 URL-safe characters,
   well above Neon's 60-bit entropy minimum).

4. **Create `nutri_app`.** With the app password still in the clipboard, run
   the script as the owner over the direct host. psql asks for the owner's
   password without echoing it:

   ```bash
   APP_PASSWORD="$(pbpaste)" docker run --rm -it -e APP_PASSWORD \
     -v "$PWD/scripts/neon:/sql:ro" postgres:18-alpine \
     psql "host=<endpoint>.<region>.aws.neon.tech dbname=nutri user=<owner> sslmode=verify-full sslrootcert=system" \
     -f /sql/create-app-role.sql
   ```

   It prints `nutri_app created.` It runs in one transaction, so a failure
   changes nothing. Neon rejects a weak password at this step. Clear the
   clipboard afterwards.

5. **Build `DATABASE_URL`** for `nutri_app` over the pooled host (`-pooler`)
   and save it in the password manager.
6. **After the first migration** (the first deploy, #40), prove the app role's limits with
   the next runbook.

### Runbook: check the app role

Run it after the first migration and after anything that touches roles or
grants. It connects as `nutri_app` over the pooled host, as the app does, and
asks for its password:

```bash
docker run --rm -it -v "$PWD/scripts/neon:/sql:ro" postgres:18-alpine \
  psql "host=<endpoint>-pooler.<region>.aws.neon.tech dbname=nutri user=nutri_app sslmode=verify-full sslrootcert=system" \
  -f /sql/check-app-role.sql
```

It reads no rows and changes nothing. Expected output, one `NOTICE` each:
no role attributes or memberships; the four data privileges on every
`public` table; `CREATE TABLE`, `CREATE SCHEMA`, `CREATE TEMPORARY TABLE`,
`ALTER TABLE`, `DROP TABLE` and `TRUNCATE` denied; the migrations journal not
readable; `All checks passed.` Any failure stops with `FAIL: <what>`. If it
says `missing data privileges`, a table was created by a role other than the
owner: fix it with a `GRANT` as the owner and find out how it happened.

### Runbook: test a restore

The acceptance test for #38, and a drill worth repeating before go-live
(#45). It never touches `production`:

1. Write down the current time (UTC). Within the restore window (6 hours),
   create a branch: **Branches → New branch**, parent `production`, **Past
   data**, a time a few minutes earlier, auto-delete after 1 hour.
2. Connect to the branch's own host (it differs from `production`'s) as the
   owner, for example with the `psql` command above, and confirm the schema
   and the expected rows: `SELECT count(*) FROM drizzle.__drizzle_migrations;`
   and a row count on a table you changed after that time. Do not copy
   patient data out of it.
3. Delete the branch (or let auto-delete do it) and fill in
   [Production record](#production-record).

Restoring `production` itself is [Restore the database](#restore-the-database).

### Production record

Fill this in as the steps are done; names and dates only, never secrets.
The endpoint host is not written here either (the repository is public): copy
it from **Connect** in the Neon Console.

- **Project created: 2026-11-06.** `nutrition-app`, in a Neon-managed
  organization: the owner's first organization is managed by Vercel, where
  projects can only be created from Vercel. AWS `aws-us-east-1`, Postgres 18,
  history window 6 hours (21600 s), root branch `production`, database
  `nutri`.
- **Owner role: `neondb_owner`** (created with the project).
- **`nutri_app` created: 2026-11-09**, with `create-app-role.sql`. Checked
  the same day in the catalogs, connected as the owner: `LOGIN` only, not a
  member of `neon_superuser`, no `CREATE` on `public`, no `TEMPORARY`; default
  privileges from `neondb_owner` are `arwd` on tables and `rU` on sequences.
- **`check-app-role.sql` passing: 2026-11-21** (evidence on #38): no
  superuser attributes or memberships; SELECT, INSERT, UPDATE, DELETE on
  every public table (9); CREATE TABLE, CREATE SCHEMA, CREATE TEMPORARY
  TABLE, ALTER TABLE, DROP TABLE and TRUNCATE denied; the migrations journal
  not readable. Run again after anything that touches roles or grants.
- **Migrations applied with the owner role: 2026-11-13.** The first deploy's
  pre-deploy command ran them with `DATABASE_MIGRATION_URL`; the 2026-11-18
  and 2026-11-21 deploy logs read `No pending migrations (2 applied).`
  (#40).
- **Restore to a branch tested: 2026-11-21** (evidence on #38): branch from
  `production` with past data, `drizzle.__drizzle_migrations` count 2 and a
  queryable schema on the branch, auto-deleted after 1 hour.
- Passwords: both are in the owner's password manager; the full connection
  strings are built from them as shown in
  [Connection strings](#connection-strings), and go to Railway in #40.

## Migrations

**Status (#39): built and tested in CI; running in production since the
first deploy (2026-11-13).** The Railway pre-deploy command is
`node migrate.js`.

### What is set up

- **Entry point:** `apps/api/src/database/migrate.ts`, built to `migrate.js`
  next to `main.js` (a second webpack entry, `additionalEntryPoints` in
  `apps/api/webpack.config.js`). It calls `migrate(db, { migrationsFolder })`
  from `drizzle-orm/node-postgres/migrator`, the runtime migrator that is
  already a production dependency; `migration-runner.ts` wraps it with the
  logging and checks below.
- **Its own variable:** it reads only `DATABASE_MIGRATION_URL` (the owner
  role's direct connection), validated by `loadMigrationConfig`
  (`src/config/migration-config.ts`) with the same `sslmode` rule as
  `DATABASE_URL`: in production only `verify-full`, or `disable` for the CI
  smoke test. The image sets `NODE_ENV=production`. It never falls back to
  `DATABASE_URL`, and the app never reads `DATABASE_MIGRATION_URL`.
- **Migrations in the image:** the `Dockerfile` copies
  `apps/api/src/database/migrations` (SQL files and `meta/`, whose
  `_journal.json` lists them) to `/app/api/migrations`, next to `migrate.js`.
- **Owner role, always.** Tables created by any other role miss the app
  role's default privileges ([Roles](#roles)).
- **Local development keeps drizzle-kit** (`pnpm db:migrate`). Both use the
  same journal table, `drizzle.__drizzle_migrations`, so a database migrated
  by either one is up to date for the other.

Sources, checked on 2026-11-11: the installed drizzle-orm 0.45.4
(`node-postgres/migrator.js`, `pg-core/dialect.js`),
[Drizzle migrations](https://orm.drizzle.team/docs/migrations),
[Railway pre-deploy command](https://docs.railway.com/deployments/pre-deploy-command).

### How it behaves

- **What runs:** Drizzle creates the `drizzle` schema and the journal table
  if they are missing, then applies every migration in `_journal.json` whose
  `when` is newer than the newest `created_at` in the table. Order is the
  journal's.
- **All or nothing:** every pending migration runs in **one transaction**. If
  one statement fails, none of them is applied or recorded.
- **Out-of-order migrations are refused.** Drizzle compares timestamps only,
  so a migration older than the last applied one would be skipped without a
  word (two branches that generated migrations in parallel, merged in the
  other order). `migrate.js` fails instead, before touching anything, naming
  it. Fix: regenerate it on top of `main` so its `when` is the newest.
- **Exit codes:** `0` when the database is up to date (migrations applied, or
  nothing pending); `1` for an invalid variable, a failed connection, a
  failed or out-of-order migration. Railway does not retry a failed
  pre-deploy command: the deploy stops and the previous version keeps
  serving.
- **Logs:** only `Applying N migration(s)...`, `Applied <name>` for each one,
  `No pending migrations (N applied).`, or `Migrations failed, none applied
(code: <code>).` The code is a Postgres SQLSTATE (`42P01`), a Node network
  code (`ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND`) or the error's class. The
  error message is never logged: it carries SQL, values or connection
  details (CLAUDE.md §6). Configuration errors name the variable only.
- **Connection:** one connection, 30 s connect timeout (Neon may take a few
  seconds to wake a suspended compute).

What CI proves on every run (empty database, second run is a no-op, a broken
migration exits non-zero and leaves nothing behind) is in
[docs/ci.md](ci.md#job-build-and-smoke-test-the-docker-image). The
PGlite tests in `migration-runner.spec.ts` cover the same cases plus an
older database and the out-of-order refusal. On 2026-11-11 the image was
also run by hand against a scratch database migrated by drizzle-kit and
holding `main`'s seed: nothing pending, then an extra migration applied with
the seeded rows intact.

### Runbook: a migration failed before a deploy

Draft until it has been used once.

1. The Railway deployment shows the pre-deploy command failed; its log ends
   with `Migrations failed, none applied (code: <code>)`. Nothing was
   applied and the previous version is still serving: there is no outage.
2. Read the code:
   - `28P01` (wrong password) or `28000`: `DATABASE_MIGRATION_URL` is out of
     date, for example after an owner password reset. Update it in Railway
     and redeploy.
   - `ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND`: network or host. Check the
     host is the direct one (no `-pooler`) and Neon's status, then redeploy.
   - `Invalid environment configuration`: the variable is missing or has no
     `sslmode=verify-full`.
   - Any other SQLSTATE (see Postgres' "Error codes" appendix): the
     migration itself failed. Common ones: `23502` (a new `NOT NULL` column
     without a default on a table with rows), `23505` (a new unique index
     over duplicate rows), `42P01`/`42703` (a missing table or column).
   - "older than the last applied migration": regenerate it (see above).
3. For a failing migration, reproduce it locally: `pnpm db:seed` (fictional
   data), then `pnpm db:migrate`. Never run migrations by hand against
   production (CLAUDE.md §6).
4. Fix forward with a pull request. The failed migration applied nothing in
   production, so correcting that migration's SQL is allowed; anyone who
   applied the old version locally recreates their database. If it is data
   dependent (step 2), write the migration so it handles existing rows (a
   default, a backfill before `NOT NULL`).

### Changing the schema safely

The old version keeps serving while the pre-deploy command runs, and serves
against the new schema if a deploy is rolled back
([Roll back](#roll-back)). So every migration must work with the version
before it: add columns as nullable or with a default; remove or rename in two
releases. Statements that cannot run inside a transaction
(`CREATE INDEX CONCURRENTLY`) do not work with this migrator, and a new enum
value cannot be used by a later statement of the same deploy (Postgres
requires the `ADD VALUE` to commit first): split such changes across two
deploys.

## Railway service

**Status (#40): done; serving production since 2026-11-13.** The IaC file
was applied on the merge of #70, and every merge to `main` that passes CI
deploys through "Wait for CI" and runs pending migrations first.
[Runbook: first deploy](#runbook-first-deploy) is kept as the record of how
the service was brought up, and [Service record](#service-record) lists what
was done and when.

### What is set up

Everything below lives in
[`.railway/railway.ts`](../.railway/railway.ts), the source of truth for the
service (CLAUDE.md §6). Never change these settings in the dashboard: the
next apply fails on the drift (see below), or undoes the change.

| Setting           | Value                                                          | Why                                                                                                                        |
| ----------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Project / service | `nutrition-app` / `nutrition-app`, environment `production`    | One service: Nest serves the API and the web app ([Decisions](#decisions))                                                 |
| Source            | `jesusaugusto0x2/nutrition-app`, branch `main`                 | Autodeploy from `main` only                                                                                                |
| Wait for CI       | On (`checkSuites: true`)                                       | Only commits whose workflows passed deploy                                                                                 |
| Build             | `DOCKERFILE`, `Dockerfile`                                     | The image smoke-tested in CI; Railway's default is Railpack                                                                |
| Pre-deploy        | `node migrate.js`                                              | [Migrations](#migrations); a failure stops the deploy                                                                      |
| Healthcheck       | `/api/health`, timeout 120 s                                   | The new version takes traffic only once it answers 200; 120 s leaves room for Neon to wake up (Railway's default is 300 s) |
| Restart policy    | `ON_FAILURE`, at most 10 retries                               | A crash restarts the container; a crash loop stops instead of retrying forever                                             |
| App Sleeping      | Off (`sleepApplication: false`)                                | The daily cleanup job needs the process awake ([Scheduled jobs](#scheduled-jobs))                                          |
| Region, replicas  | `us-east4-eqdc4a` (Virginia), 1                                | Next to Neon ([Database (Neon)](#database-neon)); one replica because of the in-memory rate limiter                        |
| Domain            | `nutrition-app-production-4e0504a0.up.railway.app` → port 3000 | Railway's own domain until #41                                                                                             |
| Variables         | See below and [Variables](#variables)                          | Literals for non-secrets, `preserve()` for secrets                                                                         |

Sources, checked on 2026-11-11: the `railway` SDK 3.16.0 types
(`DeployConfig`, `BuildConfig`, `ServiceSource`; the reference pages do not
list every field yet), `railway config --help` in CLI 5.71.0,
[Railway IaC](https://docs.railway.com/infrastructure-as-code),
[IaC reference](https://docs.railway.com/infrastructure-as-code/reference),
[railwayapp/config](https://github.com/railwayapp/config),
[Railway healthchecks](https://docs.railway.com/deployments/healthchecks),
[Railway GitHub autodeploys](https://docs.railway.com/deployments/github-autodeploys).

**Port.** Railway injects `PORT` into the container and probes the
healthcheck on it; the app listens on `PORT` (`loadConfig`). The file sets
`PORT=3000`, the image's own default, so the variable, the healthcheck and the
domain's target port are all visibly the same number. Without it Railway
picks a port itself (8080 by default), which also works but hides the value
the domain has to match.

**Variables.** Literals in the file: `PORT`, `APP_ORIGIN`
(`https://` + the Railway domain), `CLIENT_IP_SOURCE=x-real-ip`, and
`MAIL_FROM` (Resend's shared test address until #42 verifies a domain).
Secrets are `preserve()`: the file names them, and their values exist only
in Railway and the password manager. `DATABASE_URL`,
`DATABASE_MIGRATION_URL`, `SMTP_URL`, `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET` are set by hand ([Runbook: set the secrets](#runbook-set-the-secrets)).
`NODE_ENV` and `WEB_DIST_DIR` come from the image.

**The app never sees the owner role.** Railway gives the pre-deploy command
and the app the same variables, so `DATABASE_MIGRATION_URL` reaches the app's
container too. The image starts with
`CMD ["env", "-u", "DATABASE_MIGRATION_URL", "node", "main.js"]`: `env` removes
it and execs node, which stays PID 1 and receives Railway's `SIGTERM` itself.
The smoke test proves both. The value is still stored in the service's
variables and visible to anyone with access to the Railway project; what this
removes is the app process (and anything that dumps its environment) holding
the owner's credentials.

### How the file is applied

Railway does not read `.railway/` during deploys. The `Railway config` workflow
([.github/workflows/railway-config.yml](../.github/workflows/railway-config.yml))
uses Railway's `railwayapp/config` action:

1. A pull request that touches `.railway/` runs `Plan Railway config`, which
   evaluates the file with the pinned CLI (5.71.0) and comments the diff on the
   pull request, marking destructive changes. Values are shown as `«hidden»`.
2. Review the comment like code. Merging is the approval.
3. On merge, `Apply Railway config` applies **the plan from the pull request**,
   not a new one.

It authenticates with `RAILWAY_TOKEN`, a Railway **project token** for the
`production` environment, stored as a repository secret
([Runbook: the Railway token](#runbook-the-railway-token)). Fork pull requests
get no secrets, so they are never planned.

The apply fails, by design, when:

- **the environment changed after the plan** (a dashboard edit, a variable set
  by hand, another apply): push a commit or close and reopen the pull request
  to plan again, then merge. A merged pull request cannot be re-planned: open a
  new one that touches `.railway/` (a comment change is enough);
- **`.railway/` changed between the plan and the merge**, or there is no plan
  for the merged head: same fix.

`pnpm railway:typecheck` (also a CI step) type-checks the file against the
SDK; the plan itself is the real test.

**A merge that changes both code and `.railway/`.** The apply and the deploy
start from the same merge, but the deploy waits for CI (minutes) and the
apply takes seconds, so the deploy normally uses the new settings. Check the
deployment's settings if it matters, and use **Deploy Latest Commit** after
the apply when in doubt.

**Running the CLI locally** (to `railway config pull` or `plan` before a pull
request): install `@railway/cli` 5.71.0, `railway login`, `railway link` to
this project and the `production` environment, then `railway config plan`.
Never `railway config apply` by hand: apply only through the workflow, so
every change has a reviewed pull request.

### Runbook: the Railway token

1. Railway → project `nutrition-app` → **Settings → Tokens → Create**, name
   `github-railway-config`, environment `production`. Copy it once.
2. GitHub → repository → **Settings → Secrets and variables → Actions → New
   repository secret**, name `RAILWAY_TOKEN`, paste it. Keep no other copy
   (it can always be replaced), and never paste it in a chat, issue or log.
3. To rotate: create a new token, replace the secret, delete the old token.

### Runbook: set the secrets

Values come from the password manager ([Connection strings](#connection-strings)
and [Google](authentication.md#register-a-new-google-redirect-uri)); never
paste them anywhere else. In Railway → service `nutrition-app` →
**Variables**, add or edit:

- `DATABASE_URL`: pooled host, `nutri_app`, `sslmode=verify-full`;
- `DATABASE_MIGRATION_URL`: direct host (no `-pooler`), `neondb_owner`,
  `sslmode=verify-full`;
- `SMTP_URL`: `smtps://resend:<API key>@smtp.resend.com:2465` (the Resend
  key, #42; port 2465 because Railway blocks the standard SMTP ports, see
  [Email delivery](#email-delivery));
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: the existing Web client (one
  client serves development and production).

The dashboard stages the change: deploy it from the banner. Do it **before**
a pull request is planned (or plan again afterwards), since a variable edit
makes an older plan stale. These are the only service settings changed in the
dashboard, because the file marks them `preserve()`.

### Runbook: first deploy

Each step depends on the previous one. Record the dates in
[Service record](#service-record).

1. **Token:** [Runbook: the Railway token](#runbook-the-railway-token).
2. **Secrets:** [Runbook: set the secrets](#runbook-set-the-secrets).
3. **Google:** add
   `https://nutrition-app-production-4e0504a0.up.railway.app/api/auth/google/callback`
   to the Web client's redirect URIs
   ([Register a new Google redirect URI](authentication.md#register-a-new-google-redirect-uri)).
4. **Plan:** push to (or reopen) the #40 pull request and read the plan
   comment. Expect the build to change to `DOCKERFILE`, Wait for CI on, the
   pre-deploy command, healthcheck, restart policy and the literal
   variables. Nothing destructive: if the plan marks anything destructive,
   stop and find out why. The domain shows no change when it already matches
   (see the FAQ).
5. **Merge.** The apply runs. The merge's own deploy may already have started
   with the old settings (no Wait for CI yet); once the apply succeeds, run
   **Deploy Latest Commit** (`Cmd + K`) if the active deployment was not
   built from the `Dockerfile`.
6. **Check the deploy:** the pre-deploy log shows `Applying N migration(s)...`
   then one `Applied <name>` per migration, and the deployment becomes active
   after the healthcheck passes.
7. **Check the service** (the smoke test's checks, against the public URL):

   ```bash
   base=https://nutrition-app-production-4e0504a0.up.railway.app
   curl -si "$base/api/health"            # 200 {"status":"ok",...}
   curl -si "$base/" | head -n 1          # 200, the SPA
   curl -si "$base/patients" | head -n 1  # 200, the SPA (deep link)
   curl -si "$base/api/does-not-exist"    # 404 JSON, code NOT_FOUND
   curl -si "$base/api/clinic/patients"   # 401: no session
   curl -si -X POST -H "Origin: $base" "$base/api/auth/sign-out"                # 204
   curl -si -X POST -H 'Origin: https://evil.example' "$base/api/auth/sign-out" # 403
   ```

   The two `POST`s prove `Origin` crosses Railway's edge and `CsrfGuard` sees
   it. Then sign in with Google in a browser and create a clinic: the
   onboarding is a `POST` from the real browser (with `Sec-Fetch-Site`).

8. **Check the logs:** no request bodies, emails, patient data or variable
   values; Nest's startup lines and route map only. The HTTP log stream shows
   paths and status codes, which carry no patient data (ids are uuids).
9. **Database follow-ups (#38):** run [check-app-role.sql](#runbook-check-the-app-role)
   now that the schema exists, and [test a restore](#runbook-test-a-restore).
10. **Wait for CI:** confirm the next merge goes through `WAITING` before
    deploying, and that a commit whose CI fails is `SKIPPED` (watch the next
    red run on `main`, if one happens; never break `main` on purpose).
11. **Cleanup job (#43):** after 03:00 UTC, look for the `AuthCleanupJob`
    line ([Scheduled jobs](#scheduled-jobs)).

### Service record

Names and dates only.

- **Project and service created: before 2026-11-05**, connected to the
  repository, region `us-east4-eqdc4a` (Virginia), one replica. Railway named
  the project `charming-cooperation`; it is now `nutrition-app`, as in the
  file.
- **Railway domain generated: 2026-11-12**,
  `nutrition-app-production-4e0504a0.up.railway.app`, port 3000, in the
  dashboard (see the FAQ). Railway renamed the project `nutrition-app` the
  same week.
- **`.railway/railway.ts` applied: 2026-11-13**, by the `Railway config`
  workflow on the merge of #70.
- **`RAILWAY_TOKEN` created: 2026-11-12** (project token, `production`); the
  first plan on #70 passed the same day.
- **Secrets set: 2026-11-13**, by hand in the dashboard before the apply
  (runbook: set the secrets). Confirmed working: the first migration ran
  with the owner role that day and `GET /api/health` reports
  `database: up`.
- **Google redirect URI for the Railway domain: registered** (runbook step 3,
  before the first deploy). `GET /api/auth/google` answers 302 to
  accounts.google.com with the Railway callback as `redirect_uri` (checked
  2026-11-21); the full sign-in flow is exercised at go-live (#45).
- **First successful deploy and first migration: 2026-11-13**, on the merge
  of #70 (the first deploy whose pre-deploy command was `node migrate.js`).
  The deploy logs of 2026-11-18 and 2026-11-21 read
  `No pending migrations (2 applied).`
- **Checks of step 7–8: done 2026-11-21.** `GET /api/health` → 200
  `{"status":"ok","database":"up"}`; `/` and `/patients` → 200 `text/html`;
  unknown `/api/*` → 404 JSON (`code: NOT_FOUND`); `/api/clinic/patients`
  without a session → 401; `POST /api/auth/sign-out` with the app's `Origin`
  → 204, with another origin → 403 (`CsrfGuard` sees `Origin` through the
  edge); HSTS on every response and HTTP → HTTPS 301 at the edge (#71). The
  logs of the 2026-11-18 and 2026-11-21 deployments show only Nest startup
  lines, the route map, migration counts, the cleanup job's counts and HTTP
  method/path/status — no request bodies, no patient data, no variable
  values.
- **Wait for CI: confirmed on autodeploys.** On 2026-11-21 the deployment was
  created at 01:09:48Z and the container started at 01:12:36Z, after the CI
  run on the commit finished at 01:11:43Z. **Deploy Latest Commit:** not used
  yet; whether a manual deploy waits for CI stays open (Railway's docs do
  not say).
- **First schema change after go-live: 2026-11-27.** The merge of #112
  added migration `0002` (`patient_notes`) and its pre-deploy applied it
  with no manual step; on 2026-12-04 the production database lists the
  table, and the deploy of #115 (2026-12-01) is the live one.

## Domain and HTTPS

**Status (#41): HTTPS and HSTS are done on Railway's domain; the custom
domain is postponed.** On 2026-11-13 the owner chose to keep serving from
`nutrition-app-production-4e0504a0.up.railway.app` for now. #41 stays open
until [Runbook: add the custom domain](#runbook-add-the-custom-domain) has
been followed.

### What is set up

- **Origin:** `https://nutrition-app-production-4e0504a0.up.railway.app`,
  declared in [`.railway/railway.ts`](../.railway/railway.ts) as the service
  domain and as `APP_ORIGIN`. It is what the session cookie, `CsrfGuard`,
  email links and the Google callback rely on.
- **Certificate:** issued and renewed by Railway's edge; TLS ends there and
  the edge talks plain HTTP to the container.
- **HTTP to HTTPS:** Railway's edge answers every `http://` request with
  `301` to the same `https://` URL. Nothing in the app does it.
- **HSTS:** the app sends `Strict-Transport-Security: max-age=31536000` on
  every response, API and web app alike
  (`apps/api/src/common/http/strict-transport-security.ts`, mounted first in
  `main.ts`), only when `APP_ORIGIN` is `https://`. With an `http://` origin
  (local development, the image smoke test) the header is not sent.
- **Cookies:** in production the session cookie is `__Host-session` and
  the Google flow cookie `__Host-google-flow`, both `Secure; HttpOnly;
SameSite=Lax; Path=/`, with no `Domain` (see
  [docs/authentication.md](authentication.md)). The `__Host-` prefix makes
  the browser drop them on anything but HTTPS.

### Decisions

- **The app sends HSTS, not Railway's edge.** Checked on 2026-11-13 against
  the live service: the edge (`server: railway-hikari`) adds no
  `Strict-Transport-Security`, and Railway documents no setting for it. The
  app is the only sender, so the header is never sent twice. If a proxy that
  can add HSTS (for example Cloudflare's proxied mode) is ever put in front,
  turn one of them off.
- **A hand-written middleware, not Helmet.** One header was needed. Helmet's
  defaults also set a Content-Security-Policy and other headers that need
  their own review against the SPA (inline styles, Google's button); that is
  a separate decision (see [Open questions and debt](#open-questions-and-debt)).
- **`max-age=31536000` without `includeSubDomains` or `preload`.** One year
  is OWASP's recommended value, and the service has only ever been reachable
  over HTTPS, so there is no need to ramp it up. `includeSubDomains` would add
  nothing on Railway's host, and on a custom domain it could force HTTPS onto
  hosts this app does not serve; the `__Host-` cookies already stop sibling
  subdomains from planting cookies. `preload` takes months to undo and needs
  the apex domain; reconsider it only after a custom apex domain exists.
- **Browsers ignore HSTS over plain HTTP** (RFC 6797), so sending it on
  the container's HTTP hop is harmless; only the HTTPS response through the
  edge counts.

Sources, checked on 2026-11-13:
[OWASP HTTP Strict Transport Security cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Strict_Transport_Security_Cheat_Sheet.html),
[RFC 6797](https://www.rfc-editor.org/rfc/rfc6797),
[Railway domains](https://docs.railway.com/networking/domains/working-with-domains),
[Railway SSL troubleshooting](https://docs.railway.com/networking/troubleshooting/ssl),
the `railway` SDK 3.16.0 types (`customDomains`).

### Runbook: check HTTPS

```bash
base=https://nutrition-app-production-4e0504a0.up.railway.app
curl -sI "http://${base#https://}/" | head -n 2   # 301, location: https://...
curl -sI "$base/" | grep -i strict-transport       # max-age=31536000
curl -sI "$base/api/health" | grep -i strict-transport
```

Then sign in in a browser and check the cookie in the developer tools
(Application → Cookies): `__Host-session`, `Secure`, `HttpOnly`,
`SameSite=Lax`, `Path=/`, no domain.

### Runbook: add the custom domain

For when a domain is chosen. Every step is a pull request or a DNS change;
nothing is changed in the Railway dashboard (CLAUDE.md §6).

1. **Choose the name.** Prefer a subdomain (`app.<domain>`): a plain CNAME
   works with any DNS provider. An apex domain needs CNAME flattening or an
   ALIAS record, which Railway supports but not every provider offers. Record
   the domain and its DNS provider in [docs/architecture.md](architecture.md)
   and in this section.
2. **Declare it** in `.railway/railway.ts`, under `networking.customDomains`
   with `{ port: 3000 }` (the SDK's `domains` shorthand defaults to 8080,
   which is wrong here). Keep `APP_ORIGIN` on the Railway domain in this pull
   request. Merge after reading the plan.
3. **DNS:** Railway shows two records for the domain (service → Settings →
   Networking, or `railway domain`): a `CNAME` to a `*.up.railway.app`
   target and a `TXT` that proves ownership. Both are required. If the DNS is
   on Cloudflare, use **DNS only** (grey cloud) so Railway's edge issues the
   certificate and Cloudflare adds no HSTS of its own.
4. **Wait for the certificate:** the domain shows as verified, and
   `curl -sI https://<domain>/api/health` answers 200 with a valid
   certificate.
5. **Google:** add `https://<domain>/api/auth/google/callback` to the Web
   client's redirect URIs and the domain to the authorized domains
   ([Register a new Google redirect URI](authentication.md#register-a-new-google-redirect-uri)).
   Keep the Railway callback until step 7.
6. **Switch the origin:** a pull request sets `APP_ORIGIN` to
   `https://<domain>` in `.railway/railway.ts` and updates the docs. After
   the deploy, everyone has to sign in again: the session cookie is
   host-only, so the old host's cookie does not reach the new one.
7. **Check** with [Runbook: check HTTPS](#runbook-check-https) against the
   new domain, sign in with Google, then remove the Railway callback from
   Google.
8. **The Railway domain stays reachable** (see the FAQ). Decide then whether
   to remove it from `serviceDomains`.

## Email delivery

**Status (#42): the Resend sandbox is live — production sends through
Resend's shared test domain, which delivers only to the Resend account
owner's inbox. Emailing any real user waits for a verified domain**
(chosen with #41). The provider and the in-app design were decided in
[docs/authentication.md](authentication.md#email-15) (nodemailer over SMTP,
same code in every environment, Mailpit locally).

### What is set up

- **Transport:** Resend over SMTP
  (`smtps://resend:<API key>@smtp.resend.com:2465`). Development keeps
  using Mailpit; switching providers is a configuration change
  (`SMTP_URL`, `MAIL_FROM`), never code.
- **`SMTP_URL` is a secret:** `preserve()` in `.railway/railway.ts`, set
  by hand in Railway on 2026-11-21
  ([Runbook: set the secrets](#runbook-set-the-secrets)). The API key
  also lives in the owner's password manager.
- **`MAIL_FROM` = `Mi consulta <onboarding@resend.dev>`**, a literal in
  the file: Resend's shared test address, no DNS setup needed.
- **The sandbox restriction is by design:** Resend accepts sends from
  `onboarding@resend.dev` only to the email address of the Resend
  account; any other recipient is rejected with a 403, which the app
  reports as `MailDeliveryError` carrying the template name only. Links
  in the emails are built from `APP_ORIGIN` (the Railway domain until
  #41), so verification and reset links work from the owner's inbox.
- **Production is Google-only until a domain exists** (owner,
  2026-11-21): `EMAIL_AUTH_ENABLED=false`, so sign-up, email
  verification and password reset answer `403 EMAIL_AUTH_DISABLED` and
  the web (via `GET /api/auth/config`) renders only the Google button.
  Sign-in with an existing password is not gated. Details:
  [docs/authentication.md](authentication.md#disabling-email-auth-google-only).

### Decisions

- **Sandbox before domain** (owner, 2026-11-21): validate the whole path
  (app → SMTP → Resend → inbox → links → verify/reset) before choosing or
  buying a domain, and do the #41/#42 DNS work together later. Rejected:
  buying a domain first — there are no real users yet, and the sandbox
  covers every check that does not need a second inbox.
- **`MAIL_FROM` stays a literal, `SMTP_URL` a secret:** the sender
  address is not sensitive and must be reviewed in pull requests; the API
  key must not be.
- **Port 2465, not 465 or 587** (checked 2026-11-21): Railway blocks
  outbound SMTP on the standard ports (25, 465, 587) on Hobby plans to
  fight spam, at the platform network level — no app, DNS or Resend
  change gets past it, and the symptom is a ~2-minute connect timeout
  before `MailDeliveryError`. Resend also listens on `2465` (implicit
  TLS, what we use) and `2587` (STARTTLS) for exactly this situation,
  and Railway leaves those open. Rejected: upgrading Railway to Pro just
  for SMTP, and moving to Resend's HTTP API (port 443) — a code change
  in `apps/api/src/mail/`, kept as the fallback if 2465 is ever blocked
  too.
- No SPF/DKIM/DMARC records of ours exist in this phase: Resend
  authenticates the shared `resend.dev` domain itself, so messages pass
  header checks at the destination. Our DNS records wait for our own
  domain.

### Runbook: send a test email in production

1. In the production app, sign up (or use "forgot password") with **the
   email address of the Resend account**.
2. The verification (or reset) email must arrive in that inbox. Check
   that its links point to
   `https://nutrition-app-production-4e0504a0.up.railway.app`, then
   complete the flow (verify → sign in; or reset → sign in).
3. A send to any other address fails on purpose (Resend answers 403); the
   logs show only the template and the error class, never the recipient
   ([Email (#15)](authentication.md#email-15)).

### Runbook: switch to our own domain (finishes #42)

1. Choose the domain together with #41 (a subdomain such as
   `mail.<domain>` keeps the apex free; each record is then a plain
   CNAME/TXT).
2. In Resend: **Domains → Add domain**, copy the records it shows (SPF
   `TXT`, DKIM `CNAME`s, and the return-path record if offered) and add
   them at the DNS provider. Add a `DMARC` `TXT` record at
   `_dmarc.<domain>` starting at `p=none` with a report address; plan the
   move to `quarantine` once reports are clean.
3. Wait until Resend shows the domain as verified.
4. Pull request: change `MAIL_FROM` to an address on the verified domain
   **and `EMAIL_AUTH_ENABLED` to `'true'`** in `.railway/railway.ts`;
   read the plan, merge, let it apply and deploy. Set nothing by hand
   first — both are literals, not `preserve()`.
5. Acceptance (#42): sign up in production with a **Gmail** and an
   **Outlook** address; both emails land in the inbox (not spam) and
   their headers show SPF, DKIM and DMARC `pass`. Then close #42.
6. Update this section and the [Variables](#variables) table in the same
   pull request.

### Runbook: rotate the Resend API key

1. In Resend, create a new API key.
2. In Railway → service `nutrition-app` → **Variables**, update
   `SMTP_URL` with the new key and deploy from the banner — per
   [Runbook: set the secrets](#runbook-set-the-secrets); a variable edit
   makes an open IaC plan stale, so do it before planning a `.railway/`
   pull request or plan again after.
3. Delete the old key and update the password manager. No outage: the app
   reads the variable at boot, and the key is only used for new sends.

### FAQ

**Only the Resend account owner receives emails in production.** Expected
in the sandbox phase: `MAIL_FROM` is `onboarding@resend.dev` and Resend
rejects every other recipient (403), so sign-up and password-reset flows
only complete end to end with the owner's address. Everything else about
the flows (templates, links, rate limits) is exercised with that inbox.
Real recipients wait for a verified domain (runbook above).

**A test email to any other address fails with a 403 / `EAUTH`.** Resend's
restriction on the shared test domain, not a bug and not a credential
problem. The app logs `Could not send the "<template>" email` with the
error class only.

**Emails fail with `MailDeliveryError` after ~2 minutes, from
production only.** Railway is dropping the outbound SMTP connection: the
standard ports (25/465/587) are blocked on Hobby plans and the connect
times out. We send through port `2465`
([Decisions](#decisions)); if even that starts failing, the fallback is
Resend's HTTP API (port 443, never blocked), which needs a new transport
in `apps/api/src/mail/`.

**Do emails pass SPF/DKIM/DMARC checks in the sandbox?** Yes: Resend
publishes those records for `resend.dev` itself. Our own records only
exist once a domain is verified (runbook above).

Sources, checked on 2026-11-21:
[Resend docs — MCP server and API](https://resend.com/docs/mcp-server),
[Resend guides](https://resend.com/docs) (test-domain restriction,
domain verification and DNS records).

## Scheduled jobs

One job, `AuthCleanupJob` (`apps/api/src/auth/cleanup/auth-cleanup.job.ts`).
It runs inside the API process every day at 03:00 UTC and physically deletes:

- `sessions` where `expires_at <= now` or `last_used_at <= now - 7 days`, the
  exact opposite of the active-session lookup;
- `auth_tokens` that expired or were used.

A session is otherwise deleted only when its token comes back, so rows of a
cleared browser or a lost device would stay forever. They are auth data, not
clinical records, so physical deletion is correct (see
[Auth data and soft delete](authentication.md#auth-data-and-soft-delete)).

Why in-process with `@nestjs/schedule`:

- The container is always on, so the job needs no new service, variables or
  deployment settings, and it ships and rolls back with the code.
- Rejected: a Railway cron. It is a setting on a service that runs the start
  command on the schedule and expects the process to exit, so it cannot live
  on the API service. It would need a second service, a second entry point
  and a copy of `DATABASE_URL`.
- The delete is idempotent. A run missed during a deploy or restart is caught
  up by the next one, and a duplicate run on several replicas deletes nothing
  more. There is no distributed lock because none is needed.

What this design requires of the service:

- **Serverless (App Sleeping) must stay off.** A sleeping service wakes only
  on inbound traffic; Railway documents no timer that wakes it, so the job
  would not fire. #40 must keep it off in `.railway/railway.ts`.

Operating it:

- **Check that it ran:** look for a line from `AuthCleanupJob` in the Railway
  logs, `Deleted <n> sessions and <m> one-time tokens`, once a day after 03:00
  UTC. It logs only those counts, also when both are 0, so the line itself
  proves the job ran.
- **If it fails:** the line is `Could not clean up auth data (<error name>)`.
  Nothing else is logged, on purpose: `@nestjs/schedule` logs whatever a job
  throws, and a query error carries its SQL and parameters, so the job catches
  every error itself. Expired rows are unusable, so a failure is not urgent;
  the next run retries. If it repeats, check the database connection and that
  the application role can `DELETE` on both tables (#38).
- **Run it now or change the time:** there is no manual trigger. Change the
  `@Cron` expression in a pull request.

**Status: running in production since the first deploy (2026-11-13); #43 is
closed.** The `AuthCleanupJob` log line (`Deleted <n> sessions and <m>
one-time tokens`) is present in the 2026-11-18 and 2026-11-21 deployment
logs, counts only ([Service record](#service-record)).

## Go-live

**Status (#45): every check that can run without a verified email domain
passed in production on 2026-11-21, with test accounts that were deleted
afterwards.** Until a domain is verified, production runs **Google-only**:
`EMAIL_AUTH_ENABLED=false` hides the email/password forms and rejects
sign-up and password reset with `403 EMAIL_AUTH_DISABLED`. The live
checklist and the remaining items stay on the issue.

### Verified in production (2026-11-21)

- **End-to-end with test accounts:** sign-in with email + password →
  create patient → read patient → register a consultation → sign out (the
  session is revoked: further calls answer 401). The verification-link
  mechanic also passes: `POST /api/auth/verify-email` with an emailed token
  answers the verified user and starts a session.
- **Email delivery:** the password-reset email reached the Resend account
  owner's Gmail with SPF, DKIM and DMARC `pass`. Delivery to any inbox
  (the Gmail + Outlook acceptance) waits for a verified domain (#42).
- **Google sign-in** works in production (the owner's account was created
  through it; the callback is registered).
- **Clinic isolation:** a second clinic's session gets **404** for the
  first clinic's patient by id — for `GET` and `PATCH` alike; a foreign
  record behaves exactly like a missing one.
- **Session cookie:** `__Host-session` with `Path=/; HttpOnly; Secure;
SameSite=Lax` (observed in `Set-Cookie`).
- **Cross-origin writes:** a `POST` with a foreign `Origin` answers **403**
  (`CsrfGuard` sees `Origin` through Railway's edge).
- **Rate limiting per client IP:** 20 failed sign-ins per IP per 15
  minutes; past that the API answers **429** while `GET /api/health` stays
  **200** — throttling one IP never blocks the app.
- **Response hygiene:** patient payloads expose only
  `id, firstName, lastName, birthDate, sex, phone, address, createdAt,
updatedAt` — never `clinicId` or `deletedAt`.
- **Logs:** no request bodies, recipients, patient data or variable values
  in the app or HTTP logs (reviewed 2026-11-21, #40).
- **Compromised passwords** are rejected on sign-up and reset (#98).
- **Database hygiene:** after the test cleanup, production holds only the
  owner's real account and clinic (`users=1, clinics=1, patients=0`) — no
  seed or fictional data.
- **Restore tested:** a branch restored from a past point in time (#38).
- **Google-only go-live:** with the Resend sandbox unable to reach real
  users, `EMAIL_AUTH_ENABLED=false` was deployed on 2026-11-22: the login
  page shows only «Continuar con Google», sign-up and password reset
  answer `403 EMAIL_AUTH_DISABLED`, and sign-in with the existing
  password still works.

### Remaining before the first real user

- Verify an email domain and pass #42's acceptance: delivery to a Gmail
  and an Outlook address with passing headers. The same pull request
  flips `EMAIL_AUTH_ENABLED` back to `'true'`
  ([runbook](#runbook-switch-to-our-own-domain-finishes-42)) and
  re-enables the email/password forms.
- Decide the custom domain (#41) and the open debts in
  [Open questions and debt](#open-questions-and-debt) (restore window,
  owner password rotation).

## Variables

Names only. A new variable gets a row here in the same pull request.
"Railway" means the value lives in Railway variables, with secrets also kept
in a password manager; non-secret Railway values are literals in
`.railway/railway.ts` ("IaC"), secrets are `preserve()` there. `SMTP_URL`
is a `preserve()` secret and `MAIL_FROM` a literal (the Resend test
address), and `APP_ORIGIN` is the Railway domain (#41). The pre-deploy
command sees the same variables as the app, except that the app's `CMD`
removes `DATABASE_MIGRATION_URL`
([Railway service](#railway-service)).

| Variable                 | Purpose                                                                | Used by    | Managed in            |
| ------------------------ | ---------------------------------------------------------------------- | ---------- | --------------------- |
| `NODE_ENV`               | `production`; turns on required variables                              | App        | `Dockerfile`          |
| `WEB_DIST_DIR`           | Path of the built web app                                              | App        | `Dockerfile`          |
| `PORT`                   | Port the API listens on: 3000                                          | App        | `Dockerfile`, IaC     |
| `DATABASE_URL`           | Pooled connection, `nutri_app`; `verify-full`                          | App        | Railway (secret)      |
| `DATABASE_MIGRATION_URL` | Direct connection, owner role; `verify-full`                           | Pre-deploy | Railway (secret)      |
| `RAILWAY_TOKEN`          | Project token; applies `.railway/railway.ts`                           | GitHub     | GitHub secret         |
| `SMTP_URL`               | SMTP server with credentials                                           | App        | Railway (secret)      |
| `MAIL_FROM`              | Sender of every email; Resend test address until #42 verifies a domain | App        | Railway (IaC literal) |
| `EMAIL_AUTH_ENABLED`     | `'false'`: Google-only go-live until #42 verifies a domain             | App        | Railway (IaC literal) |
| `APP_ORIGIN`             | Public origin; builds email links, checked by CSRF                     | App        | Railway               |
| `CLIENT_IP_SOURCE`       | `x-real-ip` on Railway; client IP for rate limiting                    | App        | Railway               |
| `GOOGLE_CLIENT_ID`       | OAuth client for Google sign-in                                        | App        | Railway               |
| `GOOGLE_CLIENT_SECRET`   | Its secret                                                             | App        | Railway (secret)      |

## Runbooks

### Deploy

Merge to `main`. Nothing else: CI runs on the push, and Railway deploys when
it passes. Confirm in the Railway deployment history that the new version is
active, then check `GET /api/health`.

### Deploy manually when "Wait for CI" is stuck

A deploy is `WAITING` until every workflow on the commit finishes, and
`SKIPPED` if one fails, if they have not finished after two hours, or if one
was cancelled and none succeeded.

1. Find out why first. If CI failed, fix it with a new pull request; do not
   deploy around it.
2. If CI passed or was only cancelled, open the Railway Command Palette
   (`Cmd + K`) and run **Deploy Latest Commit**. It deploys the latest commit
   of `main`. Railway's docs do not say whether it waits for CI, so watch the
   result and write it in [Service record](#service-record) the first time.
3. If the deploy is not in the history at all, click **Show Skipped**: a
   skipped deploy says why.

### Roll back

Use Railway's rollback on the previous successful deployment: it restores the
image and the variables. Deployments older than the plan's retention cannot
be restored.

**Migrations are forward-only: a rollback does not undo them.** The old
version runs against the new schema. That is safe only if every migration
stays compatible with the version before it, so remove or rename columns in
two releases (stop using it, then drop it). If a migration itself is wrong,
fix forward with a new migration.

### Restore the database

Draft until it has been used once. Act fast: the restore window is **6
hours** on the Free plan ([Database (Neon)](#database-neon)); after that,
the past is gone.

1. Try to avoid restoring production: within the history window, create a
   branch at the point in time and read from it to confirm the right moment
   ([Runbook: test a restore](#runbook-test-a-restore) has the steps).
2. If production must go back, use Neon's instant restore: select the
   `production` branch, **Backup & Restore → Restore from history**, pick the
   time, **Next**, review, **Restore**. It **discards
   every change after that point in all databases on the branch**, and keeps
   the prior state in a backup branch `{branch_name}_old_{head_timestamp}`,
   which is how a restore is undone.
3. Connections drop for a few seconds and the connection details do not
   change, so the app reconnects by itself. Check `GET /api/health`.

### Rotate credentials

Draft until #42 is done and each part has been used once. Never paste a
value in an issue, a pull request or a chat.

- **Neon, `nutri_app`:** it was created with SQL, so change its password with
  SQL too (Neon does not document the Console's reset for such roles).
  Generate a password and copy it as in step 3 of
  [Runbook: set up the project](#runbook-set-up-the-project), save it in the
  password manager, then run, as the owner over the direct host:

  ```bash
  APP_PASSWORD="$(pbpaste)" docker run --rm -it -e APP_PASSWORD \
    -v "$PWD/scripts/neon:/sql:ro" postgres:18-alpine \
    psql "host=<endpoint>.<region>.aws.neon.tech dbname=nutri user=<owner> sslmode=verify-full sslrootcert=system" \
    -f /sql/rotate-app-password.sql
  ```

  Then update `DATABASE_URL` in Railway and deploy. Connections already open
  keep working; new ones fail until the deploy, so expect a short outage.

- **Neon, owner role:** reset its password in the Neon Console (Roles →
  Reset password), then update `DATABASE_MIGRATION_URL` in Railway. Only the
  next deploy's migrations use it, so there is no outage.
- **SMTP:** create a new Resend API key, update `SMTP_URL` in Railway and
  deploy, confirm an email arrives, then delete the old key. There is no
  outage in this order.

Update the password manager in both cases.

## FAQ / gotchas

**Why two connection strings?** Neon's pooled host runs PgBouncer in
transaction mode: the app gets many cheap connections, but session features
do not work (`SET`, `LISTEN`/`NOTIFY`, SQL-level `PREPARE`, session advisory
locks). Migrations need a direct connection. Protocol-level prepared
statements from the driver work over the pooler.

**Why no `railway.toml`?** Railway deprecated it: new services cannot use it
and existing files stop being read on 2026-12-01.

**Does a merge apply `.railway/railway.ts`?** Not by itself: Railway does
not read `.railway/` during deploys. The `Railway config` workflow applies it
when a pull request that touches `.railway/` is merged
([How the file is applied](#how-the-file-is-applied)).

**The `Railway config` apply failed after a merge.** Usually the environment
changed after the plan (someone edited the dashboard or a variable). Nothing
was applied. Open a new pull request that touches `.railway/` to plan again.

**Why is a secret `preserve()` instead of written in the file?** The
repository is public. `preserve()` tells the apply to keep whatever value
Railway has, so the value is set once by hand and never leaves Railway and
the password manager.

**Does the `Railway config` workflow block a deploy?** No. Wait for CI looks
at workflows on the deployed commit (the push to `main`); `Railway config`
runs on `pull_request` events only.

**Why was the Railway domain generated in the dashboard?** Railway names
`*.up.railway.app` domains itself (`<service>-<environment>-<suffix>`). A
name declared in `.railway/railway.ts` that does not exist yet is ignored by
the plan: on 2026-11-12, `nutrition-app-production.up.railway.app` produced no
change at all. So the domain was generated once (service → **Settings →
Networking → Generate Domain**, port 3000, or `railway domain --port 3000`),
and the file declares the generated name with its port, which `APP_ORIGIN`
and the Google redirect URI use. #41 adds the custom domain.

**Is the `*.up.railway.app` domain still reachable after the custom domain
is added?** Yes, as long as it stays in `serviceDomains`; Railway has no
redirect from one domain to another. That is acceptable: it serves the same
app over HTTPS with HSTS, but `CsrfGuard` rejects writes whose `Origin` is not
`APP_ORIGIN`, and Google redirects only to registered callbacks, so nobody can
sign in or change anything there. Removing it from the file removes the
domain (check the plan says so).

**Why is there no `Strict-Transport-Security` in local development?** The
app sends it only when `APP_ORIGIN` is `https://`. To see it locally, start
the built API with `APP_ORIGIN=https://app.example.com`.

**Does CI have to run on `push`?** Yes. Wait for CI needs a workflow with an
`on: push` trigger for the deployed branch, and it watches workflows as a
whole, not individual jobs. `ci.yml` has one.

**Two quick merges: is a deploy lost?** CI uses `cancel-in-progress`, so the
first run can be cancelled and its deploy skipped. That is fine: the second
commit contains the first, and its pre-deploy command runs every pending
migration.

**What does the pre-deploy command see?** The service's variables and the
image, in a separate container with no volumes. It is not retried on failure.

**Does the API boot with only the database variables?** No. In production it
refuses to start without `SMTP_URL`, `MAIL_FROM`, `APP_ORIGIN`,
`CLIENT_IP_SOURCE`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
(`apps/api/src/config/app-config.ts`). `.railway/railway.ts` provides them
all: the Railway domain as `APP_ORIGIN` (#41), a `preserve()` secret for
`SMTP_URL` and the Resend test address as `MAIL_FROM` (#42, sandbox)
([Railway service](#railway-service)).

**Sign-up or password-reset emails fail / only the owner receives them.**
Expected in the sandbox phase: `MAIL_FROM` is `onboarding@resend.dev` and
Resend rejects every other recipient (403, logged as
`Could not process a sign-up request (EAUTH)` or similar). Sign in with
Google meanwhile, or test the flows with the Resend account owner's
address ([Runbook: send a test email in production](#runbook-send-a-test-email-in-production)).

**Google sign-in answers `redirect_uri_mismatch`.** The client at Google does
not list `${APP_ORIGIN}/api/auth/google/callback` exactly. Add it, and change it
together with the domain. See
[Register a new Google redirect URI](authentication.md#register-a-new-google-redirect-uri).

**Every sign-in or save answers 403, but pages load.** `APP_ORIGIN` does not
match the address in the browser: `CsrfGuard` logs `Rejected POST <route>`
for each one. Set it to the exact public origin (scheme, host and port), and
change it together with the domain. See
[CSRF](authentication.md#csrf-13).

**Do we need an index on `expires_at` for the cleanup job?** No. It scans
`sessions` and `auth_tokens` once a day, and both tables stay small because
of it. Add an index, in a new migration, only if the query shows up as slow.

**Does the job read clinical data or need `clinicId`?** No. Sessions and
one-time tokens are not clinic-scoped, so the job crosses clinics by design
and touches only those two tables.

**Which clock does the job use?** The API's (`CLOCK`), not the database's
`now()`, like the session lookup, so both always agree on what is expired.

**Does the job keep Neon awake?** No. If the compute has scaled to zero, the
job wakes it once a day for one short query.

**The app logs `permission denied for table <name>` after a deploy.** The
table was created by a role other than the owner, so the default privileges
did not apply. Run `check-app-role.sql` to list every such table, grant on
them as the owner (`GRANT SELECT, INSERT, UPDATE, DELETE ON <table> TO
nutri_app;`), and make sure migrations run with `DATABASE_MIGRATION_URL`.

**Why not run the role script in the Neon SQL Editor?** The editor keeps a
history of what was run, and the script contains a password. psql in a
throwaway container reads it from an environment variable filled from the
clipboard, so it is never displayed or stored.

**Why does the app role not get `CREATE` on `public` explicitly revoked?**
Since Postgres 15, `PUBLIC` has only `USAGE` on `public`, and roles created
with SQL on Neon get nothing more; `check-app-role.sql` proves it. Temporary
tables are the one default that had to be revoked (`REVOKE TEMPORARY ... FROM
PUBLIC`).

**Can a branch or a restore leak data?** A branch is a full copy of
production, patient data included, with the same roles and passwords. Create
one only for a restore check, read counts rather than rows, and let it
auto-delete.

**Does `node migrate.js` need the app's variables?** No. It reads only
`DATABASE_MIGRATION_URL`; the app's required production variables
(`SMTP_URL`, `APP_ORIGIN`...) are not checked, so a missing one fails the
app's start, not the migrations.

**Why not `drizzle-kit migrate` in the image?** drizzle-kit is a dev
dependency (it generates migrations), not in the pruned production install.
drizzle-orm's migrator is already a runtime dependency, applies the same
folder and records in the same table.

**Can two migration runs collide?** Railway runs the pre-deploy command once
per deploy. If two deploys overlapped, the second run would wait on the
first one's locks and then fail (for example `42P07`, the table already
exists) without applying anything; its deploy stops, and the next deploy
finds nothing pending. There is no advisory lock.

**Why does the smoke test use `DATABASE_URL` as `DATABASE_MIGRATION_URL`?**
In CI the Postgres service has one user, which owns the database. In
production they are two roles over two hosts.

**What if the folder or journal is missing from the image?** `migrate.js`
fails with `code: ENOENT` and the deploy stops. The smoke test would catch it
first, since its first run must migrate an empty database.

**Is the seed ever run on Neon?** Never. It refuses to run with
`NODE_ENV=production`, and the runbooks never call it.

**Rehearsing the role scripts locally.** Use a scratch database and a
non-superuser owner with `CREATEROLE`, never the dev database. In the
Docker Compose Postgres, connections over `localhost` inside the container
are trusted without a password (the image's `pg_hba.conf`), so test
passwords from another container through `host.docker.internal`.

## Open questions and debt

- **The Deployment epic is parked, not finished (owner, 2026-11-23).** The
  general operation is covered: the app is live, migrations run from the
  image, email works in Resend's sandbox and the go-live checks passed.
  #37 stays open with three tickets, all unblocked by the same decision —
  choosing and buying a custom domain:
  - **#41 (custom domain):** follow
    [Runbook: add the custom domain](#runbook-add-the-custom-domain).
    Deciding before the first real user avoids signing everyone out later.
  - **#42 (email DNS):** choose the mail subdomain together with #41,
    verify it in Resend, then the pull request in
    [Runbook: switch to our own domain](#runbook-switch-to-our-own-domain-finishes-42)
    flips `MAIL_FROM` and `EMAIL_AUTH_ENABLED` and runs the Gmail/Outlook
    acceptance.
  - **#45 (go-live checklist):** re-run the email-auth flows end to end with
    the verified domain and close the two debts below (restore window,
    owner password rotation).

  Resume the epic when the domain is chosen; until then other epics take
  priority. This entry is the record for picking the tickets back up.

- **The restore window is 6 hours (Neon Free).** For clinical data that is a
  short margin: a mistake noticed the next morning cannot be undone, and
  nothing else backs up the database. Decide before the first real user
  (#45): move to Launch (pay as you go) and raise the window to 7 days
  (history is billed per GB-month), or add a scheduled logical backup.
  Recorded on 2026-11-05, when the owner chose Free to start.
- **Rotate `neondb_owner`'s password before the first real user (#45).** It
  left the password manager during setup (2026-11-09). The database is still
  empty, so the owner chose to keep it for now. Follow
  [Rotate credentials](#rotate-credentials).

- **Temporary values until #41 and #42.** `APP_ORIGIN` is the Railway
  domain (its Google callback is registered too). Email runs on Resend's
  sandbox: `SMTP_URL` is a `preserve()` secret and `MAIL_FROM` is the
  shared test address `onboarding@resend.dev`, which delivers only to the
  Resend account owner. #41 adds the custom domain; #42 finishes when a
  domain is verified and Gmail/Outlook delivery passes SPF/DKIM/DMARC
  ([Runbook: switch to our own domain](#runbook-switch-to-our-own-domain-finishes-42)).
  Recorded on 2026-11-11 (#40), updated on 2026-11-21 (#42 sandbox).
- **The custom domain is postponed (#41).** The owner chose on 2026-11-13 to
  keep Railway's domain for now; HTTPS and HSTS already work on it.
  [Runbook: add the custom domain](#runbook-add-the-custom-domain) is what
  remains. Decide before the first real user (#45), since changing the
  origin later signs everyone out.
- **No Content-Security-Policy or other security headers yet.** Only HSTS
  is sent. A CSP (and `X-Content-Type-Options`, `Referrer-Policy`, frame
  protection) needs its own review against the SPA; recorded on 2026-11-13
  (#41).
- **CSRF behind Railway's edge is unverified until the first deploy.** OWASP
  warns that proxies can strip `Origin` or `Sec-*` headers, which would turn
  every write into a 403. Step 7 of
  [Runbook: first deploy](#runbook-first-deploy) checks it.
- **The owner role's string is still a service variable.** The app process
  no longer has it (`env -u` in the image's `CMD`), but anyone with access to
  the Railway project can read it, as with every other variable. Railway has
  no variables scoped to the pre-deploy command. Accepted on 2026-11-11.

Known technical debt that affects production
([docs/architecture.md](architecture.md#known-technical-debt)):

- [Rate-limit counters in memory](architecture.md#rate-limit-counters-in-memory):
  blocks running more than one replica.
- [Compromised password blocklist](architecture.md#compromised-password-blocklist):
  required before the first production sign-up (#45).
- [PGlite shipped in the production image](architecture.md#pglite-shipped-in-the-production-image).
