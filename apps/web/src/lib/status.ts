export function statusTone(status: string) {
  if (['ACTIVE', 'SUCCEEDED', 'VERIFIED', 'PASS', 'LOW', 'APPROVED', 'READY', 'CLOSED', 'COMPLETED', 'ACCEPTED', 'PINNED'].includes(status)) return 'ok';
  if (['FAIL', 'HIGH', 'REJECTED', 'FAILED', 'EXPIRED', 'OVERDUE', 'CRITICAL'].includes(status)) return 'danger';
  if (['MEDIUM', 'PENDING', 'REVIEW_DUE', 'UNDER_REVIEW', 'SUBMITTED', 'IN_PROGRESS', 'FIELDWORK', 'OPEN', 'PROCESSING', 'IN_REMEDIATION', 'PENDING_VALIDATION', 'UNVERIFIED'].includes(status)) {
    return 'pending';
  }
  return 'muted';
}
