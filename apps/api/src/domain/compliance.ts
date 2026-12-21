export interface ControlCoverageInput {
  controlId: string;
  status: 'ACTIVE' | 'RETIRED';
  evidence: Array<{
    status: string;
    validUntil: Date | null;
    validFrom?: Date | null;
  }>;
}

export interface ComplianceSnapshot {
  applicable: number;
  covered: number;
  missing: number;
  expired: number;
  readiness: number | null;
  formula: string;
}

export function isApprovedAndCurrent(
  status: string,
  validUntil: Date | null,
  now = new Date(),
  validFrom?: Date | null,
): boolean {
  if (status !== 'APPROVED' || (validFrom && validFrom > now)) return false;
  if (!validUntil) return true;
  return validUntil.getTime() >= now.getTime();
}

export function hasExpiredApprovedEvidence(
  evidence: Array<{ status: string; validUntil: Date | null }>,
  now = new Date(),
): boolean {
  return evidence.some(
    (item) => item.status === 'APPROVED' && item.validUntil !== null && item.validUntil.getTime() < now.getTime(),
  ) || evidence.some((item) => item.status === 'EXPIRED');
}

export function computeCompliance(controls: ControlCoverageInput[], now = new Date()): ComplianceSnapshot {
  const applicableControls = controls.filter((control) => control.status === 'ACTIVE');
  const covered = applicableControls.filter((control) =>
    control.evidence.some((item) => isApprovedAndCurrent(item.status, item.validUntil, now, item.validFrom)),
  ).length;
  const expired = applicableControls.filter(
    (control) =>
      !control.evidence.some((item) => isApprovedAndCurrent(item.status, item.validUntil, now, item.validFrom)) &&
      hasExpiredApprovedEvidence(control.evidence, now),
  ).length;
  const applicable = applicableControls.length;
  const missing = applicable - covered;
  return {
    applicable,
    covered,
    missing,
    expired,
    readiness: applicable === 0 ? null : covered / applicable,
    formula: 'covered controls / applicable active controls. A control is covered when it has at least one approved evidence item that is still in date.',
  };
}
