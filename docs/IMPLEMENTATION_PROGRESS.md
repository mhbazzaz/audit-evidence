# Implementation progress

**Environment** — local checkout on 2026-12-21. HEAD before remaining M0 was `9bde109` (`main`).  
**Specification** — [ENTERPRISE_ROADMAP.md](ENTERPRISE_ROADMAP.md).  
**Baseline commit named by the roadmap** — `2e2c935`.

This file is the working checklist for M0–M6 and F01–F15. A feature is complete only when persistence, API, authorization, UI, translations, tests and documentation are verified.

Allowed states: Planned, In progress, Blocked, Implemented with verification pending, Verified.

## Baseline captured 2026-12-21

| Check | Result |
| --- | --- |
| `npm run db:generate` | Passed. Prisma Client 6.19.0 |
| `npm run lint` | Passed. API and web, `--max-warnings=0` |
| `npm run typecheck` | Passed |
| `npm run build` | Passed. Web bundle 674 kB, chunk-size warning only |
| `npm test` | Passed. API 29 tests, web 5 tests |
| `npm run test:e2e` | Failed. `critical-flows.spec.ts` looked for a standards table cell after filtering by code. Language-switch test passed |
| API `/health` and `/ready` | Healthy. Database, storage, Elasticsearch, Ollama and workflow reported ready |
| Compose | postgres, redis, minio, elasticsearch, keycloak, ollama, zeebe up |

### User changes reviewed (`2e2c935`)

The last product commit hardened several MVP paths without delivering the enterprise roadmap:

- Evidence submit, approve and reject now use a transaction and `updateMany` status guards.
- Document replacement uses optimistic `currentVersion` and rolls back a stored object on conflict.
- Nested control and document IDs are checked against the caller’s organization.
- JWT expiry returns 401. Pagination rejects non-finite values.
- Job processing retries and only updates the current document version.
- RAG refuses ungrounded citation numbers and does not fall back to unrelated documents.
- Date-only validity uses local day bounds. Report activity includes the last selected day.
- The SPA gained a bilingual redesign, permission-hidden navigation, list pagination and a single language switch.

These changes improve reliability. They do not pin reviewed document versions.

## Architecture now

Modular monolith: NestJS API, React/Vite SPA, PostgreSQL + Prisma + pgvector, Redis/BullMQ, MinIO, Elasticsearch, Keycloak, optional Ollama and Zeebe.

Tenant isolation uses `organizationId` from the authenticated principal, then unit membership, delegated scope, ownership and classification clearance. Administrators, reviewers and audit managers are organization-wide. Evidence owners and viewers are unit-scoped.

Evidence submit pins exact `DocumentVersion` rows. Reviewers cannot approve their own submissions unless a recorded substitute is active. Submit, approve and reject write outbox events. Date-only values accept Gregorian or Jalali input.

## Gap summary against the roadmap

| Area | State |
| --- | --- |
| MVP evidence, documents, audits, findings, RAG, local workflow | Implemented, with the reliability fixes above |
| Exact document version pinning (F08 M0.1) | Verified |
| Organization units and data scopes | Verified |
| Transactional outbox and idempotent commands | Verified for evidence review commands |
| Jalali calendar and bilingual date policy | Verified. Persian input uses Jalali. English uses Gregorian |
| F05 request portal, F11 SLA, F02 deterministic assessments, F09 persona reports | Implemented. PDF and Word exports remain |
| F03 common controls and mappings | Verified |
| F01 collection | Fixture adapters verified. Live vendor tests pending |
| F04 monitoring | Verified |
| F06, F07, F10, F12–F15 | Planned |
| F08 custody ledger, signing, WORM, legal hold | Planned for M5 |
| OpenAPI examples per route | Partial. Swagger is mounted. Controllers lack DTO classes |
| Separation of duties on approval | Verified |

## M0 — Baseline, scopes, pinning, events, dates

- [x] Capture reproducible baseline tests and builds
- [x] **M0.1** Pin exact `DocumentVersion` rows on evidence submission
- [x] **M0.1** `GET /evidence/:id/submissions` and permission-checked version download
- [x] **M0.1** Review UI shows reviewed versus latest versions with a difference indicator
- [x] **M0.1** F08 replacement test: submit v1, upload v2, approve, review still resolves v1
- [x] **M0.1** Tenant isolation tests for submissions and downloads
- [x] **M0.1** Legacy approvals marked unverified when the reviewed version cannot be proven
- [x] Organization units, membership, delegated scope, assets, classification
- [x] Intersect organization, unit, assignment, clearance and action permissions
- [x] Reviewers cannot approve their own submissions
- [x] Transactional outbox, event IDs, consumer deduplication, dead letters, replay
- [x] Idempotency keys for retriable commands
- [x] UTC instants, date-only deadlines, Jalali input/display, Persian digit normalization
- [x] Job retry remains reliable after pinning (existing worker tests plus submission survival)

