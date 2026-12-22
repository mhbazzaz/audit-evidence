# User guide

Open the web URL printed by `npm start`. See [demo accounts](getting-started.md#demo-accounts). The header contains search, notifications, theme and a single language switch. The menu shows pages available to the signed-in user. On narrow screens, open Menu to change workspaces.

## Roles on the desk

| Role | Typical work |
|---|---|
| Evidence Owner | Upload documents, create evidence, map controls, attach files, submit |
| Reviewer | Open submitted evidence, approve or reject |
| Audit Manager | Create audits, request evidence, raise findings, track remediation, open reports |
| Administrator | All application permissions, including users, roles, organization units, audit log, outbox replay, and search reindex |

Role assignments determine actions. Unit scope, delegated access, clearance and separation of duties can still limit individual records.

If a role cannot open Reports or Administration, those menu items are absent. Opening the URL directly returns the user to an allowed page.

## Standards and controls

Administrators maintain standards, requirements, and controls. Other roles can read them. A control belongs to a standard and can map to requirements. Control pages show mapped evidence and, when the role has `ai.use`, a grounded analysis.

Common controls sit above frameworks. Attach approved evidence to a common control, then map it to controls in one or more standards. Only an approved full mapping inherits coverage. A partial mapping stays visible and does not close a gap. Framework mappings shows native coverage, inherited coverage, reuse, and synthetic framework imports with provenance.

## Connectors and control tests

Create a connector, choose the source and verify its configuration before enabling it. A collection run can store source artifacts and draft evidence. Check the latest run and its timestamps before interpreting a control test. Fixture results are for demonstrations. A live evaluation needs a successful, fresh source. Missing inputs can produce **Unknown**. Repeated failures can share a finding on the Continuous monitoring engagement. See [live feeds](REVIEW_FIXES.md#live-evidence-feeds).

## Documents

Users with `document.manage` upload a titled file. The API stores the bytes and starts text extraction. Later versions can be added on the document page. Downloads require `document.read` and access to the document.

Wait until processing finishes before you rely on search or the assistant for that file.

## Evidence

1. Create a draft with title, description, and validity dates. Check both validity dates before saving.
2. Map at least one control.
3. Attach at least one document.
4. Submit. The record moves to Under review and pins the current ready version of each attached file.
5. A reviewer sees the reviewed versions separately from the latest files. If someone uploads a replacement, the review still uses the submitted version. Download the reviewed file from the evidence page.
6. A reviewer who did not own or submit the item approves, or rejects with a comment. The owner or submitter sees a separation-of-duties notice. Export review set writes the pinned checksums.
7. After rejection, the owner edits the record. That returns it to Draft for repair and resubmit. The earlier submission stays in history.
8. Records approved before version pinning show an unverified banner. Reconciliation records a note. It does not rewrite the original decision.

Lists filter by title, status, and valid-until dates. Date filters show today and apply only after you change a date. Clear filters restores the full list. Lists show 10 rows per page. English dates use the Gregorian calendar. Persian dates use Jalali input such as `1405/01/01` and accept Persian digits.

## Audits, findings, and remediation

An audit manager creates an audit, requests evidence from an owner, and records findings with severity, recommendation, owner, and due date. Finding pages open remediation actions. Completing remediation can point at evidence.

The Requests page is the owner inbox and reviewer queue. An owner saves a draft response, attaches evidence, and submits. A reviewer returns an incomplete response with a reason, then accepts a later revision. Accepting a response does not approve the underlying evidence. Restricted requests stay hidden from other owners. Overdue is shown separately from request status.

## Dashboard, compliance, and reports

Dashboard shows active controls covered by current approved evidence. A pending review or future validity date can leave a control uncovered. See the [calculation](domain-model.md#compliance-readiness).

Use Reports to review a period and save a snapshot before comparing results. CSV, PDF and DOCX exports use the saved snapshot. Check the snapshot owner when a colleague cannot open an export. A change from 70% to 80% is ten percentage points.

## Search

1. Use the header field or press Ctrl+K (Cmd+K on macOS). Type a phrase and press Enter.
2. Results show the document title, page when available and matching text. One document can appear more than once.
3. If there are no matches, clear the field. Page one of all accessible text returns without pressing Enter. Opening `/search` or `/search?q=` also shows this list.
4. If the unfiltered list is empty, check that processing completed and that you have permission to read the document. Search lists extracted text. Use **Documents** to check uploads without searchable text.

## Assistant

Ask a question, optionally scoped to a control. The answer must cite retrieved chunks. If the indexed evidence cannot support an answer, the assistant says so. Open a citation to read the excerpt.

## Risk, workflows and planning

| Workspace | What to do |
| --- | --- |
| Risks | Record likelihood and impact on the 1–5 scales. Inspect a heatmap cell and compare inherent and residual scores. Check expiry before relying on an acceptance. |
| Workflows | Draft and validate assignments, publish a revision, then start an instance. Existing instances keep their starting revision. |
| Planning | Review the audit universe, capacity, conflicts, sample selections and workload minutes. |

## Integrity, gaps, regulation and vendors

- **Integrity** shows custody events, holds and export verification. Confirm the storage capabilities before relying on retention.
- **Gap analysis** highlights unsupported controls, overdue requests and expired records. Inspect the sources before accepting a suggestion.
- **Regulatory change** tracks circular revisions and their impact. Review effective dates and approve changes before assigning resulting work.
- **Vendors** manages suppliers and invitations. Treat each invitation token as confidential and check its expiry.
- **Benchmarks** compares internal results. A suppressed small cohort provides no score to interpret.

## Operations

With `ops.read`, open **Operations** to check queued events, failed collection runs, active holds and service availability. **No license installed** means no license record was returned. After an administrator imports one, use **Refresh** to see its status and validity date. For a request error or degraded service, follow [operations](operations.md).

## Administration

Administrators assign application roles, maintain organization units and assets, read the audit log, replay outbox events, and reindex search. Creating the Keycloak account is a separate step. See [keycloak.md](keycloak.md).

## Language and layout

English is the default. فارسی uses Vazirmatn and right-to-left layout. English dates are Gregorian. Persian dates are Jalali. Stored record titles stay as entered.
