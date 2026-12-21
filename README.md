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

## Quick start

```sh
cp .env.example .env
docker compose up -d
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
docker compose exec ollama ollama pull nomic-embed-text
docker compose exec ollama ollama pull llama3.2:3b
npm run dev:api
npm run dev:web
```

Open http://localhost:5173. Local demo users are listed in [docs/getting-started.md](docs/getting-started.md).
