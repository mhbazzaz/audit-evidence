# Decisions

## D1. Modular monolith

**Decision.** One NestJS deployable with module boundaries.

**Why.** The MVP does not need independent scaling or separate release trains. A monolith keeps transactions, tenant isolation, and audit logging in one place.

## D2. PostgreSQL as the only transactional store

**Decision.** Business state lives in PostgreSQL. Elasticsearch, Redis, and MinIO are projections or blob storage.

**Why.** Search indexes and queues can be rebuilt. Evidence approval cannot depend on them.

## D3. Keycloak for identity, local RBAC for authorization

**Decision.** Keycloak authenticates. The API authorizes with local roles and permissions, always filtered by organization.

**Why.** Enterprise SSO and LDAP/AD belong in the identity provider. Fine-grained evidence permissions belong next to the domain.

## D4. Provider interfaces only at vendor boundaries

**Decision.** `StorageProvider`, `OCRProvider`, `AIProvider`, `EmbeddingProvider`, `WorkflowEngine`. No extra repository or use-case layers.

**Why.** These five boundaries are the ones that change with infrastructure. Extra abstraction would hide the domain.

## D5. Workflow engine fallback

**Decision.** Camunda 8 is the production workflow engine. When `WORKFLOW_ENGINE=local` or Zeebe is unreachable at startup, a PostgreSQL state machine implements the same `WorkflowEngine` contract.

**Why.** Local development and CI must run the approval flows without a full Camunda cluster, while production can require Zeebe.

## D6. Real local AI, honest failure

**Decision.** RAG calls Ollama through `AIProvider`. If the model or retrieved chunks are missing, the API returns an explicit insufficient-evidence or model-unavailable result.

**Why.** Fabricated citations would be worse than no answer in an audit product.

## D7. Transparent compliance readiness

**Decision.** Readiness = controls with at least one approved, in-date evidence item ÷ applicable controls. The dashboard shows the numerator, denominator, and exclusions.

**Why.** An opaque score would not survive an auditor's question.

## D8. Soft delete only for documents and evidence

**Decision.** Documents and evidence use `deletedAt`. Standards, controls, audits, and findings stay hard-referenced and change status instead.

**Why.** Evidence history must remain reconstructable. Catalog records are retired by status, not hidden.

## D9. Test authentication

**Decision.** Automated tests may issue signed JWTs with a test key when `AUTH_MODE=test`. Production only accepts Keycloak tokens.

**Why.** Domain tests should not depend on a browser login, and production must not accept the test issuer.

## D10. n8n omitted from the required stack

**Decision.** n8n is documented as optional. Notifications are in-app for the MVP.

**Why.** No external integration is required to complete the evidence lifecycle.
