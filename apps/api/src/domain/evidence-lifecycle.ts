export type EvidenceStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'ARCHIVED';

const TRANSITIONS: Record<EvidenceStatus, EvidenceStatus[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED'],
  REJECTED: ['DRAFT'],
  APPROVED: ['EXPIRED', 'ARCHIVED'],
  EXPIRED: ['ARCHIVED'],
  ARCHIVED: [],
};

export function canTransition(from: EvidenceStatus, to: EvidenceStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: EvidenceStatus, to: EvidenceStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Evidence cannot move from ${from} to ${to}`);
  }
}

export function canSubmit(input: {
  status: EvidenceStatus;
  controlCount: number;
  documentCount: number;
}): { ok: true } | { ok: false; reason: string } {
  if (input.status !== 'DRAFT') {
    return { ok: false, reason: 'Only draft evidence can be submitted' };
  }
  if (input.controlCount < 1) {
    return { ok: false, reason: 'Map the evidence to at least one control before submitting' };
  }
  if (input.documentCount < 1) {
    return { ok: false, reason: 'Attach at least one document before submitting' };
  }
  return { ok: true };
}

export function isEvidenceCurrent(status: EvidenceStatus, validUntil: Date | null, now = new Date()): boolean {
  if (status !== 'APPROVED') return false;
  if (!validUntil) return true;
  return validUntil.getTime() >= now.getTime();
}
