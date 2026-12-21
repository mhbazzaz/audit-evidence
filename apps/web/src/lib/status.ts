export function statusTone(status: string) {
  if (['APPROVED', 'READY', 'CLOSED', 'COMPLETED', 'ACCEPTED'].includes(status)) return 'ok';
  if (['REJECTED', 'FAILED', 'EXPIRED', 'OVERDUE', 'CRITICAL'].includes(status)) return 'danger';
  if (['UNDER_REVIEW', 'SUBMITTED', 'IN_PROGRESS', 'FIELDWORK', 'OPEN', 'PROCESSING', 'IN_REMEDIATION', 'PENDING_VALIDATION'].includes(status)) {
    return 'pending';
  }
  return 'muted';
}
