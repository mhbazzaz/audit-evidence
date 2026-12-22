# API reference

Use the API origin printed by the launcher. The default base is `http://localhost:3000/api/v1`. [Swagger UI](http://localhost:3000/api/docs) is mounted separately at `/api/docs`. Paths in the tables are relative to the versioned base. Replace each `:id` or other named parameter with its value.

## Calling the API

- Use `Authorization: Bearer <access token>` for application routes. [Keycloak](keycloak.md) issues the token. The API resolves the local user and checks the listed permission and record scope. Multiple permission codes require all listed grants.
- Health and readiness are public. The two supplier routes use `X-Supplier-Token` from an invitation instead of the application token. Keep the token out of URLs and logs.
- The web client sends `Accept-Language` and `X-Language` with `en` or `fa`. Stored titles and document text retain their original language.
- JSON errors include `error.status`, `error.message` and `error.correlationId`. Check the token and local account on 401, permissions on 403 and record scope on 404. Investigate stale state or a conflicting idempotency key on 409.

With a valid `ACCESS_TOKEN` in your shell, test the current user and search with

```sh
BASE="${API_PUBLIC_URL:-http://localhost:3000}/api/v1"
curl -fsS "$BASE/ready"
curl -fsS -H "Authorization: Bearer $ACCESS_TOKEN" "$BASE/auth/me"
curl -fsSG -H "Authorization: Bearer $ACCESS_TOKEN" --data-urlencode "q=policy" --data "pageSize=10" "$BASE/search"
```

## Response and workflow details

| Area | Behavior |
| --- | --- |
| Lists | Endpoints using [pagination](../apps/api/src/common/pagination.ts) accept one-based `page` and `pageSize` (default 25, max 100). Responses include `items`, `total`, `page`, `pageSize` and `pageCount`. The web list helper requests 10. Some endpoints return arrays or individual objects. |
| Search | A missing, empty or whitespace-only `q` lists visible text chunks directly from PostgreSQL, ordered by version ID and chunk index. The total counts chunks, not distinct documents. A nonempty query ranks up to 100 matches before paging. |
| Upload | Use multipart form data with a `file` part and a `title` for a new document. Wait for processing before submission. |
| Submission | Submit pins document versions, checksums, storage keys and mapped controls. Review downloads identify both the submission and version. Reconciliation records a note for legacy snapshots. |
| Retries | For evidence submit, approve and reject, reuse the same `Idempotency-Key` for retries of one operation with the same body. Use a fresh key for a new decision. |
| Dates | Date-only fields handled by the shared parser accept Gregorian dates and Jalali input, including Persian digits. Use ISO timestamps for instant fields such as invitation expiry. |
| Requests | Overdue is independent of request status. Accepting a response leaves the evidence approval decision separate. |
| Reports | Snapshot exports use the saved snapshot ID. CSV, PDF and DOCX have separate routes. Scope is checked on access. |
| Operations | Read the JSON `status` from readiness. A successful license request may have an empty body when no license is installed. Treat that as absence. Surface HTTP errors separately. |

## Route index

The tables reflect the [main controller](../apps/api/src/http/api.controller.ts), [enterprise controller](../apps/api/src/http/enterprise.controller.ts) and [health controller](../apps/api/src/health/health.controller.ts). For request fields and response types, inspect the handler and the running API's Swagger UI.

### Health and profile

| Method | Path | Access |
| --- | --- | --- |
| GET | `/health` | Public |
| GET | `/ready` | Public |
| GET | `/auth/me` | Signed in |

### Standards and controls

| Method | Path | Access |
| --- | --- | --- |
| GET | `/standards` | `control.read` |
| GET | `/standards/:id` | `control.read` |
| POST | `/standards` | `control.manage` |
| POST | `/standards/:id/requirements` | `control.manage` |
| GET | `/controls` | `control.read` |
| GET | `/controls/:id` | `control.read` |
| POST | `/controls` | `control.manage` |
| GET | `/common-controls` | `control.read` |
| POST | `/common-controls` | `control.manage` |
| GET | `/common-controls/:id` | `control.read` |
| POST | `/common-controls/:id/evidence` | `control.manage` |
| GET | `/framework-mappings` | `control.read` |
| POST | `/framework-mappings` | `control.manage` |
| POST | `/framework-mappings/:id/approve` | `control.manage` |
| POST | `/framework-mappings/:id/retire` | `control.manage` |
| GET | `/framework-mappings/reuse` | `control.read` |
| GET | `/framework-mappings/coverage` | `control.read` |
| GET | `/framework-mappings/impact` | `control.read` |
| POST | `/applicability` | `control.manage` |
| GET | `/framework-imports/fixtures` | `control.read` |
| GET | `/framework-imports` | `control.read` |
| POST | `/framework-imports/preview` | `control.manage` |
| GET | `/framework-imports/:id/diff` | `control.read` |
| POST | `/framework-imports/:id/validate` | `control.manage` |
| POST | `/framework-imports/:id/approve` | `control.manage` |
| POST | `/framework-imports/:id/activate` | `control.manage` |
| POST | `/framework-imports/:id/retire` | `control.manage` |

### Documents and evidence

| Method | Path | Access |
| --- | --- | --- |
| GET | `/documents` | `document.read` |
| GET | `/documents/:id` | `document.read` |
| POST | `/documents` | `document.manage` |
| POST | `/documents/:id/versions` | `document.manage` |
| GET | `/documents/:id/download` | `document.read` |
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
| POST | `/evidence/:id/assessments` | `evidence.read` |
| GET | `/evidence/:id/assessments` | `evidence.read` |
| POST | `/evidence/:id/assessments/suggest` | `ai.use` |
| GET | `/quality-rubrics` | `evidence.read` |

### Audits and requests

| Method | Path | Access |
| --- | --- | --- |
| GET | `/audits` | `audit.read` |
| GET | `/audits/:id` | `audit.read` |
| POST | `/audits` | `audit.create` |
| PATCH | `/audits/:id` | `audit.update` |
| POST | `/audits/:id/requests` | `audit.update` |
| POST | `/audits/:id/findings` | `audit.update` |
| POST | `/audit-requests/:id/comments` | `audit.read` |
| PATCH | `/audit-requests/:id` | `audit.update` |
| GET | `/audit-requests` | `audit.read` |
| GET | `/audit-requests/:id` | `audit.read` |
| POST | `/audit-requests/:id/responses` | `audit.read` |
| POST | `/audit-requests/:id/submit` | `audit.read` |
| POST | `/audit-requests/:id/accept` | `audit.update` |
| POST | `/audit-requests/:id/return` | `audit.update` |
| POST | `/audit-requests/:id/reassign` | `audit.update` |
| POST | `/audit-requests/:id/extensions` | `audit.read` |
| POST | `/audit-requests/:id/extensions/:extensionId/approve` | `audit.update` |
| GET | `/sla-policies` | `audit.read` |
| POST | `/sla-policies` | `admin.manage` |
| GET | `/sla-policies/holidays` | `audit.read` |
| POST | `/sla-policies/holidays` | `admin.manage` |
| POST | `/sla-policies/simulate` | `audit.read` |
| POST | `/sla-policies/tick` | `admin.manage` |
| GET | `/findings` | `audit.read` |
| GET | `/findings/:id` | `audit.read` |
| POST | `/findings/:id/remediations` | `audit.update` |
| POST | `/findings/:id/close` | `audit.update` |
| PATCH | `/remediations/:id` | `audit.update` |

### Search and analysis

| Method | Path | Access |
| --- | --- | --- |
| GET | `/search` | `search.read` |
| POST | `/ai/ask` | `ai.use` |
| POST | `/ai/controls/:id/analyze` | `ai.use` |
| POST | `/ai/suggestions/:id/accept` | `evidence.approve` |
| POST | `/ai/suggestions/:id/reject` | `evidence.approve` |
| GET | `/ai/gap-analyses` | `ai.use` |
| POST | `/ai/gap-analyses` | `ai.use` |
| POST | `/ai/gap-analyses/:id/accept` | `ai.use` |
| POST | `/ai/gap-analyses/:id/reject` | `ai.use` |
| GET | `/compliance/dashboard` | `control.read` |

### Reports and comparisons

| Method | Path | Access |
| --- | --- | --- |
| GET | `/reports/readiness` | `report.generate` |
| GET | `/reports/analytics` | `report.generate` |
| GET | `/reports/personas/:persona` | `report.generate` |
| POST | `/reports/snapshots` | `report.generate` |
| GET | `/reports/snapshots/:id/export` | `report.generate` |
| GET | `/reports/snapshots/:id/export.pdf` | `report.generate` |
| GET | `/reports/snapshots/:id/export.docx` | `report.generate` |
| GET | `/benchmarks` | `benchmark.read` |
| POST | `/benchmarks` | `benchmark.read` |

### Collection and monitoring

| Method | Path | Access |
| --- | --- | --- |
| GET | `/connectors/catalog` | `collection.read` |
| GET | `/connectors` | `collection.read` |
| POST | `/connectors` | `connector.manage` |
| POST | `/connectors/:id/test` | `connector.manage` |
| POST | `/connectors/:id/enable` | `connector.manage` |
| POST | `/connectors/:id/disable` | `connector.manage` |
| POST | `/connectors/:id/rotate` | `connector.manage` |
| POST | `/connectors/:id/schedule` | `connector.manage` |
| POST | `/connectors/:id/runs` | `collection.run` |
| GET | `/collection-runs` | `collection.read` |
| GET | `/collection-runs/:id` | `collection.read` |
| POST | `/collection-runs/:id/cancel` | `collection.run` |
| GET | `/collectors` | `collection.read` |
| POST | `/collectors` | `connector.manage` |
| POST | `/collectors/:id/revoke` | `connector.manage` |
| GET | `/control-tests` | `controltest.read` |
| POST | `/control-tests` | `controltest.manage` |
| POST | `/control-tests/:id/simulate` | `controltest.read` |
| POST | `/control-tests/:id/execute` | `controltest.manage` |
| GET | `/control-tests/:id/runs` | `controltest.read` |
| POST | `/control-tests/:id/exceptions` | `controltest.manage` |

### Risk and audit planning

| Method | Path | Access |
| --- | --- | --- |
| GET | `/risks` | `risk.read` |
| POST | `/risks` | `risk.manage` |
| GET | `/risks/heatmap` | `risk.read` |
| POST | `/risks/expire-tick` | `admin.manage` |
| GET | `/risks/:id` | `risk.read` |
| POST | `/risks/:id/assessments` | `risk.manage` |
| POST | `/risks/:id/treatments` | `risk.manage` |
| POST | `/risks/:id/acceptances` | `risk.accept` |
| GET | `/kris` | `risk.read` |
| POST | `/kris` | `risk.manage` |
| POST | `/kris/:id/observations` | `risk.manage` |
| GET | `/audit-universe` | `audit.read` |
| POST | `/audit-universe` | `audit.plan` |
| GET | `/annual-plans` | `audit.read` |
| POST | `/annual-plans` | `audit.plan` |
| GET | `/annual-plans/:id` | `audit.read` |
| POST | `/annual-plans/:id/engagements` | `audit.plan` |
| POST | `/samples` | `audit.plan` |
| GET | `/workload` | `audit.read` |
| POST | `/workload` | `audit.update` |
| POST | `/workload/:id/complete` | `audit.update` |
| POST | `/workload/:id/reopen` | `audit.update` |

### Workflow design and execution

| Method | Path | Access |
| --- | --- | --- |
| GET | `/workflow-definitions` | `audit.read` |
| POST | `/workflow-definitions` | `workflow.manage` |
| POST | `/workflow-definitions/validate` | `audit.read` |
| POST | `/workflow-definitions/:id/revisions` | `workflow.manage` |
| POST | `/workflow-definitions/:id/revisions/:revisionId/publish` | `workflow.manage` |
| POST | `/workflow-definitions/:id/revisions/:revisionId/simulate` | `audit.read` |
| POST | `/workflow-definitions/:id/instances` | `workflow.manage` |
| GET | `/workflow-instances` | `audit.read` |
| GET | `/workflow-instances/:id` | `audit.read` |
| POST | `/workflow-instances/:id/retry-remote` | `workflow.manage` |
| POST | `/workflow-instances/:id/tasks/:stepId/complete` | `audit.read` |

### Integrity and regulatory change

| Method | Path | Access |
| --- | --- | --- |
| GET | `/integrity/ledger` | `integrity.read` |
| GET | `/integrity/holds` | `integrity.read` |
| POST | `/integrity/holds` | `integrity.manage` |
| POST | `/integrity/holds/:id/release` | `integrity.manage` |
| POST | `/integrity/exports` | `integrity.manage` |
| GET | `/integrity/exports/:id/verify` | `integrity.read` |
| POST | `/integrity/verify-offline` | `integrity.read` |
| POST | `/integrity/purge` | `integrity.manage` |
| GET | `/integrity/capabilities` | `integrity.read` |
| GET | `/regulatory-changes` | `regulatory.read` |
| GET | `/regulatory-changes/current` | `regulatory.read` |
| POST | `/regulatory-changes/import` | `regulatory.manage` |
| POST | `/regulatory-changes/:id/approve` | `regulatory.manage` |

### Vendors and supplier access

| Method | Path | Access |
| --- | --- | --- |
| GET | `/vendors` | `vendor.read` |
| POST | `/vendors` | `vendor.manage` |
| POST | `/vendors/:id/records` | `vendor.manage` |
| POST | `/vendors/:id/invitations` | `vendor.manage` |
| POST | `/vendors/:id/offboard` | `vendor.manage` |
| GET | `/supplier/portal` | Supplier token |
| POST | `/supplier/portal/records` | Supplier token |

### Organization and administration

| Method | Path | Access |
| --- | --- | --- |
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
| GET | `/notifications` | Signed in |
| POST | `/notifications/:id/read` | Signed in |
| GET | `/admin/users` | `admin.manage` |
| GET | `/admin/roles` | `admin.manage` |
| PATCH | `/admin/users/:id/roles` | `admin.manage` |
| GET | `/admin/audit-logs` | `admin.manage` |
| POST | `/admin/reindex` | `admin.manage` |
| GET | `/admin/outbox` | `admin.manage` |
| POST | `/admin/outbox/:id/replay` | `admin.manage` |
| GET | `/ops/metrics` | `ops.read` |
| GET | `/ops/license` | `ops.read` |
| POST | `/ops/license` | `admin.manage` |
