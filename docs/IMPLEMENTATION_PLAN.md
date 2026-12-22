# Implementation plan and maintenance guide

The original seven phases established the application. Use this map to locate the current code. The [enterprise roadmap](ENTERPRISE_ROADMAP.md) contains the detailed M0–M6 requirements and [implementation progress](IMPLEMENTATION_PROGRESS.md) records earlier checks and remaining verification.

| Original phase | What exists now | Check when changing it |
| --- | --- | --- |
| 1. Foundation | npm workspaces, seven Compose services, local launcher, Keycloak and scoped roles | Empty and populated database startup, port conflicts, account provisioning |
| 2. Core domain | Catalog, controls, documents, evidence revisions, common controls | Resubmit a rejected item and review an older file after replacement |
| 3. Document processing | BullMQ, extraction, OCR, PostgreSQL chunks, Elasticsearch and embeddings | Retry failed jobs, browse without a query and exclude inaccessible or deleted text |
| 4. AI | Cited answers, control analysis, assessment suggestions and gap analysis | Missing models, unsupported questions, scoped citations and human review |
| 5. Audit | Requests, SLA, findings, remediation, reports, risk and planning | Separate request acceptance from evidence approval. Check due dates and snapshot access. |
| 6. Workflows | Local approvals, published designer revisions and optional Zeebe starts | Verify task assignment, revision pinning, retries and remote state |
| 7. Operations | Metrics, licensing, integrity, legal holds and release procedures | Exercise missing licenses, export checks and a coordinated restore |

## Next verification priorities

1. Run the [release checks](REVIEW_FIXES.md#release-tests) on the intended stack, including the authenticated API suite and both browser languages.
2. Exercise live feeds, remote workflow definitions, provider retention and signing with approved test infrastructure.
3. Rehearse a populated upgrade, rollback and [restore](backup-restore.md). Record the tested versions and remaining gaps.

For each change, capture the failing case, preserve existing data, update the API and UI together, and add a regression check. Keep completed work and remaining acceptance criteria separate in the handoff.
