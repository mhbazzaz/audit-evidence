# Architecture

The application is a modular NestJS API with a React single-page client. The API hosts HTTP handlers, a document worker, periodic jobs and outbox delivery in the same process. The [local launcher](../scripts/start-local.mjs) starts the application on the host and its dependencies in Compose.

## Request and data flow

```mermaid
flowchart TD
  Browser["React web app"] -->|Sign in and refresh| Identity["Keycloak"]
  Browser -->|API requests| Proxy["Vite or Nginx"]
  Proxy --> API["NestJS API"]
  API -->|Signing keys| Identity
  API -->|State and vectors| DB["PostgreSQL and pgvector"]
  API -->|Document versions| Storage["MinIO or disk"]
  API -->|Background processing| Jobs["BullMQ and Redis"]
  API -->|Text search| ES["Elasticsearch"]
  API -->|Embeddings and answers| AI["Ollama"]
  API -->|Optional process starts| Engine["Zeebe"]
```

## Where to make changes

| Concern | Entry points | Responsibility |
| --- | --- | --- |
| Navigation and permissions | [Routes](../apps/web/src/App.tsx), [access map](../apps/web/src/lib/access.ts), [shell](../apps/web/src/layout/Shell.tsx) | Lazy pages, menu visibility, language, global search |
| HTTP | [Bootstrap](../apps/api/src/main.ts), [controllers](../apps/api/src/http), [client](../apps/web/src/lib/api.ts) | Prefix, headers, errors, refresh and request contracts |
| Access | [Authentication](../apps/api/src/auth), [record filters](../apps/api/src/access/filters.ts) | Identity, grants, unit scope, delegated access and clearance |
| Persistence | [Schema](../apps/api/prisma/schema.prisma), [migrations](../apps/api/prisma/migrations) | Business records, review snapshots, events and embeddings |
| Processing | [Job runner](../apps/api/src/jobs/job.runner.ts), [processing service](../apps/api/src/documents/processing.service.ts) | Queue, extraction, indexing, reminders and scheduled tasks |
| Retrieval | [Search service](../apps/api/src/search/search.service.ts), [AI](../apps/api/src/ai) | Scoped text matches, vector retrieval and citations |
| Workflow | [Outbox](../apps/api/src/events/outbox.service.ts), [engines and designer](../apps/api/src/workflows) | Evidence events, local state and published workflow revisions |
| Enterprise operations | [Enterprise routes](../apps/api/src/http/enterprise.controller.ts) | Integrity, gap analysis, regulatory changes, suppliers, benchmarks and licensing |

## State and recovery

PostgreSQL owns business state, document metadata, extracted chunks and their embeddings. Storage owns the original bytes. Elasticsearch indexes chunks and Redis carries jobs. The API can refresh a search index from stored chunks. A database restore alone cannot recover original uploads. Preserve identity, signing material and external workflow state separately.

The default approval engine is local. The designer also stores an engine on each definition. A remote start can fail after a local record is committed. Inspect the corresponding delivery state before retrying. See [workflow behavior](zeebe.md).

## Runtime boundaries

The web app uses relative `/api/v1` requests. Vite proxies to the selected API port during local startup. The supplied Nginx configuration proxies to `api:3000`. The browser contacts Keycloak directly, so its token endpoint must be reachable from the browser. The API must also reach the issuer and its signing keys.

Read [how it works](how-it-works.md) for a request walkthrough, [domain model](domain-model.md) for review relationships and [deployment](deployment.md) for operational assumptions.
