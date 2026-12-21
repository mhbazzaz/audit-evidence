# Getting started

This guide starts the local Demo Bank stack and opens the web desk.

## Requirements

- Node.js 22 or later
- Docker and Docker Compose
- About 8 GB of free memory for PostgreSQL, Elasticsearch, Keycloak, Ollama, and Zeebe

## 1. Configure environment

```sh
cp .env.example .env
```

Replace the placeholder passwords in `.env` before any shared or production use. Local defaults match `docker-compose.yml`.

## 2. Start infrastructure

```sh
docker compose up -d
```

Wait until the services are healthy:

| Service | URL | Role |
|---|---|---|
| PostgreSQL + pgvector | `localhost:5432` | Source of truth |
| Redis | `localhost:6379` | Document processing queue |
| MinIO API / console | `localhost:9000` / `localhost:9001` | File bytes |
| Elasticsearch | `localhost:9200` | Full-text search |
| Keycloak | `localhost:8080` | Sign-in and tokens |
| Ollama | `localhost:11434` | Local chat and embeddings |
| Zeebe REST / gateway | `localhost:8088` / `localhost:26500` | Optional Camunda workflows |

Keycloak imports realm `aem` from `infra/keycloak/realm-aem.json` on first start. PostgreSQL creates database `keycloak` and enables the `vector` extension.

## 3. Install, migrate, and seed

```sh
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
```

`db:migrate` runs Prisma migrate deploy. Migration `20261221190000_evidence_submission_pinning` adds submission tables and backfills existing non-draft evidence as unverified snapshots. It does not delete customer rows. For a first local schema on an empty database you can also use:

```sh
npx prisma migrate dev --schema apps/api/prisma/schema.prisma --name init
```

The seed creates Demo Bank, the four system roles, the demo users, ISO-style standards, controls, sample evidence, and one audit.

## 4. Pull local models

```sh
docker compose exec ollama ollama pull nomic-embed-text
docker compose exec ollama ollama pull llama3.2:3b
```

Search and evidence CRUD work without the models. The assistant needs both models. If a model is missing, the assistant returns a model-unavailable or insufficient-evidence answer instead of inventing a citation.

## 5. Run the API and web app

```sh
npm run dev:api
npm run dev:web
```

Or, after a production-style API build:

```sh
npm run build --workspace=apps/api
npm run start --workspace=apps/api
npm run dev:web
```

Open:

- Web: http://localhost:5173
- API: http://localhost:3000/api/v1
- OpenAPI: http://localhost:3000/api/docs
- Keycloak: http://localhost:8080
- MinIO console: http://localhost:9001

## Demo users

These accounts exist only in the local Demo Bank realm.

| Username | Password | Role |
|---|---|---|
| admin | Admin123! | Administrator |
| auditor | Auditor123! | Audit Manager |
| reviewer | Reviewer123! | Reviewer |
| owner | Owner123! | Evidence Owner |

The desk hides pages and actions the signed-in role cannot use. See [user-guide.md](user-guide.md) and [keycloak.md](keycloak.md).

## First walkthrough

1. Sign in as `owner`.
2. Open Documents and upload a PDF or text file.
3. Open Evidence, create a draft, map a control, and attach the document.
4. Submit the evidence.
5. Sign in as `reviewer` and approve or reject it.
6. Sign in as `admin` and open Dashboard, Reports, and Administration.

## Tests

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm run test:e2e
```

End-to-end tests need Compose, migrations, seed data, the API, and the web app.

## Stop

```sh
docker compose down
```

Add `-v` only when you intend to delete local volumes.
