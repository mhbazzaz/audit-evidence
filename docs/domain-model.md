# Domain model

[Prisma schema](../apps/api/prisma/schema.prisma) defines the records and their keys. Controls can map to multiple requirements. Evidence can cover multiple controls and cite multiple documents. A document can have many versions. Each review submission stores the exact versions and controls considered at that point.

## ERD

```mermaid
erDiagram
  Organization ||--o{ User : employs
  Organization ||--o{ Standard : adopts
  Organization ||--o{ Document : owns
  Organization ||--o{ Evidence : owns
  Organization ||--o{ Audit : runs
  User ||--o{ UserRole : has
  Role ||--o{ UserRole : assigned
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : listed
  Standard ||--o{ Requirement : contains
  Standard ||--o{ Control : contains
  Requirement ||--o{ ControlRequirement : maps
  Control ||--o{ ControlRequirement : maps
  Control ||--o{ EvidenceControl : covered_by
  Evidence ||--o{ EvidenceControl : covers
  Evidence ||--o{ EvidenceDocument : cites
  Document ||--o{ EvidenceDocument : used_by
  Document ||--o{ DocumentVersion : versions
  DocumentVersion ||--o{ DocumentChunk : chunks
  Evidence ||--o{ EvidenceSubmission : submits
  EvidenceSubmission ||--o{ EvidenceSubmissionDocument : pins
  EvidenceSubmission ||--o{ EvidenceSubmissionControl : snapshots
  DocumentVersion ||--o{ EvidenceSubmissionDocument : reviewed_as
  Evidence ||--o{ EvidenceHistory : history
  Audit ||--o{ AuditControl : scopes
  Control ||--o{ AuditControl : in_scope
  Audit ||--o{ AuditRequest : requests
  Control ||--o{ AuditRequest : for_control
  Audit ||--o{ Finding : raises
  Finding ||--o{ Remediation : remediates
  Remediation ||--o{ RemediationEvidence : proves
  Evidence ||--o{ RemediationEvidence : completion
```

## Evidence lifecycle

| Action | Result |
| --- | --- |
| Submit a draft | Requires mapped controls and attached ready documents. The transaction creates a pinned submission and moves the item into review. |
| Approve or reject | Requires the corresponding permission and separation-of-duties checks. Rejection needs a comment. |
| Edit after rejection | Returns the item to draft. A subsequent submission receives a new revision. |
| Replace an attached file | Adds a document version. Historical submissions retain their original file references. |
| Reconcile legacy evidence | Adds context to an unverified historical submission without changing the prior decision. |
| Pass the validity deadline | The item no longer counts toward coverage. The dashboard also runs an expiry update. |

## Compliance readiness

The [calculation](../apps/api/src/domain/compliance.ts) divides the number of covered active controls by the number of active controls. Coverage requires at least one linked, visible, approved evidence item whose validity has begun and whose end date is absent or has not passed. Each control counts once. With no active controls the API returns `null`.

For example, if 8 of 10 active controls have current approvals, readiness is 0.8. A second approval for the same control leaves it unchanged. Pending reviews, expired evidence and open findings appear separately. The framework mapping matrix evaluates inherited coverage separately from the dashboard's direct evidence links.

## Other records

| Area | Relationship |
| --- | --- |
| Audit requests | A response can reference evidence. Accepting the response leaves the evidence decision unchanged. |
| Shared controls | A revisioned mapping relates a common control to a framework target. Only eligible approved full mappings can provide inherited coverage. |
| Collection and monitoring | Runs store source artifacts. A control test evaluates eligible observations and can link a failure to a finding. |
| Workflows and reports | Each designed instance references a published revision. A saved report snapshot provides a fixed basis for exports. |
| Integrity | A custody ledger, export manifest and legal holds support the review history. Physical retention depends on the storage provider. |

## Access scope

Organization identity comes from the active local profile. Child records can inherit scope through parent relations. [Scope resolution](../apps/api/src/access/scope.service.ts) considers roles, membership, descendant units, active delegation and clearance. Administrators, reviewers and audit managers have organization-wide unit scope. Classification still applies. [Record filters](../apps/api/src/access/filters.ts) also account for linked documents, soft deletion and request restrictions.
