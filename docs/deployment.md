# Deployment

## Local development

1. Copy `.env.example` to `.env` and replace placeholder secrets.
2. Start infrastructure: `docker compose up -d`
3. Install: `npm install`
4. Generate and migrate: `npm run db:generate && npm run db:migrate && npm run db:seed`. Details are in [getting-started.md](getting-started.md).
5. Pull local models: `docker compose exec ollama ollama pull nomic-embed-text && docker compose exec ollama ollama pull llama3.2:3b`
6. Run API and web: `npm run dev:api` and `npm run dev:web`

Open `http://localhost:5173`. Sign in with a Demo Bank user from [getting-started.md](getting-started.md).

## Production notes

- Terminate TLS at the reverse proxy.
- Set `AUTH_MODE=keycloak` and `WORKFLOW_ENGINE=camunda`.
- Keep Keycloak, Ollama, MinIO, Elasticsearch, and PostgreSQL on the private network.
- Store secrets in the platform secret store, not in images.
- Run database migrations before starting a new API version.
- Health: `GET /api/v1/health`. Readiness: `GET /api/v1/ready`.

Kubernetes is supported through the same containers. It is not required for local work.

## Health checks

Each Compose service defines a health check. The API readiness probe checks PostgreSQL, Redis, and MinIO. Elasticsearch, Ollama, and Zeebe are reported as dependencies and do not block login or evidence CRUD.
