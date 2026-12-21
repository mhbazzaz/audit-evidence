# Domain model

## Core chain

```text
Organization
  └── Standard
        └── Requirement
              └── Control
                    └── Evidence
                          └── Document / DocumentVersion
                                └── Audit
                                      └── Finding
                                            └── Remediation
```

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

```text
Draft → Submitted → UnderReview → Approved
                         ↓
                      Rejected → Draft

Approved → Expired
Approved → Archived
```

Rules:

- Only Draft evidence can be submitted, and only with at least one mapped control and one document.
- Submit moves the item to UnderReview and starts the approval workflow.
- Approve and reject require `evidence.approve` / `evidence.reject`.
- Rejected evidence returns to Draft after the owner acknowledges the rejection, or immediately if the API records the return-to-draft transition.
- Approved evidence expires when `validUntil` is in the past. A scheduled check marks it Expired.
- Archived evidence is read-only.

## Compliance readiness

```text
applicable = controls in adopted standards, status Active
covered    = applicable controls with ≥1 Approved evidence whose validUntil is empty or in the future
readiness  = covered / applicable     (undefined if applicable = 0)
```

The dashboard also lists missing evidence, expired evidence, pending reviews, and open findings. Those counts are not mixed into the readiness ratio.

## Tenant isolation

Every business table carries `organizationId`. Services take the organization from the authenticated user, never from an untrusted client field alone. Cross-tenant IDs return 404.

Organization units form a tree. Administrators, reviewers and audit managers see the whole tenant. Evidence owners and viewers see records in their membership units, descendant units, delegated units, or records they own. Classification rank must be at or below the user's clearance. Out-of-scope records return 404.
