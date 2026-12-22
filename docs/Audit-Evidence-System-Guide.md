# AI Audit Evidence Manager

**A practical guide for audit teams, control owners and administrators**

AI Audit Evidence Manager helps an organization collect proof that its controls are working, review that proof and follow up on problems. It runs on premises and supports English and Persian.

An auditor can start with a control and see which evidence supports it, which file version a reviewer examined, who made the decision and when the evidence expires. If the proof is missing or inadequate, the team can assign follow-up work and record how the issue was resolved.

## 1. What the system keeps track of

Imagine a bank requires its IT team to review privileged accounts every quarter. Several records describe different parts of that work.

| Record | What it means | Example |
| --- | --- | --- |
| Standard | A framework the organization follows | ISO 27001 |
| Requirement | An obligation the organization needs to meet | Review access rights regularly |
| Control | The activity used to meet a requirement | Review administrator accounts every quarter |
| Document | A file and its version history | A spreadsheet listing accounts and review decisions |
| Evidence | A claim supported by documents and linked to controls | The IT team completed the fourth-quarter access review |
| Submission | The specific files and controls sent for review | Revision 1 includes version 2 of the spreadsheet |
| Finding | A problem identified during an audit | Two former contractors still have access |
| Remediation | An action assigned to resolve a finding | Disable the accounts and attach proof of removal |

The distinction between **a document and evidence** matters. Uploading the spreadsheet makes it available. Linking it to a control, submitting it and obtaining an independent decision establishes what the team reviewed.

## 2. How an audit works

### Step 1 — Plan the work

The audit manager opens **Planning** to review potential audit subjects and capacity. Under **Audits**, the manager defines an engagement, its dates and the controls in scope. For the access review, the manager sends the IT owner a request for the account list and sign-off by a specific date.

### Step 2 — Collect the proof

The owner uploads the spreadsheet under **Documents**. The system stores the original file, records its version and checksum, and processes its contents for search. The owner waits for the file to become ready, creates a draft under **Evidence**, links the access control and attaches the document.

The owner can also respond to the audit request under **Requests**. Accepting a request response confirms that the response was received and accepted. Evidence approval is a separate decision.

### Step 3 — Submit and review

Submitting the draft fixes the exact document versions and control details for that review. If the owner uploads version 3 tomorrow, the reviewer can still retrieve version 2 from the original submission.

An authorized reviewer checks the evidence and approves it or rejects it with a reason. The normal workflow separates the owner or submitter from the reviewer. After rejection, the owner edits the record, corrects the problem and submits another revision. Earlier decisions remain in the history.

### Step 4 — Resolve findings

The reviewer may confirm that the quarterly review happened while also finding two accounts that should have been disabled. The audit manager records the problem under **Findings**, assigns an owner and sets a due date. The owner completes the corrective action and links supporting evidence for validation.

This is why a control can have approved evidence while an audit still has open findings.

### Step 5 — Report and revisit

The manager checks **Dashboard** and **Compliance** for coverage, reviews outstanding work, then saves a report snapshot. The team can export the snapshot as CSV, PDF or Word (DOCX). When evidence expires, the team needs current proof to keep the control covered.

## 3. Who can do what

These are the default application roles. An administrator can change assignments. The available menu and actions depend on permissions. Organization, unit membership, delegated access, record restrictions and clearance can further limit what each person sees.

| Role | Typical work |
| --- | --- |
| Evidence Owner | Upload documents, prepare evidence, respond to requests and submit revisions |
| Reviewer | Examine submitted files, approve or reject evidence and inspect supporting records |
| Audit Manager | Plan audits, assign requests, manage findings, review risks and generate reports |
| Administrator | Manage application access, organization settings, integrations and operational issues |
| Viewer | Read permitted controls, audits, documents and evidence, and search accessible text |

If two people see different search results, check their access before assuming a document is missing. Signing in through Keycloak establishes identity. An active application profile and assigned permissions determine access.

## 4. Which options are available?

### Evidence and compliance

| Workspace | What you can do |
| --- | --- |
| Dashboard | Review coverage, missing evidence, pending reviews and open findings |
| Standards | Organize standards and their requirements |
| Controls | Inspect the control, its requirements and supporting evidence |
| Common Controls | Associate shared evidence with a control used across frameworks |
| Framework Mappings | Review how a shared control supports different framework targets. A partial mapping can leave a gap open. |
| Documents | Upload files, add versions, check processing and download permitted versions |
| Evidence | Create drafts, attach documents, set validity dates and review submission history |
| Compliance | Identify active controls without current approved evidence |

### Audit, risk and follow-up

| Workspace | What you can do |
| --- | --- |
| Planning | Maintain the audit universe, prepare plans, allocate capacity, select samples and track workload |
| Audits | Set engagement scope, dates and controls, then follow audit activity |
| Requests | Assign evidence requests, respond, return incomplete answers and track overdue work |
| Findings | Record severity, recommendation, owner and corrective actions |
| Risks | Compare inherent and residual risk, examine the heatmap and track time-limited acceptance |
| Workflows | Define assignments, validate and publish revisions, start instances and follow tasks |
| Reports | Review activity for a period, save a snapshot and export results |
| Benchmarks | Compare internal results with a prior baseline and inspect changes in percentage points |

### Search, automation and external parties

