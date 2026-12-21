# Operations

Each Compose service has one job. PostgreSQL is the source of truth. The others can be rebuilt or restored from PostgreSQL and MinIO, except Keycloak users and Zeebe broker state, which need their own export or volume.

## PostgreSQL and pgvector

- Image: `pgvector/pgvector:pg16`
- Database: `aem`
- Extra database: `keycloak`, created by `infra/postgres/init.sql`
- Extension: `vector`

Prisma migrations live in `apps/api/prisma/migrations`. Run them before a new API version starts.

Chunk embeddings are stored on `DocumentChunk.embedding`. If embeddings are missing, lexical search still works and semantic search returns less.

## MinIO

- API: http://localhost:9000
- Console: http://localhost:9001
- Bucket: `evidence`
- Credentials: `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY`

Object keys look like `{organizationId}/{documentId}/v{n}/{fileName}`. The API creates the bucket on first upload.

Set `STORAGE_DRIVER=disk` only when you intentionally want local disk instead of MinIO.

## Redis and BullMQ

Redis backs the `document-processing` queue. If Redis is unavailable at API startup, uploads are processed inline in the API process.

## Elasticsearch

- URL: http://localhost:9200
- Index: `aem-chunks`
- Security is disabled in the local Compose file

The index is a projection. Rebuild it with administrator reindex or by restarting the API, which reindexes existing chunks. Do not treat Elasticsearch as the system of record.

## Ollama

- URL: http://localhost:11434
- Chat model: `OLLAMA_CHAT_MODEL`, default `llama3.2:3b`
- Embedding model: `OLLAMA_EMBED_MODEL`, default `nomic-embed-text`

```sh
docker compose exec ollama ollama pull nomic-embed-text
docker compose exec ollama ollama pull llama3.2:3b
docker compose exec ollama ollama list
```

If Ollama is down, `/ready` reports `ollama: false`. Evidence CRUD continues. The assistant returns a model-unavailable or insufficient-evidence result.

## Keycloak

See [keycloak.md](keycloak.md). Persist Keycloak's database. Export the realm after identity changes.

## Zeebe

See [zeebe.md](zeebe.md). The default API setting is `WORKFLOW_ENGINE=local`, so Zeebe can run unused.

## ClamAV

ClamAV is optional and is not in Compose. Set `CLAMAV_HOST` and `CLAMAV_PORT` to scan uploads. If the scanner is configured and unreachable, uploads fail closed.

## Health

```sh
curl -s http://localhost:3000/api/v1/health
curl -s http://localhost:3000/api/v1/ready
```

Readiness requires PostgreSQL and storage. Elasticsearch, Ollama, and workflow are reported and do not block readiness.

## Logs and tenancy

The API writes structured Nest logs. Each request gets a correlation id. Every business query is filtered by the authenticated user's organization. Cross-tenant ids return 404.

## Backup

Follow [backup-restore.md](backup-restore.md). Back up PostgreSQL and MinIO together. Reindex search after restore.

## Integrity, licensing and offline checks

Disk storage reports `worm: false`. MinIO reports WORM only when object lock is actually enabled. Signing keys live under `SIGNING_KEY_DIR` or `data/signing` and are never committed. Set `SIGNING_REQUIRED=true` or `RETENTION_REQUIRED=true` to fail closed when those controls are unavailable. Verify an export offline with `npx tsx apps/api/src/integrity/verify-export.ts package.json`. License import needs `LICENSE_PUBLIC_KEY`. After expiry, read, audit and export stay available. `/ops/metrics` reports outbox backlog, failed collection runs and active holds.
