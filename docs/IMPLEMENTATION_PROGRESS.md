# Implementation progress

## Current baseline

The documentation review used [application commit 2fdffae](https://github.com/mhbazzaz/audit-evidence/commit/2fdffae5eefb470efe69ad7b221e9c4653e8d35f) on 2026-12-22. Use [getting started](getting-started.md) for current commands and [rollout checks](REVIEW_FIXES.md) for release qualification.

| Change | Behavior | Verification boundary |
| --- | --- | --- |
| Local startup | Node 22.12+, dependency install, seven Compose services, model setup, compiled API and Vite | Startup simulations and build checks. Full Compose startup remains to be verified on the target machine. |
| Port handling | Web 5173 or 4173, API 3000 through 3010, opt-in confirmed SIGTERM | Tested occupied listeners, Vite proxy and localhost fallback. Check both allowed origins with the deployed realm. |
| Database setup | Nine committed migrations. Explicit demo seeding and database-only mode. Existing assignments are preserved. | Tested first and repeat runs with PGlite and pgvector and simulated Compose calls. Repeat on the deployment database engine. |
| Operations and search | Empty license state, refresh, browser history and scoped results after clearing search | Four workspace browser tests passed using API fixtures. Pagination and soft deletion were also checked with seeded PGlite. |

## Open verification work

- Repeat authenticated review, supplier isolation, role and delegation changes against the target identity provider and database.
- Check external feeds, remote workflow delivery, signing configuration, actual provider retention and offline model availability.
- Drill backup, restore and rollback. Validate report rendering in English and Persian.
- Treat earlier test counts as dated observations. A historical check mark does not establish current deployment readiness.

## Historical implementation record

The original milestone notes and handoff tables below preserve the delivery sequence. Later milestones supersede earlier open items. In particular, M6 adds PDF and DOCX exports after the M1 CSV work. See the [roadmap](ENTERPRISE_ROADMAP.md) for the original acceptance criteria.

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

The baseline commit hardened several MVP paths.

- Evidence submit, approve and reject now use a transaction and `updateMany` status guards.
- Document replacement uses optimistic `currentVersion` and rolls back a stored object on conflict.
- Nested control and document IDs are checked against the caller’s organization.
- JWT expiry returns 401. Pagination rejects non-finite values.
- Job processing retries and only updates the current document version.
- RAG refuses ungrounded citation numbers and does not fall back to unrelated documents.
- Date-only validity uses local day bounds. Report activity includes the last selected day.
- The SPA gained a bilingual redesign, permission-hidden navigation, list pagination and a single language switch.

M0.1 subsequently added review version pinning.

## Architecture at milestone handoff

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
| F05 request portal, F11 SLA, F02 deterministic assessments, F09 persona reports | Implemented. CSV, PDF and Word snapshots share one calculation service |
| F03 common controls and mappings | Verified |
| F01 collection | Fixture adapters verified. Live vendor tests pending |
| F04 monitoring | Verified |
| F06 risk, F10 planning, F12 workflows | Verified on the local stack |
| F07 gap analysis and F02 AI suggestions | Implemented. Human acceptance required. Model-offline path uses deterministic findings |
| F08 custody ledger, signing, legal hold | Implemented. Disk never reports WORM. MinIO WORM stays false until object lock is confirmed |
| F13–F15 regulatory change, vendors, benchmarks | Implemented on the local stack |
| Offline bundle, restore drill, live vendor connectors | Pending. Contracts and docs exist; live infrastructure was not exercised |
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

- [x] F06 Enterprise risk management
- [x] F12 Versioned workflow designer
- [x] F10 Audit planning, fieldwork and workload

**M4 exit** — An accepted residual risk expires, triggers review and feeds the next audit plan.

## M5 — Integrity, AI assistance, gap analysis

- [x] Remaining F08 custody, signing, WORM and legal hold
- [x] F02 optional local AI suggestions
- [x] F07 AI gap analysis and audit assistant

**M5 exit** — A reviewer verifies an export offline and follows a bilingual citation to its exact source.

## M6 — Regulatory change, vendors, benchmarking, release

- [x] F13 Regulatory change management
- [x] F14 Third-party risk management
- [x] F15 Compliance benchmarking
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
- [x] Optional local AI suggestions in M5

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

### F06 · Enterprise risk management · Verified

- [x] Risk register, scoring matrices, appetite, KRIs, treatments
- [x] `/risks` and heatmap drill-down
- [x] `risk.read`, `risk.manage`, `risk.accept`

### F07 · AI gap analysis and audit assistant · Implemented with verification pending

- [x] Bilingual retrieval, citation recheck, human acceptance
- [x] Version comparison, classification, gap identification
- [x] Graceful degradation when the local model is unavailable

### F08 · Evidence integrity and chain of custody · In progress

- [x] M0.1 immutable submission revision and pinned `DocumentVersion` rows
- [x] Keep draft `EvidenceDocument` links for editing
- [x] Resolve versions inside the submission transaction
- [x] Review, approval, rejection, citations, downloads and exports use the submission
- [x] Preserve rejected submissions on resubmission
- [x] M5 custody ledger, signatures, WORM, legal holds, offline verifier

### F09 · Executive dashboards and reporting · Implemented with verification pending

- [x] Persona views, shared metric definitions, snapshots
- [x] CSV export and UI from one calculation service
- [x] PDF and Word exports

### F10 · Audit planning, fieldwork and workload · Verified

- [x] Audit universe, annual plans, sampling, working papers
- [x] Workload intervals and independent closure validation

### F11 · Remediation deadlines and escalation · Verified

- [x] Versioned SLA policies, business calendars, pauses, reminders
- [x] Deduplicated notifications

### F12 · Versioned workflow designer · Verified

- [x] Draft, validate, publish, simulate, inspect
- [x] Pin instances to a published revision
- [x] Honest local versus Camunda execution state

### F13 · Regulatory change management · Verified

- [x] Source registry, versioned obligations, impact analysis
- [x] Human approval before tasks become active

### F14 · Third-party risk management · Verified

- [x] Vendors, questionnaires, isolated supplier portal
- [x] Supplier A cannot read supplier B

### F15 · Compliance benchmarking · Verified

- [x] Internal comparisons, cohort suppression, formula versions
- [x] No invented peer scores

## Historical defects and subsequent fixes

1. Evidence review follows the mutable document’s latest version. Fixed in M0.1.
2. Attachment and mapping edits now check the evidence state. See the [evidence service](../apps/api/src/evidence/evidence.service.ts).
3. Control-scoped RAG retrieves any chunk of a linked document, including versions created after approval. Citations now filter to pinned version IDs.
4. Playwright critical flow failed on the standards table after create/filter. Fixed during M0.1.
5. Approve does not enforce separation of duties. Fixed in remaining M0.
6. Camunda adapter still writes local state first. Documented in earlier architecture notes.

## Historical handoff

| Work item | State | Implementation and migrations | Tests and observed results | Remaining gaps and next task |
| --- | --- | --- | --- | --- |
| Baseline | Verified | Inspected `2e2c935` and `8bc0274` | lint, typecheck, build, unit tests passed on 2026-12-21. Initial e2e critical flow failed on the standards table | Repair the standards assertion while delivering M0.1 |
| M0.1 | Verified | Migration `20261221190000_evidence_submission_pinning`. Submit pins ready versions. Review UI, export, download, RAG citations and legacy unverified banner. | 2026-12-21 local stack: lint, typecheck, build, 35 API tests, 5 web tests, 2 e2e tests passed. Live F08: submit v1, upload v2, approve, export and download still resolve v1. Fresh and populated Postgres migrations applied. English and Persian evidence pages checked in the browser. Unauthenticated download 401. Unknown evidence 404. | Remaining M0 delivered next. |
| M0 remaining | Verified | Migration `20261221220000_m0_scopes_sod_outbox`. Units, membership, delegated scope, assets, classification, SoD substitutes, outbox, idempotency, Jalali dates. | 2026-12-21 local: lint, typecheck, build, 40 API tests including live F08 with reviewer approval and admin self-approve 403, 6 web tests, 2 e2e tests. Fresh DB with pgvector and populated DB migrated. English organization page and Persian Jalali dates checked in the browser. | Next: M1 F05 request portal. |
| M1 | Implemented with verification pending | Migration `20261221233000_m1_requests_sla_assessments`. Request portal, SLA tick, deterministic assessments, persona reports and CSV snapshots. | 2026-12-21 local: lint, typecheck, build, 44 API tests, 6 web tests, 2 e2e. Live: reviewer 404 on restricted request, return then second revision, accept, assessment mean 83. Fresh and populated migrations applied. English and Persian request pages checked. | PDF/Word report export remains. Next: M2 common controls. |
| M2 | Verified | Migration `20261222001000_m2_common_controls_mappings`. Common controls, revisioned mappings, applicability, synthetic framework import, matrix, reuse and impact. | 2026-12-21 local: lint, typecheck, build, 48 API tests, 6 web tests. Live: one privileged review covered ISO 27001 and ISO 22301 targets; retiring one mapping changed only that target; a partial mapping left the gap open; importing NIST CSF twice reused one revision. Fresh and populated migrations applied. English and Persian mapping pages checked. | Next: M3 collectors and monitoring. |
| M3 | Implemented with verification pending | Migration `20261222010000_m3_collection_monitoring`. Fixture collectors for batches A–D, collection runs, allowlisted control tests and deduplicated findings. | 2026-12-21 local: lint, typecheck, build, 52 API tests, 6 web tests. Live: disabled connector 400, interrupted AD page, replay reused artifacts and drafts, two FAIL executions shared one finding, missing MFA inputs UNKNOWN. Fresh and populated migrations applied. English and Persian connector and control-test pages checked. | Live AD/vCenter/scanner tests remain pending. Next: M4. |
| M4 | Verified | Migrations `20261222020000_m4_risk_workflow_planning` and `20261222021000_m4_assignee_kri_universe`. Risk register, heatmap drill-down, KRIs, versioned workflows, audit universe, sampling and workload. | 2026-12-21 local: inherent 20, residual 10, expired acceptance REVIEW_DUE and one escalation, universe feed, workflow v1 pinned after v2, second complete 409, overbooked plan, reproducible sample, 45-minute interval. English and Persian risk pages checked. | Visual designer remains a keyboard-accessible form. |
| M5 | Implemented with verification pending | Migration `20261222030000_m5_m6_integrity_ai_reg_vendor_ops`. Custody ledger, Ed25519 export signing, legal holds, disk WORM false, gap analysis and advisory assessment suggestions. | 2026-12-21 local: signed export verified, tampered bytes invalid, hold recorded, gap analysis accepted. | HSM, timestamp authority and confirmed MinIO object lock remain pending. |
| M6 | Implemented with verification pending | Same M5/M6 migration. Regulatory import idempotency, future effective dates, vendor portal isolation, benchmarks, license import, metrics, PDF/DOCX snapshots. | 2026-12-21 local: import twice reused one revision, future circular stayed out of current scores, approval created one owner task, supplier A saw only A, 70 to 80 = +10 points, small cohort suppressed. Fresh `aem_m6_fresh` migrated. English and Persian pages checked. lint, typecheck, build, 61 API tests, 6 web tests, 2 e2e tests. | Air-gapped bundle install, restore drill and live vendor connectors remain pending. |
