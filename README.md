# AI Audit Evidence Manager

Track which controls an audit covers, which files a reviewer saw and how each finding was resolved. The application includes an English and Persian web interface, a NestJS API and a local demo organization.

## Run the local demo

Use Node.js **22.12 or later**, npm and a running Docker engine with Compose v2 supporting `up --wait --wait-timeout`. Allow at least 8 GB of available memory. Use an isolated development machine. Compose publishes service ports and uses demo credentials.

From the repository root, run

```sh
npm start
```

Open the URL printed by the launcher, normally [localhost:5173](http://localhost:5173). For a new installation, sign in with `admin` and `Admin123!`. [Try an owner and reviewer walkthrough](docs/getting-started.md#first-review).

The [launcher](scripts/start-local.mjs) creates a missing `.env`, installs locked dependencies, starts seven infrastructure services, applies pending migrations and seeds an empty installation. It downloads missing Ollama models, builds the API and starts Vite. First startup requires network access and can download several GB.

| Task | Command |
| --- | --- |
| Start without downloading models | `npm start -- --skip-models` |
| Add demo data to an existing local database and start | `npm start -- --seed` |
| Start PostgreSQL, migrate and seed only | `npm start -- --db-only --seed` |
| Ask before stopping a conflicting web or API listener | `npm start -- --kill-port` |
| Reinstall dependencies from the lockfile | `npm start -- --reinstall` |

If ports are occupied, the launcher tries web port **4173** and API ports **3001–3010**. Follow the printed web and Swagger URLs. Press **Ctrl+C** to stop the API and web app. Run `npm run infra:down` to stop Compose. Named volumes remain. The demo Keycloak container has no persistent database configured, so preserve any identity changes before removing it.

## Documentation

- [Setup and troubleshooting](docs/getting-started.md) covers demo accounts, migrations, port conflicts and development.
- [User guide](docs/user-guide.md) covers evidence review, search, requests, reporting and operations.
- [Architecture](docs/ARCHITECTURE.md) and [API reference](docs/api.md) describe the application and its access rules.
- [Deployment](docs/deployment.md) and [recovery](docs/backup-restore.md) cover environments beyond the demo.
- [Documentation index](docs/README.md) includes the design system, roadmap and verification history.
