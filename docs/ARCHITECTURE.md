# Architecture

AI Audit Evidence Manager is an on-premise modular monolith for banks and financial institutions. It manages audit evidence against configurable standards and controls. It is not a generic document store and not a full GRC suite.

## System context

```text
Browser (React)
    │  OIDC (Keycloak)
    ▼
NestJS API  /api/v1
    ├── PostgreSQL + pgvector   transactional truth, embeddings
    ├── Redis + BullMQ          document processing jobs
    ├── MinIO                   file bytes
    ├── Elasticsearch           full-text index
    ├── Keycloak                identity, SSO, LDAP/AD readiness
    ├── Ollama                  local LLM and embeddings
    └── Camunda 8 / Zeebe       approval, audit, remediation workflows
```

n8n is optional and only for outbound integrations. It never owns business state.

## Application shape

One NestJS process hosts the HTTP API, background workers, and domain modules:

| Module | Responsibility |
|---|---|
| `auth` | JWT validation, session identity, permission checks |
| `organizations` | Tenant records and isolation |
| `users` / `roles` | Directory, RBAC assignments |
| `standards` / `controls` | Configurable frameworks, requirements, controls |
| `documents` | Upload, versions, MinIO metadata |
| `evidence` | First-class evidence lifecycle |
| `audits` | Audits, requests, findings, remediation |
| `compliance` | Gap analysis and transparent readiness |
| `workflows` | `WorkflowEngine` over Camunda or local engine |
| `ai` | RAG, citations, advisory recommendations |
| `search` | Hybrid Elasticsearch + pgvector retrieval |
| `notifications` | In-app notices |
| `reports` | Readiness and audit reports |
| `administration` | Users, roles, org settings, audit log |

HTTP controllers stay thin. Domain services own business rules. Prisma is the persistence layer. External systems sit behind `StorageProvider`, `OCRProvider`, `AIProvider`, `EmbeddingProvider`, and `WorkflowEngine`.

## Data ownership

- PostgreSQL is the source of truth for all business records.
- MinIO stores file bytes only.
- Elasticsearch is a search projection, rebuilt from PostgreSQL and extracted text.
- pgvector stores chunk embeddings next to chunk metadata.
- Redis holds queues and short-lived cache, never official records.
- Keycloak owns credentials. The application stores a local user profile keyed by Keycloak subject.

## Request path

1. Correlation ID is assigned.
2. Helmet, CORS, and rate limits apply.
3. JWT is validated against Keycloak JWKS, except public health routes.
4. The local user, organization, and permissions are loaded.
5. Every query is scoped by `organizationId` on the server.
6. Domain service runs, writes an append-only audit log for important actions, and returns a consistent envelope.

## Document intelligence

```text
Upload → MIME/size/type checks → MinIO
      → BullMQ job
      → malware scan hook
      → text extraction / OCR
      → chunking
      → embeddings (Ollama)
      → Elasticsearch index
      → pgvector rows
```

Uploaded files are untrusted. The API never stores file bytes in PostgreSQL.

## AI / RAG

```text
Question → query analysis → hybrid retrieval → ranking
        → chunks → AIProvider (Ollama) → answer + citations
```

If retrieved evidence is insufficient, the assistant says so. It never invents documents, pages, or approvals. Recommendations stay advisory. Human approval remains authoritative.

## Workflows

`WorkflowEngine` starts and advances:

- Evidence approval
- Audit lifecycle
- Remediation

Camunda 8 is the production engine. A PostgreSQL-backed local engine implements the same contract for development and automated tests when Zeebe is not reachable.

## Frontend

React + Vite SPA. Work happens in dense tables, filters, and a record inspector. The AI assistant is contextual to a control, evidence item, or audit, not a generic chat clone.

## Deployment

Docker Compose runs the full stack locally. Production uses the same images with externalized secrets. Kubernetes manifests are optional; local development does not require a cluster.

## Related documents

- [README.md](README.md)
- [how-it-works.md](how-it-works.md)
- [keycloak.md](keycloak.md)
- [zeebe.md](zeebe.md)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
- [DECISIONS.md](DECISIONS.md)
- [domain-model.md](domain-model.md)
- [deployment.md](deployment.md)
- [backup-restore.md](backup-restore.md)
