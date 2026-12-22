# Getting started

Use this guide on a local development machine with demo data. For an existing shared database follow [deployment](deployment.md).

## First start

Install Node.js 22.12 or later and npm. Start Docker with Compose v2 and allow at least 8 GB of available memory. Confirm that `docker compose up --help` lists both `--wait` and `--wait-timeout`. In the repository root run

```sh
node --version
docker compose version
docker info
npm start
```

On macOS or Linux with nvm, run `nvm install 22` and `nvm use 22` if the version is too old. Node 20.10 cannot run this stack.

The launcher creates `.env` from [.env.example](../.env.example) only when missing. It runs `npm ci` on first install or after a dependency fingerprint change. Compose starts the seven services listed in [operations](operations.md). The launcher generates Prisma Client, deploys migrations, checks whether to seed, waits for Keycloak and pulls missing models. It builds the API, waits for readiness, then starts Vite. A first run can take several minutes.

Open the printed URL. Defaults are [web](http://localhost:5173), [API documentation](http://localhost:3000/api/docs) and [Keycloak](http://localhost:8080). Keep the terminal open.

## Demo accounts

| Username | Password | Application role |
| --- | --- | --- |
| admin | `Admin123!` | Administrator |
| auditor | `Auditor123!` | Audit Manager |
| reviewer | `Reviewer123!` | Reviewer |
| owner | `Owner123!` | Evidence Owner |

These credentials belong to the imported `aem` realm. The Keycloak administration console uses separate credentials. The seeder also creates a Viewer role. See [identity and access](keycloak.md).

## First review

1. Sign in as `owner`. Upload a small text file under **Documents** and wait for **Ready**. Use a real upload to test downloads. Seed files contain sample text and metadata.
2. Create draft evidence, map a control, attach the file and submit.
3. Sign in as `reviewer`. Open the submitted version and approve it or reject it with a comment.
4. Search for a phrase in the file. Try a phrase that has no matches, then clear the field. Page one of the visible text should return immediately.
5. Sign in as `admin` and open **Operations**. An empty installation can show **No license installed.**

## Migrations and demo data

| Command | Result |
| --- | --- |
| `npm start` | Apply pending migrations and seed if there are no organizations, then start the app |
| `npm start -- --seed` | Run the demo seed even if an organization exists, then start the app |
| `npm start -- --db-only` | Start PostgreSQL and perform the default migration and seed checks, then exit |
| `npm start -- --db-only --seed` | Start PostgreSQL, migrate and run the demo seed, then exit |
| `npm start -- --skip-models` | Skip Ollama downloads while retaining the rest of the startup sequence |
| `npm start -- --reinstall` | Force a fresh dependency install |
| `npm start -- --seed --kill-port` | Combine demo seeding with interactive port handling |

Database-only mode leaves PostgreSQL running. It does not stop any services already running. The launcher expects local PostgreSQL on port 5432, the database named by `POSTGRES_DB` and the public schema. Keep `DATABASE_URL` consistent with these settings.

[The seed](../apps/api/prisma/seed.ts) creates Demo Bank, sample ISO controls, example documents, evidence, audits, a request, a finding and remediation. A repeat run preserves existing users, role assignments and permission edits. It can add missing demo records. It will not restore removed role grants. A demo identity owned by another organization aborts the seed transaction. Migrations already deployed remain applied.

For **migrations only**, with dependencies installed, PostgreSQL running and `DATABASE_URL` exported in the shell, use

```sh
npm run db:generate
npm run db:migrate
```

This runs `prisma migrate deploy` against committed migrations. Use `npm run db:seed` only when intentionally adding demo records. Never reset a populated database to resolve a migration failure.

## Ports and troubleshooting

| Symptom | Action |
| --- | --- |
| Port 3000 occupied | The launcher checks 3001 through 3010 and updates the Vite proxy. A custom `API_PORT` must be free. |
| Port 5173 occupied | The launcher checks localhost and tries 4173. Both origins are allowed by the demo realm. Keep `WEB_ORIGIN=http://localhost:5173` in the local file. |
| Both web ports busy | Inspect the listeners. On macOS or Linux with `lsof`, use `npm start -- --kill-port`. Verify the displayed name and PID. Yes sends SIGTERM to one listener owned by your user. Enter leaves it running. |
| Compose fails or times out | Run `docker compose ps` and `docker compose logs --tail=80`. Check memory, disk space and the service ports in [operations](operations.md). |
| Login succeeds but API returns 401 | Compare the Keycloak subject with the active local profile. Check [identity troubleshooting](keycloak.md). |
| API readiness times out | Check the database and storage flags in `/api/v1/ready` on the selected API port. |
| Model downloads fail | Start with `--skip-models` for non-AI work. Restore the configured models before testing the assistant. |

## Development and tests

The launcher runs a compiled API. Restart after API edits. For watch mode, stop the launcher with Ctrl+C, leave infrastructure running and use `npm run dev:api` and `npm run dev:web` in separate terminals. Use the default ports or pass the same `API_PORT` to both processes.

Run checks against a disposable environment. Some API integration tests contact a running API and create records.

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

For browser tests use the default ports 3000 and 5173, a seeded database and a working realm. Start the stack in one terminal. In another run

```sh
npx playwright install chromium
npm run test:e2e
```

[Playwright](../apps/web/playwright.config.ts) expects the default URLs even if the launcher selected alternate ports. Check which API integration tests actually connected before recording a release result.

## Stop and restart

Press Ctrl+C to stop the web app and API. Run `npm start` to restart. Use `docker compose stop` to keep the existing containers, including local Keycloak state. `npm run infra:down` removes containers while retaining named volumes. Preserve identity changes first. Removing volumes destroys stored demo data.
