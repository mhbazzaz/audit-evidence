export type TestResult = 'PASS' | 'FAIL' | 'UNKNOWN' | 'ERROR' | 'NOT_APPLICABLE';

export type Evaluation = {
  result: TestResult;
  denominator: number;
  reason: string;
};

export function evaluatePrivilegedMfa(input: { privilegedTotal?: number; privilegedEnrolled?: number } | null): Evaluation {
  if (!input || input.privilegedTotal === undefined || input.privilegedEnrolled === undefined) {
    return { result: 'UNKNOWN', denominator: 0, reason: 'Privileged MFA inputs are missing' };
  }
  if (!Number.isSafeInteger(input.privilegedTotal) || !Number.isSafeInteger(input.privilegedEnrolled) || input.privilegedEnrolled < 0 || input.privilegedEnrolled > input.privilegedTotal || input.privilegedTotal <= 0) return { result: 'UNKNOWN', denominator: 0, reason: 'No privileged accounts were observed' };
  if (input.privilegedEnrolled < input.privilegedTotal) {
    return { result: 'FAIL', denominator: input.privilegedTotal, reason: 'A privileged account is not enrolled in MFA' };
  }
  return { result: 'PASS', denominator: input.privilegedTotal, reason: 'Every in-scope privileged account is enrolled' };
}

export function evaluateBackup(input: { criticalSucceeded?: boolean } | null): Evaluation {
  if (!input || typeof input.criticalSucceeded !== "boolean") return { result: 'UNKNOWN', denominator: 0, reason: 'Backup inputs are missing' };
  return input.criticalSucceeded
    ? { result: 'PASS', denominator: 1, reason: 'Required critical jobs succeeded' }
    : { result: 'FAIL', denominator: 1, reason: 'A required critical backup job failed' };
}

export function evaluateVulnerability(input: { slaBreaches?: number } | null): Evaluation {
  if (!input || input.slaBreaches === undefined || !Number.isSafeInteger(input.slaBreaches) || input.slaBreaches < 0) return { result: 'UNKNOWN', denominator: 0, reason: 'Vulnerability inputs are missing' };
  return input.slaBreaches > 0
    ? { result: 'FAIL', denominator: input.slaBreaches, reason: 'A critical issue is beyond its SLA' }
    : { result: 'PASS', denominator: 1, reason: 'No unresolved critical issue is beyond its SLA' };
}

export function evaluateFreshEvidence(hasCurrentApproval: boolean | null): Evaluation {
  if (hasCurrentApproval === null) return { result: 'UNKNOWN', denominator: 0, reason: 'Review evidence is missing' };
  return hasCurrentApproval
    ? { result: 'PASS', denominator: 1, reason: 'Current approval exists for this period' }
    : { result: 'FAIL', denominator: 1, reason: 'No current approval exists for this period' };
}

export function findingKey(controlId: string | null | undefined, ruleId: string, assetKey: string) {
  return `${controlId ?? 'none'}:${ruleId}:${assetKey}`;
}

export function exceptionActive(expiresAt: Date, now = new Date()) {
  return expiresAt.getTime() > now.getTime();
}
