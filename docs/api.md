# API

Base URL: `http://localhost:3000/api/v1`  
OpenAPI UI: `http://localhost:3000/api/docs`

Send `Authorization: Bearer <access token>` on every route except `/health` and `/ready`.

Optional language headers:

- `Accept-Language: en` or `fa`
- `X-Language: en` or `fa`

List routes accept `page` and `pageSize`. Default `pageSize` is 25, maximum 100. The web app requests 10. The response is `{ items, total, page, pageSize, pageCount }`.

Errors use `{ error: { message } }`.

## Auth

| Method | Path | Permission |
|---|---|---|
| GET | `/auth/me` | signed in |

## Catalog

| Method | Path | Permission |
|---|---|---|
| GET | `/standards` | `control.read` |
| GET | `/standards/:id` | `control.read` |
| POST | `/standards` | `control.manage` |
| POST | `/standards/:id/requirements` | `control.manage` |
| GET | `/controls` | `control.read` |
| GET | `/controls/:id` | `control.read` |
| POST | `/controls` | `control.manage` |

## Documents

| Method | Path | Permission |
|---|---|---|
| GET | `/documents` | `document.read` |
| GET | `/documents/:id` | `document.read` |
| POST | `/documents` | `document.manage` |
| POST | `/documents/:id/versions` | `document.manage` |
| GET | `/documents/:id/download` | `document.read` |

Uploads are `multipart/form-data` with field `file` and, on create, `title`.

## Evidence

| Method | Path | Permission |
|---|---|---|
| GET | `/evidence` | `evidence.read` |
| GET | `/evidence/:id` | `evidence.read` |
| GET | `/evidence/:id/submissions` | `evidence.read` |
| GET | `/evidence/:id/export` | `evidence.read` |
| GET | `/evidence/:id/submissions/:submissionId/documents/:versionId/download` | `evidence.read` |
| POST | `/evidence` | `evidence.create` |
| PATCH | `/evidence/:id` | `evidence.update` |
| POST | `/evidence/:id/controls` | `evidence.update` |
| POST | `/evidence/:id/documents` | `evidence.update` |
| POST | `/evidence/:id/submit` | `evidence.submit` |
| POST | `/evidence/:id/approve` | `evidence.approve` |
| POST | `/evidence/:id/reject` | `evidence.reject` |
| POST | `/evidence/:id/reconcile` | `evidence.approve` |

Submit pins the current ready `DocumentVersion` of each attached file, the checksum, the storage key, and a snapshot of mapped controls. Later replacements do not change that review set. `GET /evidence/:id` returns `currentSubmission`, `latestDocuments`, `versionDifference`, and `reviewIntegrity`. Legacy non-draft records migrated without a proven historical version are `UNVERIFIED`. Reconciliation records a note and leaves the original decision unchanged.

Approve and reject refuse the owner or submitter with 403 unless a recorded substitute is active. Retriable submit, approve and reject commands accept `Idempotency-Key`. A replay with the same body returns the original result. A reused key with a different body returns 409.

Date-only filters and deadlines accept Gregorian `YYYY-MM-DD` or Jalali `YYYY-MM-DD` / `YYYY/MM/DD`, including Persian digits.

## Audits and findings

| Method | Path | Permission |
|---|---|---|
| GET | `/audits` | `audit.read` |
| GET | `/audits/:id` | `audit.read` |
| POST | `/audits` | `audit.create` |
| PATCH | `/audits/:id` | `audit.update` |
| POST | `/audits/:id/requests` | `audit.update` |
| PATCH | `/audit-requests/:id` | `audit.update` |
| POST | `/audit-requests/:id/comments` | `audit.update` |
| POST | `/audits/:id/findings` | `audit.update` |
| GET | `/findings` | `audit.read` |
| GET | `/findings/:id` | `audit.read` |
| POST | `/findings/:id/remediations` | `audit.update` |
| PATCH | `/remediations/:id` | `audit.update` |

## Search, assistant, reports

| Method | Path | Permission |
|---|---|---|
| GET | `/search` | `search.read` |
| POST | `/ai/ask` | `ai.use` |
| POST | `/ai/controls/:id/analyze` | `ai.use` |
| GET | `/compliance/dashboard` | `control.read` |
| GET | `/reports/readiness` | `report.generate` |
| GET | `/reports/analytics` | `report.generate` |

## Notifications and administration

| Method | Path | Permission |
|---|---|---|
| GET | `/notifications` | signed in |
| POST | `/notifications/:id/read` | signed in |
| GET | `/admin/users` | `admin.manage` |
| GET | `/admin/roles` | `admin.manage` |
| PATCH | `/admin/users/:id/roles` | `admin.manage` |
| GET | `/admin/audit-logs` | `admin.manage` |
| POST | `/admin/reindex` | `admin.manage` |
| GET | `/admin/outbox` | `admin.manage` |
| POST | `/admin/outbox/:id/replay` | `admin.manage` |
| GET | `/organization/units` | `admin.manage` |
| POST | `/organization/units` | `admin.manage` |
| PATCH | `/organization/units/:id` | `admin.manage` |
| POST | `/organization/units/:id/members` | `admin.manage` |
| GET | `/organization/classifications` | `control.read` |
| GET | `/organization/assets` | `admin.manage` |
| POST | `/organization/assets` | `admin.manage` |
| GET | `/organization/delegations` | `admin.manage` |
| POST | `/organization/delegations` | `admin.manage` |
| GET | `/organization/substitutes` | `admin.manage` |
| POST | `/organization/substitutes` | `admin.manage` |

## Health

| Method | Path | Permission |
|---|---|---|
| GET | `/health` | public |
| GET | `/ready` | public |

