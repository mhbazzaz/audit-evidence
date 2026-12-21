# AI Audit Evidence Manager

On-premise audit evidence management for banks and financial institutions. The product tracks the chain from standard to control to evidence to document, then through audit, finding, and remediation.

## Demo users

| Username | Password | Role |
|---|---|---|
| admin | Admin123! | Administrator |
| auditor | Auditor123! | Audit Manager |
| reviewer | Reviewer123! | Reviewer |
| owner | Owner123! | Evidence Owner |

These credentials are for the local Demo Bank realm only.

## Run locally

```sh
cp .env.example .env
docker compose up -d
npm install
npm run db:generate
npx prisma migrate dev --schema apps/api/prisma/schema.prisma --name init
npm run db:seed
docker compose exec ollama ollama pull nomic-embed-text
docker compose exec ollama ollama pull llama3.2:3b
npm run dev:api
npm run dev:web
```

- Web: http://localhost:5173
- API: http://localhost:3000/api/v1
- OpenAPI: http://localhost:3000/api/docs
- Keycloak: http://localhost:8080

## Tests

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

End-to-end tests need the Compose stack, migrated database, seed data, API, and web app.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
- [DECISIONS.md](DECISIONS.md)
- [docs/domain-model.md](docs/domain-model.md)
- [docs/deployment.md](docs/deployment.md)
- [docs/backup-restore.md](docs/backup-restore.md)
