# How the system works

The product is a modular monolith. One NestJS process serves `/api/v1`, runs the document worker, and talks to the infrastructure in Docker Compose. A React SPA is the only user interface.

```text
Browser
  │  password grant to Keycloak
  │  Bearer token to the API
  ▼
NestJS API
  ├── PostgreSQL + pgvector
  ├── Redis + BullMQ
  ├── MinIO
  ├── Elasticsearch
  ├── Keycloak JWKS
  ├── Ollama
  └── Zeebe REST, when WORKFLOW_ENGINE=camunda
```

PostgreSQL holds every business record. MinIO holds file bytes. Elasticsearch and pgvector are search projections. Redis holds the processing queue. Keycloak holds passwords. The API never trusts a client-supplied organization id.

## Request path

1. The browser stores the Keycloak access token and refresh token in `sessionStorage`.
2. Each API call sends `Authorization: Bearer …`, `Accept-Language`, and `X-Language`.
3. Nest assigns a correlation id, applies Helmet, CORS, and a rate limit of 120 requests per minute.
4. `JwtGuard` validates the token. Public routes are only `/health` and `/ready`.
5. The guard loads the local user by Keycloak `sub`, rejects inactive or unknown users, and attaches roles and permissions.
6. `PermissionsGuard` checks the permission declared on the route.
7. The domain service scopes every query by the user's `organizationId`.
8. Important writes append an audit-log row.

If the access token expires, the web client refreshes it with the Keycloak refresh token and retries once. A second 401 clears the session and returns to the login page.

## Identity and authorization

Keycloak authenticates. The application authorizes.

- Keycloak user ids in the imported realm match `User.keycloakSub` in PostgreSQL.
- Roles live in PostgreSQL: Administrator, Audit Manager, Reviewer, Evidence Owner, Viewer.
- Permissions are codes such as `evidence.approve` and `report.generate`.
- `/auth/me` returns the local profile plus the flattened permission list.
- The web app hides menu items, pages, and actions the permission list does not allow. A blocked URL redirects to the first allowed page. The API still returns 403 if a client calls a forbidden route.

Details: [keycloak.md](keycloak.md).

## Domain chain

```text
Standard → Requirement → Control → Evidence → Document
                                      ↓
                                    Audit
                                      ↓
                                   Finding
                                      ↓
                                  Remediation
```

A control is covered when it has at least one approved evidence item whose `validUntil` is empty or still in the future. Readiness is covered applicable controls divided by applicable active controls. The dashboard shows the numerator, the denominator, and the formula. Missing evidence, expiry, pending reviews, and open findings are reported beside that ratio. They are not mixed into it.

## Evidence lifecycle

```text
Draft → Submitted → Under review → Approved
                         ↓
                      Rejected → Draft   (after the owner edits the record)

Approved → Expired
Approved → Archived
```

Submit is allowed only from Draft, and only when the record has at least one mapped control and one attached document whose current version is Ready. Inside the submission transaction the API locks the evidence and document rows, pins each exact `DocumentVersion` with checksum and storage key, snapshots the mapped controls, then writes Submitted and Under review. A later document replacement cannot change that review set. Rejected submissions stay in history. Resubmit creates the next revision.

Approve and reject require the matching permission and record the decision on the current submission revision. Reject requires a comment. Editing a rejected record returns it to Draft so the owner can repair and resubmit. Review downloads use `/evidence/:id/submissions/:submissionId/documents/:versionId/download`. Legacy approvals without a proven historical version are marked unverified.

Approved evidence with a past `validUntil` can be marked Expired. Archived evidence is closed.

## Documents and processing

Upload checks file name, size, MIME type, and extension. Allowed types are PDF, DOCX, XLSX, PPTX, TXT, CSV, PNG, JPEG, and WebP. The default size limit is 25 MiB (`MAX_UPLOAD_BYTES`).

If `CLAMAV_HOST` is set, the API scans the bytes with ClamAV. If ClamAV is not configured, the scan is skipped. A failed scan rejects the upload.

Accepted bytes go to MinIO, or to local disk when `STORAGE_DRIVER=disk`. PostgreSQL stores metadata, checksum, and version rows.

A BullMQ job then:

1. Reads the file from storage
2. Extracts text, using OCR for images
3. Splits the text into chunks
4. Asks Ollama for an embedding of each chunk and stores the vector in pgvector
5. Indexes each chunk in Elasticsearch

If Redis is down, the API processes the version inline. If Ollama is down, chunks are still stored and indexed; embeddings are skipped. On API startup the worker reindexes existing chunks.

Administrators can rebuild the search projection with `POST /api/v1/admin/reindex`.

## Search

`GET /api/v1/search?q=` runs lexical Elasticsearch search scoped to the organization. Results are paginated. The header search box uses this endpoint.

## Assistant and RAG

`POST /api/v1/ai/ask` retrieves lexical and semantic chunks, optionally restricted to documents mapped to a control, then asks Ollama to answer only from those chunks.

The API returns citations with document title, page, chunk index, and excerpt. If retrieval finds nothing, or the model answer is not grounded in the citations, the assistant says the evidence is insufficient. It does not invent documents, pages, or approvals.

The assistant answers in English or Persian according to the request language. Record titles stay in the language they were stored in.

Control pages can call `POST /api/v1/ai/controls/:id/analyze` for the same grounded analysis.

## Audits, findings, and remediation

An audit manager creates an audit with scope and dates, requests evidence from an owner, records findings, and opens remediation actions. Finding and request lists are paginated. Completing remediation can attach evidence.

These records live in PostgreSQL. The workflow contract also names `audit-lifecycle` and `remediation` processes. Evidence submit, approve, and reject are the paths that currently start or advance a workflow instance. See [zeebe.md](zeebe.md).

## Notifications and audit log

Review, approval, and rejection create in-app notifications for the relevant users. The header lists them and can mark them read.

Administration shows users, role assignment, and the append-only audit log.

## Language

The UI defaults to English. فارسی sets `lang=fa` and `dir=rtl`. The API translates known error messages, notification titles, the readiness formula, and assistant answers when the request language is Persian.

## What stays local by default

`.env.example` sets:

- `AUTH_MODE=keycloak`
- `WORKFLOW_ENGINE=local`
- `STORAGE_DRIVER=minio`

Local workflow mode keeps development and tests independent of Zeebe. Production can set `WORKFLOW_ENGINE=camunda` after Zeebe is reachable. Details: [zeebe.md](zeebe.md).
