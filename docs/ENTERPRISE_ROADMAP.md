# Enterprise implementation guide for Audit Evidence

This is the acceptance guide for M0–M6 and F01–F15. It was first written against `2e2c935`. The current application already implements substantial parts of every milestone. Begin with [implementation progress](IMPLEMENTATION_PROGRESS.md), then reproduce the specific gap before making changes. The requirements below describe target behavior. They do not establish that an integration has been verified.

## Current entry points

- [Getting started](getting-started.md) documents `npm start`, database-only mode, repeat seeding and port selection.
- [User guide](user-guide.md) and [design conventions](DESIGN.md) describe the English and Persian interfaces.
- [API reference](api.md) lists the implemented routes and permission checks. Compare it with the controllers when adding a route.
- [Rollout checks](REVIEW_FIXES.md) distinguish test fixtures from live feeds and identify checks that need deployment infrastructure.

## How to execute this guide

Read [architecture](how-it-works.md), [decisions](DECISIONS.md), [API](api.md), [operations](operations.md), [identity](keycloak.md), [workflows](zeebe.md) and [deployment](deployment.md). Inspect the actual source, repository instructions, migrations, tests and working tree. Respect local edits. Compare existing behavior with each acceptance test before adding code. This guide extends the earlier [implementation plan](IMPLEMENTATION_PLAN.md).

Work in the delivery order below. Use the smallest complete change that delivers a usable workflow. For each item write a failing test, implement persistence through UI, run the checks, inspect both languages and record results. Continue from the first incomplete item in the requested scope. If a third-party dependency is unavailable, test its adapter with fixtures, mark live verification pending and continue independent work. Never substitute demo results for production execution. Do not deploy, push, use production credentials or modify real customer data without explicit authorization.

### Delivery order and dependencies

Priority indicates product value. Delivery order accounts for prerequisites. Each row is an independently reviewable milestone. Implement features shared by later rows once.

| Milestone | Work in order | Demonstrable exit |
| --- | --- | --- |
| M0 | Baseline tests, organization and data scopes, version pinning from F08, reliable event delivery, bilingual dates | A review survives document replacement and a job retry. Tenant isolation tests pass. |
| M1 | F05 request portal, F11 deadlines, deterministic F02 assessments, F09 dashboards and exports | An owner answers a request and a reviewer can trace the decision and overdue time. |
| M2 | F03 common controls, framework revisions, applicability and evidence reuse | One reviewed item supports two frameworks with independent applicability. |
| M3 | F01 collector service and first connectors, F04 rules, remaining connectors in batches | A scheduled collection produces a reproducible evaluation and one tracked failure. |
| M4 | F06 risk, F12 workflow designer, F10 audit planning and working papers | An accepted residual risk expires, triggers review and feeds the next audit plan. |
| M5 | Remaining F08 integrity controls, F02 AI assistance, F07 gap analysis and AI workflows | A reviewer verifies an export offline and follows a bilingual citation to its exact source. |
| M6 | F13 regulatory change, F14 third parties, F15 benchmarking, offline operations and release qualification | An approved regulatory revision reaches affected owners and vendor evidence stays isolated. |

Use the F08 replacement case as a regression check. Submit version one, upload version two, then confirm that review and export still identify version one. Repeat with an account outside the permitted scope.

### Repository integration points