## Requests, SLA, assessments and reports

| Method | Path | Permission |
|---|---|---|
| GET | `/audit-requests` | `audit.read` |
| GET | `/audit-requests/:id` | `audit.read` |
| POST | `/audit-requests/:id/responses` | `audit.read` |
| POST | `/audit-requests/:id/submit` | `audit.read` |
| POST | `/audit-requests/:id/accept` | `audit.update` |
| POST | `/audit-requests/:id/return` | `audit.update` |
| POST | `/audit-requests/:id/reassign` | `audit.update` |
| POST | `/audit-requests/:id/extensions` | `audit.read` |
| GET | `/sla-policies` | `audit.read` |
| POST | `/sla-policies/simulate` | `audit.read` |
| POST | `/evidence/:id/assessments` | `evidence.read` |
| GET | `/evidence/:id/assessments` | `evidence.read` |
| GET | `/reports/personas/:persona` | `report.generate` |
| POST | `/reports/snapshots` | `report.generate` |
| GET | `/reports/snapshots/:id/export` | `report.generate` |

Restricted requests return 404 to anyone except the owner and audit managers. Overdue is derived from the due date and is independent of lifecycle status. Accepting a response does not approve the underlying evidence.

## Common controls and framework mappings

| Method | Path | Permission |
|---|---|---|
| GET | `/common-controls` | `control.read` |
| POST | `/common-controls` | `control.manage` |
| GET | `/common-controls/:id` | `control.read` |
| POST | `/common-controls/:id/evidence` | `control.manage` |
| GET | `/framework-mappings` | `control.read` |
| POST | `/framework-mappings` | `control.manage` |
| POST | `/framework-mappings/:id/approve` | `control.manage` |
| POST | `/framework-mappings/:id/retire` | `control.manage` |
| GET | `/framework-mappings/coverage` | `control.read` |
| GET | `/framework-mappings/reuse` | `control.read` |
| GET | `/framework-mappings/impact` | `control.read` |
| POST | `/applicability` | `control.manage` |
| GET | `/framework-imports/fixtures` | `control.read` |
| POST | `/framework-imports/preview` | `control.manage` |
| POST | `/framework-imports/:id/validate` | `control.manage` |
| POST | `/framework-imports/:id/approve` | `control.manage` |
| POST | `/framework-imports/:id/activate` | `control.manage` |

Only an approved full applicable mapping can inherit coverage. A partial mapping leaves the gap open. Retiring one mapping changes only that target. Framework fixtures are synthetic and do not include licensed official text. Importing the same fixture twice returns the existing revision.

## Connectors and control tests

| Method | Path | Permission |
|---|---|---|
| GET | `/connectors/catalog` | `collection.read` |
| GET | `/connectors` | `collection.read` |
| POST | `/connectors` | `connector.manage` |
| POST | `/connectors/:id/test` | `connector.manage` |
| POST | `/connectors/:id/enable` | `connector.manage` |
| POST | `/connectors/:id/runs` | `collection.run` |
| GET | `/collection-runs` | `collection.read` |
| GET | `/control-tests` | `controltest.read` |
| POST | `/control-tests` | `controltest.manage` |
| POST | `/control-tests/:id/simulate` | `controltest.read` |
| POST | `/control-tests/:id/execute` | `controltest.manage` |

Connectors default off. Fixture adapters cover batches A–D. Live vendor verification is pending until approved endpoints exist. Missing monitoring inputs return UNKNOWN. Two identical failures reuse one finding on the Continuous monitoring engagement.

## Risk, workflows and planning

| Method | Path | Permission |
|---|---|---|
| GET | `/risks` | `risk.read` |
| POST | `/risks` | `risk.manage` |
| GET | `/risks/heatmap` | `risk.read` |
| POST | `/risks/:id/assessments` | `risk.manage` |
| POST | `/risks/:id/acceptances` | `risk.accept` |
| GET | `/kris` | `risk.read` |
| GET | `/workflow-definitions` | `audit.read` |
| POST | `/workflow-definitions/:id/instances` | `workflow.manage` |
| POST | `/workflow-instances/:id/tasks/:stepId/complete` | `audit.read` |
| GET | `/audit-universe` | `audit.read` |
| POST | `/annual-plans/:id/engagements` | `audit.plan` |
| POST | `/samples` | `audit.plan` |
| POST | `/findings/:id/close` | `audit.update` |

Inherent 4 × 5 scores 20. Residual 2 × 5 scores 10. An expired acceptance reopens review, writes one escalation and adds the residual score to the audit universe. Workflow instances stay pinned to the published revision that started them.

## Integrity, AI, regulatory change, vendors and operations

| Method | Path | Permission |
|---|---|---|
| POST | `/integrity/exports` | `integrity.manage` |
| GET | `/integrity/exports/:id/verify` | `integrity.read` |
| POST | `/integrity/holds` | `integrity.manage` |
| POST | `/ai/gap-analyses` | `ai.use` |
| POST | `/evidence/:id/assessments/suggest` | `ai.use` |
| POST | `/regulatory-changes/import` | `regulatory.manage` |
| POST | `/regulatory-changes/:id/approve` | `regulatory.manage` |
| GET | `/vendors` | `vendor.read` |
| GET | `/supplier/portal` | supplier invitation token |
| POST | `/benchmarks` | `benchmark.read` |
| GET | `/ops/metrics` | `ops.read` |
| GET | `/reports/snapshots/:id/export.pdf` | `report.generate` |
| GET | `/reports/snapshots/:id/export.docx` | `report.generate` |

Disk storage never reports WORM. A held item is excluded from purge. Supplier A cannot read supplier B. Benchmark movement from 70 to 80 is +10 percentage points.
