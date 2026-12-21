# User guide

The desk is a browser app at http://localhost:5173. Sign in with a Demo Bank user from [getting-started.md](getting-started.md). The header switches English and فارسی, light and dark mode, and notifications. The side menu opens and closes from Menu. Pages the signed-in role cannot open are omitted from the menu.

## Roles on the desk

| Role | Typical work |
|---|---|
| Evidence Owner | Upload documents, create evidence, map controls, attach files, submit |
| Reviewer | Open submitted evidence, approve or reject |
| Audit Manager | Create audits, request evidence, raise findings, track remediation, open reports |
| Administrator | Everything above, plus users, roles, organization units, audit log, outbox replay, and search reindex |

If a role cannot open Reports or Administration, those menu items are absent. Opening the URL directly returns the user to an allowed page.

## Standards and controls

Administrators maintain standards, requirements, and controls. Other roles can read them. A control belongs to a standard and can map to requirements. Control pages show mapped evidence and, when the role has `ai.use`, a grounded analysis.

Common controls sit above frameworks. Attach approved evidence to a common control, then map it to controls in one or more standards. Only an approved full mapping inherits coverage. A partial mapping stays visible and does not close a gap. Framework mappings shows native coverage, inherited coverage, reuse, and synthetic framework imports with provenance.

Connectors lists fixture adapters for directory, source control, infrastructure, monitoring, scanners, network, backup, tickets, databases, and Microsoft 365. New connectors stay disabled until an administrator enables them. A collection run stores source artifacts and draft evidence. Control tests run allowlisted rules. Missing inputs show Unknown. A confirmed failure opens one finding on the Continuous monitoring engagement.

## Documents

Users with `document.manage` upload a titled file. The API stores the bytes and starts text extraction. Later versions can be added on the document page. Anyone with `document.read` can download a version.

Wait until processing finishes before you rely on search or the assistant for that file.

## Evidence

1. Create a draft with title, description, and validity dates. New dates default to today; valid-until defaults to one year ahead.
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

Dashboard and Compliance show live readiness: covered controls over applicable controls. Reports add coverage, review, ledger, and activity views for a date range. Print uses the browser print dialog.

## Search

The header search box looks through indexed document text. Results are paginated.

## Assistant

Ask a question, optionally scoped to a control. The answer must cite retrieved chunks. If the indexed evidence cannot support an answer, the assistant says so. Open a citation to read the excerpt.

## Risk, workflows and planning

Risks records inherent and residual 1–5 scores. The heatmap drills into one likelihood and impact cell. A time-limited acceptance expires into review and appears on the next audit universe. Workflows drafts, publishes and starts a revision. Running instances stay on the revision that started them. Planning shows the audit universe, annual capacity, overbooked owners, seeded samples and workload minutes.

## Integrity, gaps, regulation, vendors and benchmarks

Integrity exports a signed manifest, records custody events and places legal holds. Gap analysis lists unsupported controls, overdue requests and expired evidence. Regulatory change imports a circular once per digest and creates owner tasks only after approval. Vendors keep supplier records isolated behind invitation tokens. Benchmarks compare internal periods in percentage points and suppress small cohorts.

## Administration

Administrators assign application roles, maintain organization units and assets, read the audit log, replay outbox events, and reindex search. Creating the Keycloak account is a separate step. See [keycloak.md](keycloak.md).

## Language and layout

English is the default. فارسی uses Vazirmatn and right-to-left layout. English dates are Gregorian. Persian dates are Jalali. Stored record titles stay as entered.
