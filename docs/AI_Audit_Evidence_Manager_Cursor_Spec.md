# AI Audit Evidence Manager · Original product specification

> **Historical requirements.** This brief describes the original MVP. The current repository includes later enterprise features, a one-command launcher and a bilingual workspace. Keep the requirements below as design history. Use the [current product overview](PRODUCT.md), [implementation progress](IMPLEMENTATION_PROGRESS.md) and [enterprise roadmap](ENTERPRISE_ROADMAP.md) to scope further work.

## Applying this specification to the current code

| Original concern | Current reference |
| --- | --- |
| First build and setup | [Local startup, migrations and seed](getting-started.md) |
| Platform and data model | [Architecture](ARCHITECTURE.md) and [domain model](domain-model.md) |
| Authorization and enrollment | [Keycloak and local permissions](keycloak.md) |
| UI and language support | [Interface conventions](DESIGN.md) and [user guide](user-guide.md) |
| Integration and verification | [API reference](api.md) and [release tests](REVIEW_FIXES.md#release-tests) |

## Role

Act as the senior product architect and full-stack engineer for **AI Audit Evidence Manager**.

Build a focused, production-ready MVP for enterprise customers such as banks and financial institutions.

Read this file completely before changing code.

---

## 1. Product

Build an on-premise platform for:

- Audit evidence management
- Compliance standards and controls
- Document and version management
- Evidence requests and approvals
- Audits, findings, and remediation
- Evidence search
- Private AI/RAG analysis
- Evidence-gap identification
- Compliance readiness
- Complete audit trail

This is **not** a generic document-management system and must not become an oversized GRC platform.

Core model:

```text
Standard → Requirement → Control → Evidence → Document
                                      ↓
                                    Audit
                                      ↓
                                   Finding
                                      ↓
                                  Remediation
```

---

## 2. MVP Scope

Implement only:

- Authentication / authorization
- Organizations / users / roles
- Standards / controls
- Documents / versions
- Evidence
- Audits / audit requests
- Findings / remediation
- Search
- AI assistant / RAG
- Compliance dashboard
- Notifications
- Audit logging
- Administration

Do not add speculative features.

Use a **modular monolith**. Do not introduce microservices, CQRS, event sourcing, Saga, or similar complexity unless a real requirement proves it necessary.

---

## 3. Required Stack

### Backend

- Node.js
- TypeScript
- NestJS
- REST + OpenAPI/Swagger
- Prisma

### Frontend

- React
- TypeScript
- Vite
- React Router
- TanStack Query
- React Hook Form
- Zod
- Tailwind CSS
- Radix UI / shadcn/ui

Use the Taste Skill for the frontend:
https://www.tasteskill.dev/

Read its skill instructions before designing the UI.

### Infrastructure

- PostgreSQL
- pgvector
- Redis
- BullMQ
- MinIO
- Elasticsearch
- Keycloak
- Ollama
- Camunda 8
- n8n only for integrations/automation where useful

### Testing

- Vitest/Jest
- Testing Library
- Playwright

### Deployment

- Docker Compose for development
- Production-ready Docker setup
- Kubernetes-ready, but Kubernetes must not be required for local development

---

## 4. Architecture

Use a **NestJS modular monolith** with clear module boundaries:

```text
auth
organizations
users
roles
standards
controls
documents
evidence
audits
compliance
workflows
ai
search
notifications
reports
administration
```

Separate HTTP, application/business logic, persistence, and infrastructure concerns.

PostgreSQL is the transactional source of truth.

Create abstractions only where they protect the application from an external technology:

- StorageProvider
- OCRProvider
- AIProvider
- EmbeddingProvider
- WorkflowEngine

Do not create unnecessary abstraction layers.

---

## 5. Authentication and Authorization

Use **Keycloak** for authentication and enterprise identity.

Support architecture for:

- OIDC/OAuth2
- Enterprise SSO
- LDAP/Active Directory readiness

Implement server-side RBAC with granular permissions such as:

```text
evidence.read
evidence.create
evidence.update
evidence.submit
evidence.approve
evidence.reject
audit.read
audit.create
audit.update
control.read
control.manage
document.read
document.manage
report.generate
admin.manage
```

Enforce organization/tenant isolation on the backend. Never rely on frontend filtering for security.

---

## 6. Core Domain

### Standards

Standards must be configurable.

Examples:

- ISO 27001
- ISO 22301
- PCI DSS
- Internal standards

Do not hardcode standard-specific business logic.

### Controls

Controls belong to standards and can have multiple requirements and evidence items.

### Evidence

Evidence is a first-class entity.

Lifecycle:

```text
Draft → Submitted → UnderReview → Approved
                         ↓
                      Rejected → Draft

Approved → Expired / Archived
```

Track owner, validity, approval, related controls/documents, and history.

### Documents

Initially support:

- PDF
- DOCX
- XLSX
- PPTX
- TXT
- CSV
- Images

Store files in MinIO and metadata in PostgreSQL.

Support document versioning.

---

## 7. Document Processing

Use an asynchronous pipeline:

```text
Upload
→ MinIO
→ Background Job
→ Validation
→ Text Extraction
→ OCR if required
→ Chunking
→ Embedding
→ Elasticsearch
→ pgvector
```

Use Redis + BullMQ for heavy/long-running processing.

Uploaded files are untrusted input. Validate MIME/type/size and prepare a malware-scanning integration such as ClamAV.

---

## 8. Search and AI

### Search

- Elasticsearch: full-text search and filtering
- pgvector: semantic search

Implement hybrid retrieval.

### AI

Use **Ollama** as the initial local AI runtime.

Business logic must depend on `AIProvider`, not directly on Ollama.

Initial implementation:

```text
AIProvider
└── OllamaProvider
```

Allow future providers without changing business logic.

### RAG

```text
Question
→ Query analysis
→ Hybrid retrieval
→ Ranking
→ Relevant chunks
→ LLM
→ Answer + citations
```

AI must never fabricate evidence.

If evidence is insufficient, explicitly state that.

Important AI responses must cite their sources, including document/page/chunk information when available.

AI recommendations are advisory. Human approval is authoritative.

---

## 9. Workflow

Use **Camunda 8** for important business workflows:

- Evidence approval
- Audit lifecycle
- Remediation

Use a small `WorkflowEngine` abstraction so business logic is not coupled to Camunda APIs.

Use **n8n only for external integrations/automation**, such as notifications and webhooks.

n8n must not become the source of truth for business state.

Do not introduce Temporal unless a real requirement appears.

---

## 10. Audit and Compliance

### Audit

Support:

- Name
- Scope
- Standards/controls
- Owner
- Dates
- Status

### Audit Request

Support:

- Control
- Evidence required
- Owner
- Due date
- Status
- Comments

### Findings

Support:

- Severity
- Description
- Control
- Evidence
- Recommendation
- Owner
- Due date
- Status

### Remediation

Support:

- Action
- Owner
- Due date
- Status
- Completion evidence

### Compliance View

Show at minimum:

- Applicable controls
- Controls with approved evidence
- Missing evidence
- Expired evidence
- Pending reviews
- Open findings
- Audit readiness

If a compliance score is shown, make its calculation transparent. Never invent an opaque score.

---

## 11. Frontend

The UI must look like a serious enterprise banking/compliance product.

Use Taste Skill and create a reusable design system.

Avoid:

- Generic AI dashboards
- Purple AI gradients
- Excessive gradients
- Decorative cards everywhere
- Consumer-style UI
- Unnecessary animation

Prioritize:

- Information density
- Clear hierarchy
- Tables
- Filters
- Search
- Status indicators
- Relationships between controls/evidence/documents
- Audit trails
- Fast workflows

Support:

- Light/dark mode
- RTL/LTR architecture
- WCAG 2.2 AA
- Responsive layouts

Use CSS logical properties for RTL/LTR where practical.

### Main Screens

Implement only MVP screens:

- Login / SSO
- Dashboard
- Audits
- Audit detail
- Evidence
- Evidence detail/review
- Documents
- Document detail/viewer
- Controls
- Standards
- Compliance / gap analysis
- AI Assistant
- Findings / remediation
- Reports
- Administration

The AI assistant should be contextual, not a generic ChatGPT clone.

For a control, for example:

- Analyze control
- Find evidence
- Identify gaps
- Recommend evidence

---

## 12. Security

Follow OWASP principles.

Implement:

- Input validation
- RBAC
- Tenant isolation
- Appropriate rate limiting
- Security headers
- CORS configuration
- Secure file handling
- Safe error responses
- No secrets in source code

Important actions must be recorded in an append-only audit log:

- Actor
- Action
- Resource
- Resource ID
- Timestamp
- IP where available
- Before/after where appropriate

---

## 13. API and Database

Use PostgreSQL + Prisma.

Use UUIDs, foreign keys, indexes, unique constraints, and timestamps.

Use soft delete only when justified.

Avoid excessive JSONB and duplicate sources of truth.

API base:

```text
/api/v1
```

All endpoints need appropriate validation, authorization, pagination/filtering where relevant, consistent errors, and OpenAPI documentation.

---

## 14. On-Premise

The platform must run inside a customer's infrastructure.

Core services:

```text
React
NestJS
PostgreSQL
Redis
MinIO
Elasticsearch
Keycloak
Ollama
Camunda
```

n8n is optional based on integrations.

Provide:

- Docker Compose
- `.env.example`
- Health checks
- Configuration documentation
- Backup/restore documentation

Never hardcode credentials.

---

## 15. Observability

Implement only practical observability for the MVP:

- Structured logging
- Request/correlation IDs
- Health/readiness checks

Prepare integration with:

- OpenTelemetry
- Prometheus
- Grafana

Do not build an unnecessarily complex monitoring platform.

---

## 16. Testing

Test real business behavior.

Critical E2E flows:

1. Login
2. Configure standard/control
3. Upload document
4. Process document
5. Create evidence
6. Map evidence to control
7. Submit evidence
8. Approve/reject evidence
9. Create audit
10. Create audit request
11. Create finding
12. Create remediation
13. Search evidence
14. Ask AI question
15. Receive cited AI answer

Use unit/integration tests for meaningful business logic.

---

## 17. Seed Data

Provide realistic demo data:

- Demo Bank
- ISO 27001
- ISO 22301
- Example controls
- Example documents
- Example evidence
- Example audit
- Example findings

Do not use meaningless placeholder data.

---

## 18. Documentation

Maintain only useful documentation:

```text
README.md
ARCHITECTURE.md
IMPLEMENTATION_PLAN.md
DECISIONS.md
```

Use `/docs/` only when a document provides useful detail:

```text
architecture.md
domain-model.md
database.md
api.md
ai.md
workflows.md
security.md
design-system.md
deployment.md
```

Do not create duplicate documentation.

---

## 19. Development Process

Before implementation:

1. Inspect the repository.
2. Read this specification completely.
3. Read the Taste Skill.
4. Understand existing code before modifying it.
5. Produce a concise architecture plan.
6. Produce the domain model and ERD.
7. Produce an implementation plan.

Then implement incrementally.

After each meaningful phase:

- Run tests
- Run lint
- Run typecheck
- Run build
- Fix errors
- Update relevant documentation

Never blindly generate the entire application in one pass.

---

## 20. Implementation Order

### Phase 1 — Foundation

- NestJS
- React
- PostgreSQL
- Prisma
- Docker
- Keycloak
- RBAC
- Base design system

### Phase 2 — Core Domain

- Organizations
- Users
- Standards
- Controls
- Documents
- Evidence

### Phase 3 — Search / Document Intelligence

- MinIO
- Processing jobs
- Text extraction
- OCR
- Elasticsearch
- pgvector
- Embeddings

### Phase 4 — AI

- Ollama
- RAG
- Hybrid search
- Citations
- Evidence recommendations
- Gap analysis

### Phase 5 — Audit

- Audits
- Requests
- Findings
- Remediation
- Reports

### Phase 6 — Workflow

- Camunda
- Approval workflows
- Audit workflows
- Remediation workflows

### Phase 7 — Hardening

- Security
- Audit logging
- Notifications
- Observability
- E2E testing
- Backup/restore
- Deployment

---

## 21. Strict Constraints

Do not:

- Add features outside the MVP
- Add technologies without a concrete reason
- Turn this into microservices
- Implement fake AI
- Let AI make official compliance decisions
- Couple business logic directly to vendors
- Put business logic in controllers
- Store files directly in PostgreSQL
- Use Elasticsearch as transactional truth
- Use n8n as the core workflow engine
- Add Temporal without a demonstrated need
- Create excessive abstractions
- Create documentation without purpose
- Replace working code without understanding it

Choose the simplest production-ready solution.

---

## 22. Definition of Done

A feature is complete when applicable:

- Backend implemented
- Frontend implemented
- Database migration implemented
- Validation implemented
- Authorization implemented
- Error handling implemented
- Tests implemented
- API documented
- Loading/empty/error states implemented
- Audit logging implemented where required
- Security reviewed
- Documentation updated
- Build passes

---

## 23. Original first task

Do **not** start coding immediately.

First:

1. Read this file.
2. Inspect the repository.
3. Read the Taste Skill.
4. Create `ARCHITECTURE.md`.
5. Create `IMPLEMENTATION_PLAN.md`.
6. Create `DECISIONS.md`.
7. Create a concise domain model and ERD.
8. Define frontend design-system direction.
9. Define AI/RAG architecture.
10. Define workflow architecture.
11. Define security architecture.

Review these against this specification.

Then begin implementation phase-by-phase.

Document significant architectural changes in `DECISIONS.md`.

Priority:

**Correctness → Security → Maintainability → Usability → Performance → Feature breadth**