**M0 exit** — A review survives document replacement and a job retry. Tenant isolation tests pass.

## M1 — Requests, deadlines, assessments, dashboards

- [x] F05 Evidence request portal
- [x] F11 Remediation deadlines and escalation
- [x] F02 Deterministic evidence quality and sufficiency
- [x] F09 Executive dashboards and reporting

**M1 exit** — An owner answers a request and a reviewer can trace the decision and overdue time.

## M2 — Common controls and framework mapping

- [x] F03 Common controls, framework revisions, applicability and evidence reuse

**M2 exit** — One reviewed item supports two frameworks with independent applicability.

## M3 — Collection and continuous monitoring

- [x] F01 Collector service and first connectors
- [x] F04 Continuous control monitoring rules
- [x] Remaining F01 connectors in batches A–D

**M3 exit** — A scheduled collection produces a reproducible evaluation and one tracked failure.

## M4 — Risk, workflows, audit planning

- [ ] F06 Enterprise risk management
- [ ] F12 Versioned workflow designer
- [ ] F10 Audit planning, fieldwork and workload

**M4 exit** — An accepted residual risk expires, triggers review and feeds the next audit plan.

## M5 — Integrity, AI assistance, gap analysis

- [ ] Remaining F08 custody, signing, WORM and legal hold
- [ ] F02 optional local AI suggestions
- [ ] F07 AI gap analysis and audit assistant

**M5 exit** — A reviewer verifies an export offline and follows a bilingual citation to its exact source.

## M6 — Regulatory change, vendors, benchmarking, release

- [ ] F13 Regulatory change management
- [ ] F14 Third-party risk management
- [ ] F15 Compliance benchmarking
- [ ] Offline/air-gapped bundle, licensing, data governance, observability, resilience, scaling

**M6 exit** — An approved regulatory revision reaches affected owners and vendor evidence stays isolated.

## Feature checklist

### F01 · Automated evidence collection · Implemented with verification pending

- [x] Connector, collector, schedule, run and artifact models
- [x] Read-only adapter contract and network-bounded collectors
- [x] `/connectors` and `/collection-runs`
- [x] Batches A–D adapters, fixtures, contract tests
- [ ] Live vendor tests for AD, vCenter, scanners and other production endpoints

### F02 · Evidence quality and sufficiency · In progress

- [x] Versioned rubric and immutable assessments
- [x] Deterministic checklist and expiry rules
- [x] Reviewer override with reason
- [ ] Optional local AI suggestions in M5

### F03 · Common controls and multi-framework mapping · Verified

- [x] Organization-owned common controls and revisioned mappings
- [x] Applicability, partial mappings, framework import
- [x] Mapping matrix, reuse view, revision impact report

### F04 · Continuous control monitoring · Verified

- [x] Revisioned rules, schedules, runs, observations, exceptions
- [x] PASS / FAIL / UNKNOWN / ERROR / NOT_APPLICABLE
- [x] Deduplicated findings and `/control-tests`

### F05 · Evidence request portal · Verified

- [x] Response revisions, assignments, comments, deadlines
- [x] Owner inbox and reviewer queue
- [x] Submit, accept, return, reassign, extension commands

### F06 · Enterprise risk management · Planned

- [ ] Risk register, scoring matrices, appetite, KRIs, treatments
- [ ] `/risks` and heatmap drill-down
- [ ] `risk.read`, `risk.manage`, `risk.accept`

### F07 · AI gap analysis and audit assistant · Planned

- [ ] Bilingual retrieval, citation recheck, human acceptance
- [ ] Version comparison, classification, gap identification
- [ ] Graceful degradation when the local model is unavailable

### F08 · Evidence integrity and chain of custody · In progress

- [x] M0.1 immutable submission revision and pinned `DocumentVersion` rows
- [x] Keep draft `EvidenceDocument` links for editing
- [x] Resolve versions inside the submission transaction
- [x] Review, approval, rejection, citations, downloads and exports use the submission
- [x] Preserve rejected submissions on resubmission
- [ ] M5 custody ledger, signatures, WORM, legal holds, offline verifier

### F09 · Executive dashboards and reporting · Implemented with verification pending

- [x] Persona views, shared metric definitions, snapshots
- [x] CSV export and UI from one calculation service
- [ ] PDF and Word exports

