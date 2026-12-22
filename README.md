# AI Audit Evidence Manager

On-premise audit evidence management for banks and financial institutions.

Full documentation lives in [`docs/`](docs/README.md):

- [Getting started](docs/getting-started.md)
- [How the system works](docs/how-it-works.md)
- [User guide](docs/user-guide.md)
- [Keycloak](docs/keycloak.md)
- [Zeebe and workflows](docs/zeebe.md)
- [Operations](docs/operations.md)
- [API](docs/api.md)

## Start the entire app locally

Install Node.js 22.12+ with npm and Docker Compose v2 with support for `up --wait` and `--wait-timeout`. Start Docker and allow at least 8 GB of available memory. From the repository root run

```sh
npm start
```

Open the URL printed by the launcher. It uses [port 5173](http://localhost:5173) by default and [port 4173](http://localhost:4173) if 5173 is busy. The demo Keycloak client allows both origins. On a new demo installation sign in as `admin` with `Admin123!`. See [demo accounts](docs/getting-started.md) and [API documentation](http://localhost:3000/api/docs).

This starts a local demo with published service ports and development credentials. Use an isolated development machine. Keep the sample ports and local database settings. Never point the launcher at production data.

The [launcher](scripts/start-local.mjs) creates a missing `.env` from `.env.example`, installs locked dependencies, starts the seven Compose services, waits for Keycloak, applies migrations and seeds Demo Bank only if there are no organizations. It downloads missing Ollama models, builds and launches the API and runs the web app with Vite. First startup needs internet access and may download several GB. The default workflow engine is local even though Zeebe starts.

- Run `npm start -- --seed` to apply pending migrations and add missing Demo Bank records even if an organization exists. Existing users, permissions, role assignments and edited records are preserved. The seed runs in one transaction. A demo identity bound to a different organization cancels the seed.
- Run `npm start -- --db-only --seed` to start only PostgreSQL, apply migrations and seed without launching the app. Omit `--seed` to seed only on an empty installation. PostgreSQL stays running.
- Run `npm start` again after stopping. Existing settings, organizations and models are reused. Restart after editing API code.
- If port 3000 is busy, the launcher tries ports 3001 through 3010 and adjusts the web proxy for this run. Use the API URL printed at startup.
- To reclaim occupied web or API ports on macOS or Linux, run `npm start -- --kill-port` in a terminal with `lsof` installed. Check the process name and PID before answering yes. The launcher sends SIGTERM only to a single listener owned by your user. Press Enter to leave it running.
- Run `npm start -- --skip-models` to skip model downloads. The assistant needs both models.
- Run `npm start -- --reinstall` to reinstall dependencies from the lockfile.
- Press Ctrl+C to stop the API and web app. Run `npm run infra:down` to stop the containers and keep the data volumes.
- If startup fails, check `docker compose ps` and `docker compose logs --tail=80`. Check [readiness](http://localhost:3000/api/v1/ready) after the API starts.