| Workspace | What you can do |
| --- | --- |
| Search | Find accessible document text. Clear the field to restore the first page of all visible text. |
| Assistant | Ask questions about available evidence, optionally limit the question to a control and inspect cited excerpts |
| Gap Analysis | Review missing support, expired evidence and overdue requests before accepting suggestions |
| Connectors | Configure sources, collect records and inspect collection runs. Live sources require configured feeds. |
| Control Tests | Evaluate configured rules and investigate failures. Unknown means the available inputs could not establish a result. |
| Regulatory Change | Review a circular, assess its impact and approve resulting work |
| Vendors | Maintain supplier records, issue time-limited invitations and review supplier responses |

### Administration and integrity

| Workspace | What you can do |
| --- | --- |
| Organization | Manage units, membership, classification, assets and delegation |
| Administration | Assign roles, inspect audit logs, review failed events and rebuild the search index |
| Integrity | Inspect custody history, place legal holds, export evidence packages and check signatures |
| Operations | Check service health, queued events, failed collection runs, active holds and license status |

**No license installed** means the organization has no license record. Use **Refresh** after an import. A failed request appears separately and may require an administrator to investigate.

## 5. How to interpret the results

### Compliance readiness

The dashboard divides the number of active controls with current approved evidence by the total number of active controls. An approval counts when its validity has begun and its end date has not passed, or no end date was set.

| Example | Result |
| --- | --- |
| 8 of 10 active controls have current approved evidence | 80% readiness |
| A second piece of evidence is approved for an already covered control | Still 80% |
| One covered control loses its only current evidence | 70% |
| No controls are active | No percentage is available |

Readiness measures evidence coverage. It does not certify compliance or prove every control operated effectively. Review the underlying evidence, findings and exceptions before drawing a conclusion.

### Search and AI

Search returns passages, so one document can appear several times. Use **Documents** to locate the file itself and the **submission history** to identify the version reviewed. The assistant can help locate relevant passages. For example, ask “Which document records the last privileged access review?” Open the citation and confirm the date and scope before relying on the answer.

The assistant depends on configured models and accessible source material. It can report insufficient evidence or an unavailable model. A human reviewer remains responsible for accepting or rejecting evidence.

## 6. Interface and deployment options

| Option | Available choices |
| --- | --- |
| Language and dates | One button switches English and Persian. Persian uses right-to-left layout and Jalali date entry. English uses Gregorian dates. Stored titles retain their original language. |
| Appearance | Light or dark mode and collapsible navigation |
| Search shortcut | Ctrl+K on Windows and Linux, Cmd+K on macOS |
| Storage | MinIO by default or a configured disk directory. Retention guarantees depend on the storage provider. |
| Workflows | Local PostgreSQL state by default, with optional Camunda and Zeebe process starts. Remote definitions must be deployed separately. |
| Collection | Demo fixtures or administrator-configured live feeds. Demo records do not establish that a live control passed. |
| AI | Locally hosted Ollama models. The core audit workflow can run without downloading models. |

### How the components work together

The React web interface sends requests to a NestJS API. Keycloak handles sign-in. The API checks application permissions and record access before returning data. PostgreSQL holds business records, document metadata and searchable text. MinIO or disk holds the uploaded bytes. Redis and BullMQ coordinate background processing. Elasticsearch supports text search, while pgvector and Ollama support retrieval and AI assistance.

A complete recovery needs the database and original files, along with identity and signing material. A database export by itself cannot restore the original uploads.

## 7. Try the local demo

Use an isolated development machine with Node.js 22.12 or later, npm and a running Docker engine with Compose v2. From the repository root, choose one command.

| Command | When to use it |
| --- | --- |
| `npm start` | Start the full demo, apply migrations and seed when there are no organizations |
| `npm start -- --skip-models` | Explore the application without downloading AI models |
| `npm start -- --seed` | Add missing demo records to an existing local setup while preserving existing role assignments |
| `npm start -- --db-only --seed` | Prepare PostgreSQL and demo data without launching the application |
| `npm start -- --kill-port` | Prompt before stopping an eligible process occupying a preferred application port |

Open the web URL printed in the terminal. The default is **http://localhost:5173** and the alternative is **http://localhost:4173**. Use the [demo accounts](https://github.com/mhbazzaz/audit-evidence/blob/main/docs/getting-started.md#demo-accounts) to try the same evidence record first as an owner and then as a reviewer.

For a quick demonstration, upload a small text file, submit it as evidence, upload a replacement and open the original submission. The reviewed version should remain available. This is the simplest way to see how the system preserves an audit decision after a file changes.

## Further reading

- [Documentation index](https://github.com/mhbazzaz/audit-evidence/blob/main/docs/README.md)
- [User guide](https://github.com/mhbazzaz/audit-evidence/blob/main/docs/user-guide.md)
- [Architecture](https://github.com/mhbazzaz/audit-evidence/blob/main/docs/ARCHITECTURE.md)
- [API reference](https://github.com/mhbazzaz/audit-evidence/blob/main/docs/api.md)
- [Deployment and upgrades](https://github.com/mhbazzaz/audit-evidence/blob/main/docs/deployment.md)

Based on [repository revision fae5cd1](https://github.com/mhbazzaz/audit-evidence/commit/fae5cd1c0ecbb7afefc91bd00e13981c8f089149). The bank scenario is illustrative.
