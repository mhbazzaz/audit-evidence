# Implementation plan

Priority: correctness, security, maintainability, usability, performance, then feature breadth.

## Phase 1 — Foundation

- Monorepo with NestJS API and React web app
- Docker Compose: PostgreSQL/pgvector, Redis, MinIO, Elasticsearch, Keycloak
- Prisma schema, migrations, seed
- Keycloak realm, OIDC login, JWT guard, RBAC
- Design system: tokens, light/dark, RTL, tables, status, forms

## Phase 2 — Core domain

- Organizations, users, roles
- Standards, requirements, controls
- Documents and versions in MinIO
- Evidence lifecycle, mapping, history

## Phase 3 — Search and document intelligence

- BullMQ processing pipeline
- Text extraction and OCR
- Elasticsearch indexing
- pgvector embeddings
- Hybrid search API and UI

## Phase 4 — AI

- `AIProvider` / Ollama
- RAG with citations
- Control analysis, evidence find, gap identification
- Insufficient-evidence responses

## Phase 5 — Audit

- Audits, requests, comments
- Findings and remediation
- Compliance dashboard with transparent score
- Reports

## Phase 6 — Workflow

- `WorkflowEngine`
- Evidence approval, audit, and remediation processes
- Camunda 8 adapter and local engine

## Phase 7 — Hardening

- Audit log, notifications, security headers, rate limits
- Health/readiness, structured logs, correlation IDs
- Unit, integration, and Playwright E2E for the 15 critical flows
- Backup/restore and deployment notes

## Test gates after each phase

- Unit tests for domain rules
- API integration tests where persistence matters
- Lint, typecheck, build
- Fix failures before the next phase
