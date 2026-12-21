export function statusTone(status: string) {
  if (['APPROVED', 'READY', 'CLOSED', 'COMPLETED', 'ACCEPTED', 'PINNED'].includes(status)) return 'ok';
  if (['REJECTED', 'FAILED', 'EXPIRED', 'OVERDUE', 'CRITICAL'].includes(status)) return 'danger';
  if (['UNDER_REVIEW', 'SUBMITTED', 'IN_PROGRESS', 'FIELDWORK', 'OPEN', 'PROCESSING', 'IN_REMEDIATION', 'PENDING_VALIDATION', 'UNVERIFIED'].includes(status)) {
    return 'pending';
  }
  return 'muted';
}
