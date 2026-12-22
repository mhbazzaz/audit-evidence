# Operations

Start at **Operations** with an account that has `ops.read`. Refresh reloads service health, organization metrics and the most recently imported license. See [getting started](getting-started.md) for startup flags and [rollout checks](REVIEW_FIXES.md) for policy and connector settings.

## Health

Use the API origin printed by the launcher. In another shell set `API_PUBLIC_URL` first if the API moved off port 3000.

```sh
BASE="${API_PUBLIC_URL:-http://localhost:3000}/api/v1"
curl -fsS "$BASE/health"
curl -fsS "$BASE/ready"
docker compose ps
docker compose logs --tail=80
```

`health` returns `{"status":"ok"}` when the handler responds. Inspect the JSON returned by [readiness](../apps/api/src/health/health.controller.ts). Both **database** and **storage** must pass for `ready`. Otherwise the status is `degraded`, even when HTTP succeeds. Elasticsearch, Ollama and workflow are reported separately. Redis and Keycloak require separate checks. The demo launcher also waits for Compose services and the realm discovery endpoint.

## Local services

| Compose service | Host port | What to check |
| --- | --- | --- |
| `postgres` | 5432 | PostgreSQL 16, application database, pgvector and migration history |
| `redis` | 6379 | BullMQ queue and failed processing jobs |
| `minio` | 9000 API, 9001 console | Bucket access and retrieval of a known object |
| `elasticsearch` | 9200 | `aem-chunks` index and recent search results |
| `keycloak` | 8080 | Realm discovery, token issuance and local profile mapping |
| `ollama` | 11434 | Model inventory and a grounded answer |
| `zeebe` | 26500 gateway, 8088 REST | Topology and deployed processes when Camunda is used |

The [initial SQL](../infra/postgres/init.sql) creates the vector extension and an extra database named `keycloak` when the PostgreSQL data directory is initialized. The demo Keycloak service does not connect to that database. See [identity](keycloak.md) before recreating containers.

## Investigate a processing issue

1. Inspect the document version and its processing status. An upload can finish before text extraction and indexing.
2. Check storage access. The default MinIO bucket is `evidence`. Disk mode uses `STORAGE_DRIVER=disk` and `DISK_STORAGE_ROOT`, defaulting to `data/objects` for the local API. Seeded text alone does not establish that an object exists.
3. Check API logs in the launcher terminal. The [worker](../apps/api/src/jobs/job.runner.ts) uses `document-processing` with up to three attempts. If queue setup fails, the worker can fall back to inline processing. Verify Redis separately after a runtime outage.
4. Check the user's unit and clearance, then compare the unfiltered search list with a text query. PostgreSQL holds chunks. The index is refreshed on API startup. Administrators can request `POST /api/v1/admin/reindex`.
5. If scanning is configured, check `CLAMAV_HOST` and `CLAMAV_PORT`. Compose omits ClamAV. A configured scanner failure can block uploads.

## Models and workflows

```sh
docker compose exec ollama ollama list
docker compose exec ollama ollama pull nomic-embed-text
docker compose exec ollama ollama pull llama3.2:3b
```

These are the default embedding and chat models. Match custom `OLLAMA_EMBED_MODEL` and `OLLAMA_CHAT_MODEL` settings. A successful Ollama ping does not establish that both models are installed. Check the embedding dimension against the schema before changing models. See [Zeebe](zeebe.md) for local and remote workflow checks.

## Metrics, failures and replay

| Metric | Interpretation | Next action |
| --- | --- | --- |
| Queued events | Unpublished outbox records excluding dead letters | Check delivery errors and dead letters in Administration before replaying an event |
| Failed collections | Collection runs in FAILED status | Inspect the connector, credential reference, feed response and latest successful run |
| Active legal holds | Holds without a release timestamp | Check scope and reason before retention work |

The job runner checks SLA, collections, monitoring, risks and vendors every minute. Keep one scheduler until duplicate work has been tested. Capture the request correlation ID for failures. Avoid recording tokens and document contents in support logs.

## License

**No license installed** means the organization has no license record. A missing license can return an empty success body. For a failed request, inspect the HTTP status and permission separately. An administrator can import a signed payload through `POST /api/v1/ops/license` with `LICENSE_PUBLIC_KEY` configured on the API. The service records status at import using the validity date and a 14-day grace period. Refresh reads the latest stored record. Check the actual date when investigating expiry.

## Integrity and retention

Inspect `GET /api/v1/integrity/capabilities` before relying on storage retention. Disk storage reports no WORM protection. Check the provider configuration and actual object lock behavior. Mandatory retention and signing checks use `RETENTION_REQUIRED=true` and `SIGNING_REQUIRED=true`. Provision both signing keys first. The default directory for local development is `data/signing`. Paths can be overridden with `SIGNING_KEY_DIR`, `SIGNING_PRIVATE_KEY_PATH` and `SIGNING_PUBLIC_KEY_PATH`.

For offline verification, supply a JSON package containing `manifest`, `digest`, `signature` and a trusted `publicPem`. Confirm the key independently. Include `bytesDigest` computed from the actual exported content when checking the bytes. From the repository root run

```sh
node --import tsx apps/api/src/integrity/verify-export.ts /path/to/export-package.json
```

The [verifier](../apps/api/src/integrity/verify-export.ts) returns exit code zero only for `verified`. A missing signature is unverifiable. A matching manifest alone cannot establish that a separate file is unchanged. Follow [backup and restore](backup-restore.md) to retain historic verification material.