| Concern | Inspect and extend |
| --- | --- |
| Models and deployment | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations`, `apps/api/prisma/seed.ts`, `docker-compose.yml`, both Dockerfiles and `apps/web/nginx.conf` |
| API | `apps/api/src/app.module.ts`, `http/api.controller.ts`, `auth`, `domain/permissions.ts`, `common/references.ts`, `common/dates.ts`, `common/pagination.ts` under the API source root |
| Business logic | Existing `catalog`, `evidence`, `audits`, `compliance`, `documents`, `audit-log`, `notifications`, `workflows`, `jobs`, `storage`, `search`, `ai`, `ocr`, `extraction` and `malware` services |
| Web | `apps/web/src/App.tsx`, `layout/Shell.tsx`, `lib/access.ts`, `lib/api.ts`, `i18n/messages.ts`, `pages`, shared UI, charts and `index.css` |
| Verification | `apps/api/test`, web unit tests, `apps/web/e2e/critical-flows.spec.ts`, documented operator procedures |

Keep NestJS as a modular monolith, React and TanStack Query for the SPA, PostgreSQL and Prisma for transactional state, MinIO for bytes, pgvector and Elasticsearch for retrieval, Redis and BullMQ for jobs, Keycloak for identity and local permissions for authorization. Add focused controllers and services instead of expanding a single controller indefinitely. Use an isolated Go collector where the network boundary requires it. Preserve disk storage, local workflows and optional offline inference.

## Shared implementation contract

1. **Isolation and access.** Derive organization from the authenticated principal. Validate every referenced ID, nested write, download, background task, index hit, count, citation and export. Add organization units with parent relationships, membership, delegated scope, assets and configurable data classification. Reject cycles and cross-organization links. Intersect organization, permitted units, assignment, clearance and action permissions. Recheck on execution and download. Keycloak handles AD/LDAP federation. Keep directory collection separate from sign-in.
2. **Roles.** Extend the existing roles without silently granting new powers. Add specific permissions per section. Seed additions idempotently and supply a migration or explicit upgrade command for existing installations. A permission allows an action only within the principal's scope. Reviewers cannot approve their own submissions. Use a distinct authorized substitute with recorded reason, dates and history. Treat the dashboard personas below as views over permissions.
3. **Schema.** Use UUIDs, foreign keys, tenant-scoped unique constraints, actor IDs, timestamps, optimistic revision numbers and indexes for actual query patterns. Preserve history. Add nullable fields, backfill in restartable batches, reconcile counts, then tighten constraints. Test fresh and populated databases. No reset, destructive reseeding or edits to applied migrations. Record rollback and backup steps.
4. **API.** All proposed paths are relative to `/api/v1`. Reuse existing routes where possible. Validate DTOs at runtime including enums, dates, range order, array sizes, identifiers and upload limits. Preserve existing response shapes and localized errors. Apply authorized filters, stable ordering and totals before pagination. Use `{ items, total, page, pageSize, pageCount }`. Return 400 for malformed input, 401 for missing identity, 403 for denied actions, 404 for inaccessible records and 409 for conflicting revisions. Document examples and permissions in OpenAPI.
5. **Reliability.** Commit state, history, audit entry and outbox event together. Use an event ID, organization, aggregate ID, revision, actor, time, correlation ID and schema version. Deduplicate deliveries per consumer and tenant. Retry transient errors with bounded backoff and jitter, expose dead letters and authorized replay. Keep an idempotency key and request digest for retriable commands. A replay returns the original result. Reusing the key with a different body returns 409. Never log secrets or raw evidence.
6. **Dates and language.** Persist instants in UTC. Persist date-only business deadlines with organization timezone and calendar policy. Preserve legacy interpretation during migration. Use inclusive calendar days and exclusive next-day boundaries for queries. Provide Jalali input and display in Persian and Gregorian in English with an explicit calendar preference. Use a tested conversion library. Normalize Persian digits on input. Test Nowruz, leap days, timezone boundaries and mixed-direction identifiers. Keep the single button labelled فارسی or English for the target language, persist it and set document `lang` and `dir`.
7. **UX.** Extend the existing visual system, light/dark themes, permission-sensitive navigation and responsive forms. Provide actionable empty, loading, partial, unavailable, stale, permission and retry states. Preserve filters in URLs, show active filters, use keyboard-accessible dialogs, restore focus, label charts and offer a table alternative. Test 390, 768, 1024 and 1440 px. Provide human-reviewed English and Persian strings including server errors, notifications, reports and exported filenames.
8. **Operational safety.** New integrations default off. Store secret references in OpenBao, Vault or an equivalent local provider. Bound execution time, file and decompression size, memory, queue depth and concurrency per tenant. Fail closed when mandatory controls such as scanning, signing or retention are unavailable. Show degraded optional services honestly. Keep business records usable during projection outages.

## Feature specifications

### F01 · Automated evidence collection · P0

Add `ConnectorDefinition`, `ConnectorInstance`, `Collector`, `CollectionSchedule`, `CollectionRun` and source artifact metadata. A connection belongs to an organization, collection scope and service identity. Record configuration revision, owner, credential reference, permitted destinations, timezone, schedule, cursor, last success, freshness deadline and sanitized errors. Separate `connector.manage`, `collection.run` and `collection.read`.

Implement a read-only adapter contract for configuration validation, connectivity testing, incremental collection, normalization and health. Deploy collectors inside approved networks with outbound mutual TLS, enrollment, rotation and revocation. Allow only explicitly configured endpoints and supported operations. Never execute arbitrary user commands. Stream bounded batches. Preserve source, collection time, source timestamp, scope, checksum, collector and adapter version. Commit a cursor only after durable storage. Repeated identical data can reuse bytes while retaining each observation.

Expose connection setup, test, schedule, run, cancel, retry and history under `/connectors` and `/collection-runs`. Flow from scheduler through collector, normalization, file validation, scanning, immutable version storage, draft evidence, control mapping and evaluation. Always display source and collection health. Collected drafts still require the appropriate approval.

| Batch | Adapter | Minimum evidence |
| --- | --- | --- |
| A | Active Directory, Keycloak | Password policies, stale and privileged accounts, MFA configuration and enrollment |
| A | GitLab, GitHub | Protected branches, review requirements and review records |
| B | VMware vCenter, Kubernetes | Inventory, approved configuration snapshots and access policies |
| B | Splunk, Elastic | Saved monitoring reports, time range and source completeness |
| B | Nessus, Qualys | Import existing authorized assessment reports and remediation status |
| C | FortiGate, Palo Alto | Approved firewall configuration snapshots and rule review history |
| C | Veeam | Backup job outcomes and restoration test records |
| C | Jira, ServiceNow | Approved changes, ticket owners, remediation links and status |
| D | PostgreSQL, SQL Server | Approved configuration and access reports using read-only views |
| D | Microsoft 365 | Tenant identity settings and security configuration reports |

**Accept** — Replay the same scheduled run twice, interrupt a paginated transfer, rotate credentials and disconnect a collector. Verify one logical artifact per source revision, no lost page, no duplicate draft and an explicit stale indication. Every adapter needs a sanitized fixture, contract tests, least-privilege setup guide and separately recorded live test.

### F02 · Evidence quality and sufficiency · P0

Store versioned `QualityRubric` and immutable `EvidenceAssessment` per evidence revision, control and assessor. Show a review panel with relevance, completeness, freshness, authenticity indicators and control coverage. Each dimension has a 0–100 score, reason, citations, missing items and a configurable weight. Require weights totaling 100. Compute the weighted mean and round only for display. A missing required dimension yields incomplete. Distinguish machine verification from AI opinion.

Expose `POST /evidence/:id/assessments`, assessment history and a reviewer override with reason. Start with deterministic checklist and expiry rules. Add optional local AI suggestions in M5. Record rubric, document versions, model and prompt versions. A new input produces a new assessment. Preserve the earlier decision. Do not silently change approval or the readiness formula.

**Accept** — With equal weights, 95, 75, 90, 85 and 70 yield 83. A password policy alone leaves enforcement, MFA, privileged review and formal approval evidence visibly missing when required. An unavailable model leaves manual review functional.

### F03 · Common controls and multi-framework mapping · P0

Keep `Standard`, `Requirement`, `Control` and `ControlRequirement`. A control already belongs to one standard. Add organization-owned common controls, revisioned mappings, applicability decisions, rationale, confidence, origin and reviewer sign-off. Support full, partial and related mappings. Only approved, sufficient mappings count toward coverage. Distinguish native coverage from inherited coverage. Prevent circular inference and double counting.

Provide framework import with preview, validation, version diff, approval, activation and retirement. Support ISO/IEC 27001 and 27002, ISO 22301, ISO/IEC 27701, NIST CSF, NIST SP 800-53, PCI DSS, CIS Controls, COBIT, SWIFT CSCF, AFTA, Iranian banking regulations and internal standards. Use authorized source material with provenance, edition and effective dates. Ship synthetic fixtures when licensed or official text is unavailable. Never invent regulatory mappings.

Build a mapping matrix, evidence reuse view and revision impact report under `/common-controls` and `/framework-mappings`. Identify a framework by organization, code and version. Retain the applicability decision and valid dates for each target.

**Accept** — One privileged access review can support two framework versions through separately approved mappings. Removing one mapping changes only its target. A partial mapping alone does not close a gap. Historical reports remain reproducible.

### F04 · Continuous control monitoring · P0

Add revisioned rules, schedules, test runs, observations, exceptions and finding links. Use a typed allowlisted evaluator or sandboxed CEL/OPA integration. Provide a dry run with input preview and explanation. Record rule revision, exact inputs, denominator, result, execution time and reason. Model PASS, FAIL, UNKNOWN, ERROR and NOT_APPLICABLE separately. Treat missing, incomplete or stale inputs as unknown. An accepted exception has an owner, rationale and expiration and preserves the actual test result.

| Example | Frequency | Decision |
| --- | --- | --- |
| Privileged MFA | Daily | Every in-scope privileged account is enrolled |
| Backup verification | Daily | All required critical jobs succeeded |
| Access review | Quarterly | Review has current approval for this period |
| Vulnerability remediation | Daily | No unresolved critical issue is beyond its SLA |
| Policy review | Annually | Approved current version exists within the review window |

Expose rule management, simulation, evaluation history and exceptions under `/control-tests`. For confirmed failure update monitoring metrics, create or update one open finding per tenant, control, rule and affected asset, assign owner and due date, notify and schedule reassessment. Keep automated findings compatible with the existing required audit relationship by configuring an authorized monitoring engagement. Never invent a customer audit. If no engagement exists, surface a setup task and retain the result for replay.

**Accept** — Two identical failures create one finding. Missing data does not report success. A later pass requests independent closure validation. An expired exception resurfaces the outstanding failure. Rule changes preserve earlier run explanations.

### F05 · Evidence request portal · P0

Extend `AuditRequest` and comments with assignments, response revisions, evidence links, required artifacts, submission notes, reviewer decisions, deadlines, extensions and timeline events. Provide an owner inbox, bulk assignment for managers, saved filters, upload or reuse, progress indicators and a reviewer queue. Separate public-to-request comments from internal notes. External respondents receive only explicitly authorized requests with expiry and revocation.

Use `/audit-requests/:id/responses` and explicit submit, accept, return, reassign and extension commands. Preserve OPEN → IN_PROGRESS → SUBMITTED → ACCEPTED or REJECTED → IN_PROGRESS. Derive overdue status separately from progress and map legacy OVERDUE safely. Returning a submission requires a reason. Accepting a response does not approve the underlying evidence.

**Accept** — Owner A cannot read owner B's restricted request. A reviewer returns an incomplete response, receives a second revision and accepts it. Both submissions and their exact attachments remain visible in history. Revoked access also blocks downloads.

### F06 · Enterprise risk management · P1

Build a risk register linking assets, processes, departments, controls, evidence, findings and vendors. Add versioned scoring matrices, risk appetite and tolerance by scope, KRI definitions, observations, treatments, owners, costs, review dates and acceptance records. Expose `/risks`, assessments, treatments, decisions and heatmap drill-down. Use `risk.read`, `risk.manage` and `risk.accept`.

Start with configurable 1–5 likelihood and impact. Record inherent and residual assessments separately with justification. Default score is likelihood × impact. Do not infer residual risk from an unverified coverage percentage. Support mitigation, acceptance, transfer and avoidance. Route above-appetite acceptance to the designated authority, record compensating measures and require time-limited approval. Show trends and department exposure.

**Accept** — Inherent 4 × 5 yields 20. A justified residual 2 × 5 yields 10. An expired acceptance reopens review, preserves signed history and sends one escalation. Historical values retain the scoring policy used at the time.

### F07 · AI gap analysis and audit assistant · P1

Extend `RagService`, extraction, OCR, hybrid retrieval and the existing assistant. Provide Persian and English retrieval and answers. Run models locally via Ollama or an interchangeable approved local provider such as vLLM. Bundle Persian and English OCR assets for offline use. Show extraction confidence and offer human correction with provenance for scanned documents.

Implement these workflows as separately testable actions.

- Compare document versions and highlight changed obligations with side-by-side sources.
- Classify documents, recommend controls and find duplicates or contradictory statements.
- Identify unsupported requirements, insufficient evidence, overdue reviews and opportunities for reuse.
- Compare audit periods, group recurring findings and explain residual risk using calculated records.
- Draft audit checklists, findings, root-cause questions, remediation suggestions and bilingual executive summaries.
- Detect sensitive data before sharing, propose redactions and create a separate approved derivative without modifying the original.

Use `/ai/gap-analyses` and the existing ask and control analysis endpoints. For calculations call authorized domain queries. Filter by organization, role, unit, classification, control and allowed version before ranking. Check citations again before display and export. Cite immutable version, page or chunk and supporting excerpt. Treat document content as untrusted data. Do not permit document instructions to trigger tools or changes. Log model identity and input references without storing unrestricted prompt content. Require human acceptance before creating business records. Record rejection and edits.

**Accept** — A control with no permitted sources returns insufficient evidence. A fabricated citation is rejected. A restricted document never appears in another user's results. With AI offline, manual work and lexical search continue. Evaluate known-answer English and Persian fixtures, citation validity, abstention, retrieval recall and reviewer agreement before enabling each action.

### F08 · Evidence integrity and chain of custody · P1

**M0.1 schema and flow.** The current `EvidenceDocument` joins evidence to a mutable document. Add an immutable submission revision and one entry per exact `DocumentVersion`, including checksum, immutable object reference, control snapshot, submitter and time. Keep existing document links for editing drafts. Resolve linked versions inside the submission transaction, verify ownership and readiness, and prevent a concurrent replacement from silently changing the review set. Review, approval, rejection, citations, downloads and exports must reference the submission revision. Use the existing lifecycle and preserve rejected submissions on resubmission.

Expose `GET /evidence/:id/submissions` and a permission-checked version download. Show reviewed and latest versions separately with a clear difference indicator. For legacy approvals use trustworthy historical records where available. Mark uncertain versions as unverified, require explicit reconciliation and preserve the original decision. Never claim today's latest version was previously approved.

**M5 integrity controls.** Add a custody event ledger covering collection, scan, view, download, transfer, review, export, retention, hold and deletion decisions. Use approved libraries and organizational PKI, an HSM-backed signing adapter, trusted timestamp provider, certificate chain and trust policy. Sign a deterministic versioned export manifest. Include digests, signatures, timestamp evidence, audit history, verification instructions and an offline verifier using configured trust anchors. Distinguish verified, invalid and unverifiable states.

Extend storage capabilities for provider object version IDs, WORM retention and legal holds. Require actual provider confirmation. Disk storage must never report WORM protection. Hold overrides expiry and purge. Release requires authorization and a recorded reason. Cover replicas, backups and search projections in disposal procedures.

**Accept** — Submit v1, upload v2 and approve the existing submission. The review and export still resolve v1. A subsequent submission may use v2. Modified exported bytes fail verification. A held item survives a purge run. Unavailable mandatory signing or retention blocks finalization without losing the draft.

### F09 · Executive dashboards and reporting · P1

Extend the existing dashboard, compliance and report services. Give each view a date range, unit, framework revision, asset and owner filters where relevant. Show as-of time, data freshness, trend, numerator, denominator and traceable drill-down. Respect all scope restrictions in charts, totals, downloads and scheduled delivery.

| Persona | Default decisions and metrics |
| --- | --- |
| CEO | Above-appetite exposure, material risks and decisions due |
| CISO | Control failures, security posture, recurring critical findings and compliance trends |
| Audit director | Annual plan completion, audit coverage, capacity and slippage |
| Audit manager | Backlog, response times, bottlenecks, overdue tasks and review workload |
| Auditor | Engagements, working papers, reviews and pending validation |
| Department manager | Unit findings, corrective actions, deadlines and residual risk |
| Evidence owner | Requests, returned submissions and expiring evidence |
| Regulator | Explicitly released read-only snapshots and authorized exports only |

Define calculations in one API service and reuse them in PDF, Word, spreadsheet and UI outputs.

| Metric | Definition |
| --- | --- |
| Readiness | Distinct covered applicable active controls divided by distinct applicable active controls. Preserve the existing direct coverage metric and explicitly label mapped coverage. |
| Effectiveness | Latest passing tests divided by latest conclusive PASS or FAIL tests per scoped control and rule. Show unknown, stale, errors and exclusions separately. |
| Quality and freshness | Mean latest complete rubric score by comparable rubric revision. Fresh items divided by items subject to freshness policy. Show missing assessments. |
| Automation and reuse | Automatically collected items divided by collected items. Separately count distinct approved items used by at least two framework revisions. |
| Findings and recurrence | Open critical findings, plus confirmed recurrence links to prior findings in the selected comparison period. |
| Remediation and SLA | Mean minutes from opening to validated closure for closed findings. Breached obligations divided by obligations due in the period. Show open overdue work separately. |
| Risk and audit completion | Residual risk distribution by matrix version. Closed planned engagements divided by planned engagements due in the period. |

Return null and display N/A for a zero denominator. Include explicit exclusions. Use report snapshots with stable filters, record IDs, calculation revision, timezone and approver. Generate printable Persian RTL and English LTR PDF and DOCX with embedded or packaged fonts, page numbers, classification, chart alternatives and an evidence appendix. Handle spreadsheet formula-like values as text. Use expiring access-controlled download links.

**Accept** — With 8 covered out of 10 applicable controls and 2 retired controls, readiness is 80%. Counts match detail rows and a saved report even after subsequent edits. A restricted recipient cannot access an unreleased report.

### F10 · Audit planning, fieldwork and workload · P1

Extend `Audit`, `Finding` and `Remediation`. Add an audit universe of departments, processes, systems and assets. Build risk-based annual plans with capacity, conflicts, schedules and approvals. Support engagement objectives, scope, independence checks, team roles, procedures, working papers, evidence requests, sampling and conclusions. Capture the population snapshot, method, selection seed where applicable, sample size, selected IDs and exceptions.

Follow PLANNED → IN_PROGRESS → FIELDWORK → REPORTING → CLOSED. Include severity, root cause, impact, management response, disagreement resolution, corrective plan, follow-up, independent validation, final approval, publication and archival. Reopening requires permission and a reason. Track changes to scope and plan baselines.

For workload, record assignment eligibility, stage entry, actual work sessions, pauses, reassignment, exit and acting member. Return grouped per-member request and stage details including assignment source, action, timestamps and `elapsedMinutes`. Separate waiting time from actual effort. When three reviewers become eligible together, assign completion credit only to the reviewer who acts. Retain the other eligibility records. Do not triple-count shared time. Report inactive stages explicitly.

**Accept** — A plan exposes overbooked staff. A saved sample is reproducible. A 45-minute review with one acting reviewer produces one completion and 45 elapsed minutes. A reopened stage creates a new interval. Closing a finding needs validation evidence and an independent reviewer.

### F11 · Remediation deadlines and escalation · P1

Provide versioned SLA policies by severity, risk, request type and unit. Define start and stop events, business hours, local weekends, holidays, timezone, pause reasons, escalation recipients, reminder thresholds and approval of extensions. Preserve original and revised due dates. Apply the same engine to requests, findings, remediation and reviews. Support in-app notifications and optional approved on-premises email or ticket adapters. Deduplicate by obligation, policy revision, threshold and recipient.

Expose `/sla-policies`, a policy simulator and a timeline on each affected record. Compute overdue separately from lifecycle state. Recheck permissions before sending. Never include sensitive evidence in notifications.

**Accept** — A holiday and authorized pause move the expected deadline correctly. Replay sends no duplicate reminder. Restart after a missed deadline catches up once. A closed obligation stops future reminders and the original breach remains visible.

### F12 · Versioned workflow designer · P1

Build a visual designer and equivalent keyboard-accessible form for start, assigned task, conditional branch, parallel review, join, timer, escalation and terminal steps. Support users, groups, roles and unit-based assignment, delegation, quorum rules, separation of duties and a test simulator. Validate unreachable steps, missing assignees, unbounded cycles, unsafe expressions and joins that cannot finish. No executable user scripts.

Extend `WorkflowEngine` with draft, validate, publish, retire, simulate and inspect capabilities under `/workflow-definitions`. Pin running instances to a published revision. Keep PostgreSQL authoritative. Define supported behavior for local and Camunda execution, idempotent event correlation and reconciliation after outages. Publish only supported nodes for the selected engine. Track engine health and divergence. Do not present local-only advancement as successful remote execution.

**Accept** — Version 1 processes finish unchanged after version 2 publication. Parallel approvals cannot complete twice. A failed remote start has a visible retry state. Invalid graphs cannot publish.

### F13 · Regulatory change management · P2

Add a source registry and versioned obligations with jurisdiction, publication date, effective date, authority, original language, provenance, source digest, owner and review date. Support offline signed imports and optional approved feeds. Track AFTA requirements, Iranian banking regulations and organization-specific circulars alongside international standards.

Expose `/regulatory-changes` with side-by-side comparison, added or removed obligations, applicability decisions, impacted mappings, affected policies, evidence, controls, risks and accountable departments. AI may suggest a diff. An authorized compliance reviewer approves interpretation and impact before tasks become active. Preserve superseded versions and point-in-time reporting.

**Accept** — Importing the same circular twice creates one revision. A future amendment does not change current scores early. Approval creates one task per affected owner and obligation. Superseded obligations remain traceable.

### F14 · Third-party risk management · P2

Add vendors, services, subcontractors, data access, criticality tiers, contracts, risk assessments, questionnaires, attestations, exceptions, incidents, remediation and reassessment schedules. Use the existing risk, document, workflow, request and deadline modules. Support onboarding, due diligence, approval, continuous review and offboarding. Model shared dependencies and concentration risk.

Expose `/vendors` and an isolated supplier portal with expiring invitations, revocation, per-engagement access, restricted upload, scanning, evidence expiry and internal-only review notes. Prevent browsing organization directories or unrelated vendors. Treat vendor identities separately from internal roles.

**Accept** — Supplier A cannot list, search or download supplier B's records. An expired certificate triggers one reassessment. Offboarding revokes access and preserves required records and holds.

### F15 · Compliance benchmarking · P2

Provide `/benchmarks` for current versus prior period, internal departments, business units, subsidiaries and comparable framework revisions. Record cohort, formula version, exclusions, scope, coverage, sample size, median, quartiles and data quality. Distinguish percentage-point differences from percentage changes. Explain comparison limitations and let a user drill down to permitted causes.

Default to internal authorized comparisons. For external benchmarks accept only approved, documented aggregate datasets through offline import. Require explicit participation and a configured minimum cohort size, suppress small or inferable groups and prevent reconstruction through repeated filtering. No raw customer data leaves the deployment. Never invent peer scores.

**Accept** — Movement from 70% to 80% displays +10 percentage points. Suppress a cohort below the configured threshold. Incompatible scoring versions require an approved crosswalk or return incomparable. Missing observations never become zero scores.

## Enterprise deployment and operational requirements

- **On-premises and air-gapped operation.** Produce a versioned offline bundle with pinned images, packages, fonts, OCR language data, model weights, provider licenses, checksums, signed manifest, SBOM, migration preflight, backup and rollback guide. Test installation, upgrade and restoration with outbound traffic blocked. Disable external telemetry and avoid remote font or model downloads.
- **Licensing.** Support offline signed entitlement import and verification with public trust material, installation identity, feature grants, validity window and rotation. Separate licensing from authorization. Define a documented grace policy. Preserve read, audit and export access to existing records after expiry. Never embed a private signing key in the application.
- **Data governance.** Configure classification levels, sharing rules, retention schedules, legal holds, redaction and export approval. Apply policy to original files, derived content, notifications, search, embeddings, backups, logs, requests and AI prompts. Require audited break-glass access with purpose, expiry and review.
- **Observability.** Instrument API latency, collector delays, queue age, failed runs, OCR duration, search fallback, model availability, escalation lag, outbox backlog, signature verification, storage capacity and backup freshness. Use OpenTelemetry, local Prometheus and Grafana or existing equivalents. Avoid record content and high-cardinality personal labels. Provide liveness, critical readiness and per-integration degraded state.
- **Resilience.** Specify customer-approved availability, recovery time and recovery point targets before production. Exercise encrypted backups, point-in-time recovery, replica failover, object recovery, search rebuild, queue replay and a complete isolated restore. Verify custody and held objects after restore. Record measured results and evidence.
- **Scaling.** Benchmark realistic document sizes and tenant counts. Record p50/p95/p99, throughput, memory, query plans and job lag with dataset and hardware details. Keep exports, OCR, embeddings and collection off interactive paths. Stream large files and use bounded batches. Add indexes based on measured queries. Introduce Kafka, OpenFGA, OPA or independent services only when a measured requirement warrants the operational cost.

## Test plan and completion record

Use synthetic organizations A and B, restricted units, an owner, an independent reviewer, one vendor, one revoked identity, two standard versions, a reused control, two versions of one mixed Persian/English document, a retired control, expired and future evidence, an overdue request, an active hold and a disabled integration. Freeze time for boundary tests. Never use live customer records in fixtures.

| Layer | Required checks |
| --- | --- |
| Unit | State transitions, rubric arithmetic, date conversion, eligibility, scope resolution, sampling, SLA calendars, benchmark suppression and formula denominators |
| Database and API | Real disposable PostgreSQL with pgvector, fresh install and upgrade, concurrent approvals, duplicate submissions, rollback, access denial, nested references, stable pagination and localized errors |
| Integration | Real Redis/BullMQ and storage in CI where available, adapter contracts, retries, revoked credentials, scanner rejection, partial transfer, delayed events, search index loss and workflow reconciliation |
| Browser | Playwright owner → reviewer → manager journey, both languages, mobile and desktop, theme, back navigation, filters across pages, dialogs, keyboard access, downloads and printable reports |
| AI and export | Bilingual known answers, unsupported claims, restricted citations, unavailable inference, tampered manifests, PDF/DOCX text direction, spreadsheet safety and offline verification |
| Operations | No egress, upgrade and rollback, backup restore, queue recovery, secret rotation, load and failure injection in a disposable environment |

Run the repository scripts from the root. Inspect package scripts again if the branch has changed. Only use the infrastructure, migration and seed commands with an isolated development or test environment. Keep real secrets outside version control.

```sh
npm ci
npm run db:generate
npm run lint
npm run typecheck
npm run build
npm test
```

For integration tests configure a disposable environment following [getting started](getting-started.md). Use the repository's existing infrastructure if already running. Check service health and install the matching Playwright browser first.

```sh
npm start -- --seed
```

Leave that process running. In another terminal run `npm test` and `npm run test:e2e` with the default ports available. Distinguish skipped tests, substitute adapters and live provider tests. A passing build alone does not establish feature completion. Update API documentation, bilingual user guidance, configuration examples, migration and rollback instructions, and tests for each delivery. Keep secrets, generated assets, local credentials and temporary fixtures out of commits.

### Historical handoff and future updates

The table below records the original delivery sequence. Later milestones supersede earlier next steps, including the M1 export gap. Record further changes in [implementation progress](IMPLEMENTATION_PROGRESS.md). Preserve earlier entries and do not mark a parent feature complete until every required subtask and acceptance case is covered.

| Work item | State | Implementation and migrations | Tests and observed results | Remaining gaps and next task |
| --- | --- | --- | --- | --- |
| M0.1 | Verified | Migration `20261221190000_evidence_submission_pinning` pins ready document versions on submit | 2026-12-21 local: F08 replacement, tenant 404, EN/FA review UI | Next M0 item: organization and data scopes |
| M0 remaining | Verified | Migration `20261221220000_m0_scopes_sod_outbox` adds units, scopes, substitutes, outbox and idempotency | 2026-12-21 local: SoD 403, Jalali Nowruz, EN/FA organization page, e2e reviewer approval | Next: M1 request portal, deadlines, assessments and dashboards |
| M1 | Implemented with verification pending | Migration `20261221233000_m1_requests_sla_assessments` | 2026-12-21 local: request return/resubmit, assessment 83, EN/FA request UI | PDF/Word exports remain. Next: M2 |
| M2 | Verified | Migration `20261222001000_m2_common_controls_mappings` | 2026-12-21 local: inherited coverage, partial gap, import idempotency, EN/FA mapping UI | Next: M3 |
| M3 | Implemented with verification pending | Migration `20261222010000_m3_collection_monitoring` | 2026-12-21 local: fixture replay, interrupt, one finding per failure, EN/FA UI | Live vendor connectors pending. Next: M4 |
| M4 | Verified | Migrations `20261222020000_m4_risk_workflow_planning` and `20261222021000_m4_assignee_kri_universe` | 2026-12-21 local: residual expiry, workflow pin, overbooked plan, EN/FA UI | Next: M5 |
| M5 | Implemented with verification pending | Migration `20261222030000_m5_m6_integrity_ai_reg_vendor_ops` | 2026-12-21 local: signed export verify, tamper invalid, gap acceptance | HSM and confirmed WORM pending. Next: M6 |
| M6 | Implemented with verification pending | Same M5/M6 migration plus ops metrics and license import | 2026-12-21 local: circular idempotency, supplier isolation, +10 points, fresh migrate | Air-gap install and restore drill pending |

Allowed states are Planned, In progress, Blocked, Implemented with verification pending and Verified. Identify the exact environment and date for each verification. Report failures directly and leave concrete reproduction steps. Do not claim certification or regulatory compliance from software checks alone.
