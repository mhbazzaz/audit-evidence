# How the system works

The product is a modular monolith. One NestJS process serves `/api/v1`, runs the document worker, and talks to the infrastructure in Docker Compose. A React SPA is the only user interface.

The [architecture diagram](ARCHITECTURE.md#request-and-data-flow) shows the runtime connections. PostgreSQL holds business records and vectors, MinIO or disk holds original file bytes, Elasticsearch indexes chunks and Redis carries jobs. Keycloak handles credentials.

## Request path

1. The browser stores the Keycloak access token and refresh token in `sessionStorage`.
2. Each API call sends `Authorization: Bearer …`, `Accept-Language`, and `X-Language`.
3. Nest assigns a correlation id, applies Helmet, CORS, and a rate limit of 120 requests per minute.
4. `JwtGuard` validates the token. Health and readiness are public. Supplier portal routes bypass the application JWT and require an invitation token.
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

See [Keycloak and permissions](keycloak.md).

## Evidence lifecycle

An owner maps a draft to controls and attaches documents. Submit locks the relevant records, checks the current files are ready, and pins version IDs, storage keys, checksums and control details in a submission. A replacement upload leaves the review set unchanged.

An independent reviewer checks the submission. A rejection requires a comment. Editing a rejected item returns it to draft and resubmission creates another revision. An older approval without provable versions stays unverified. Reconciliation records a note. Review downloads use `/evidence/:id/submissions/:submissionId/documents/:versionId/download`.

The [domain model](domain-model.md) explains the coverage calculation. [Workflow delivery](zeebe.md) is asynchronous. A committed decision can precede its notification or workflow update.

## Documents and processing

Upload checks file name, size, MIME type, and extension. Allowed types are PDF, DOCX, XLSX, PPTX, TXT, CSV, PNG, JPEG, and WebP. The default size limit is 25 MiB (`MAX_UPLOAD_BYTES`).

If `CLAMAV_HOST` is set, the API scans the bytes with ClamAV. If ClamAV is not configured, the scan is skipped. A failed scan rejects the upload.

Accepted bytes go to MinIO, or to local disk when `STORAGE_DRIVER=disk`. PostgreSQL stores metadata, checksum, and version rows.

The processing worker performs these steps.

1. Reads the file from storage
2. Extracts text, using OCR for images
3. Splits the text into chunks
4. Asks Ollama for an embedding of each chunk and stores the vector in pgvector
5. Indexes each chunk in Elasticsearch

If queue initialization fails, processing can run inline. When the embedding model is unavailable the text can still be indexed. On API startup the worker reindexes existing chunks.

Administrators can rebuild the search projection with `POST /api/v1/admin/reindex`.

## Search

The header submits to `/search?q=…`. Clearing the input removes the query and resets pagination. With no query the API reads scoped document chunks from PostgreSQL and returns a total. A text query uses Elasticsearch and PostgreSQL fallback, checks access and limits ranked results to 100. Deleted documents are excluded. Search can include text from different versions. Use the submitted review set when the exact version matters.

## Assistant and RAG

`POST /api/v1/ai/ask` retrieves lexical and semantic chunks, optionally scoped to approved submission versions for a control, then asks Ollama to answer only from those chunks.

The API returns citations with document title, page, chunk index, and excerpt. If retrieval finds nothing, or the model answer is not grounded in the citations, the assistant says the evidence is insufficient. It does not invent documents, pages, or approvals.

The assistant answers in English or Persian according to the request language. Record titles stay in the language they were stored in.

Control pages can call `POST /api/v1/ai/controls/:id/analyze` for the same grounded analysis.

## Audits, findings, and remediation

An audit manager creates an audit with scope and dates, requests evidence from an owner, records findings, and opens remediation actions. Finding and request lists are paginated. Completing remediation can attach evidence.

These records live in PostgreSQL. The workflow contract also names `audit-lifecycle` and `remediation` processes. Evidence submit, approve, and reject are the paths that currently start or advance a workflow instance. See [zeebe.md](zeebe.md).

## Notifications and audit log

Review, approval, and rejection create in-app notifications for the relevant users. The header lists them and can mark them read.

Administration shows users, role assignments, audit logs and outbox records. Submit, approve and reject write events. The dispatcher delivers notifications and workflow updates. Review dead letters before replaying a failed event.

## Language

The UI defaults to English. فارسی sets `lang=fa` and `dir=rtl`. The API translates known error messages, notification titles, the readiness formula, and assistant answers when the request language is Persian.

## Background work

The API hosts the document worker and checks SLA, collections, monitoring, risks and vendor work every minute. The default configuration uses Keycloak, MinIO and local workflow state. A live collection feed or remote workflow engine introduces additional network dependencies. See [operations](operations.md) and [rollout settings](REVIEW_FIXES.md).