### F10 · Audit planning, fieldwork and workload · Planned

- [ ] Audit universe, annual plans, sampling, working papers
- [ ] Workload intervals and independent closure validation

### F11 · Remediation deadlines and escalation · Verified

- [x] Versioned SLA policies, business calendars, pauses, reminders
- [x] Deduplicated notifications

### F12 · Versioned workflow designer · Planned

- [ ] Draft, validate, publish, simulate, inspect
- [ ] Pin instances to a published revision
- [ ] Honest local versus Camunda execution state

### F13 · Regulatory change management · Planned

- [ ] Source registry, versioned obligations, impact analysis
- [ ] Human approval before tasks become active

### F14 · Third-party risk management · Planned

- [ ] Vendors, questionnaires, isolated supplier portal
- [ ] Supplier A cannot read supplier B

### F15 · Compliance benchmarking · Planned

- [ ] Internal comparisons, cohort suppression, formula versions
- [ ] No invented peer scores

## Known defects found during baseline

1. Evidence review follows the mutable document’s latest version. Fixed in M0.1.
2. `attachDocument` and `mapControl` do not require Draft status.
3. Control-scoped RAG retrieves any chunk of a linked document, including versions created after approval. Citations now filter to pinned version IDs.
4. Playwright critical flow failed on the standards table after create/filter. Fixed during M0.1.
5. Approve does not enforce separation of duties. Fixed in remaining M0.
6. Camunda adapter still writes local state first. Documented in earlier architecture notes.

## Handoff

| Work item | State | Implementation and migrations | Tests and observed results | Remaining gaps and next task |
| --- | --- | --- | --- | --- |
| Baseline | Verified | Inspected `2e2c935` and `8bc0274` | lint, typecheck, build, unit tests passed on 2026-12-21. Initial e2e critical flow failed on the standards table | Repair the standards assertion while delivering M0.1 |
| M0.1 | Verified | Migration `20261221190000_evidence_submission_pinning`. Submit pins ready versions. Review UI, export, download, RAG citations and legacy unverified banner. | 2026-12-21 local stack: lint, typecheck, build, 35 API tests, 5 web tests, 2 e2e tests passed. Live F08: submit v1, upload v2, approve, export and download still resolve v1. Fresh and populated Postgres migrations applied. English and Persian evidence pages checked in the browser. Unauthenticated download 401. Unknown evidence 404. | Remaining M0 delivered next. |
| M0 remaining | Verified | Migration `20261221220000_m0_scopes_sod_outbox`. Units, membership, delegated scope, assets, classification, SoD substitutes, outbox, idempotency, Jalali dates. | 2026-12-21 local: lint, typecheck, build, 40 API tests including live F08 with reviewer approval and admin self-approve 403, 6 web tests, 2 e2e tests. Fresh DB with pgvector and populated DB migrated. English organization page and Persian Jalali dates checked in the browser. | Next: M1 F05 request portal. |
| M1 | Implemented with verification pending | Migration `20261221233000_m1_requests_sla_assessments`. Request portal, SLA tick, deterministic assessments, persona reports and CSV snapshots. | 2026-12-21 local: lint, typecheck, build, 44 API tests, 6 web tests, 2 e2e. Live: reviewer 404 on restricted request, return then second revision, accept, assessment mean 83. Fresh and populated migrations applied. English and Persian request pages checked. | PDF/Word report export remains. Next: M2 common controls. |
| M2 | Verified | Migration `20261222001000_m2_common_controls_mappings`. Common controls, revisioned mappings, applicability, synthetic framework import, matrix, reuse and impact. | 2026-12-21 local: lint, typecheck, build, 48 API tests, 6 web tests. Live: one privileged review covered ISO 27001 and ISO 22301 targets; retiring one mapping changed only that target; a partial mapping left the gap open; importing NIST CSF twice reused one revision. Fresh and populated migrations applied. English and Persian mapping pages checked. | Next: M3 collectors and monitoring. |
| M3 | Implemented with verification pending | Migration `20261222010000_m3_collection_monitoring`. Fixture collectors for batches A–D, collection runs, allowlisted control tests and deduplicated findings. | 2026-12-21 local: lint, typecheck, build, 52 API tests, 6 web tests. Live: disabled connector 400, interrupted AD page, replay reused artifacts and drafts, two FAIL executions shared one finding, missing MFA inputs UNKNOWN. Fresh and populated migrations applied. English and Persian connector and control-test pages checked. | Live AD/vCenter/scanner tests remain pending. Next: M4. |
