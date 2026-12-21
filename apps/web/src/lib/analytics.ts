export interface Tally {
  key: string;
  count: number;
}

export interface Analytics {
  applicable: number;
  covered: number;
  missing: number;
  expired: number;
  pendingReviews: number;
  openFindings: number;
  readinessPercent: number | null;
  formula: string;
  missingControls: Array<{ id: string; code: string; title: string; standard: string }>;
  expiredEvidence: Array<{ id: string; title: string; validUntil: string | null }>;
  evidenceByStatus: Tally[];
  findingsBySeverity: Tally[];
  findingsByStatus: Tally[];
  auditsByStatus: Tally[];
  documentsByStatus: Tally[];
  remediationsByStatus: Tally[];
  coverageByStandard: Array<{ code: string; name: string; applicable: number; covered: number }>;
  activityByDay: Array<{ date: string; count: number }>;
  expiringSoon: Array<{ id: string; title: string; validUntil: string | null }>;
}

export function labelize(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function sentenceCase(value: string) {
  if (!value) return value;
  if (!/^[A-Za-z]/.test(value)) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const TONE: Record<string, string> = {
  APPROVED: 'var(--ok)',
  READY: 'var(--ok)',
  COMPLETED: 'var(--ok)',
  CLOSED: 'var(--ok)',
  ACCEPTED: 'var(--ok)',
  LOW: 'var(--cool)',
  MEDIUM: 'var(--gold)',
  UNDER_REVIEW: 'var(--gold)',
  SUBMITTED: 'var(--gold)',
  FIELDWORK: 'var(--gold)',
  IN_PROGRESS: 'var(--gold)',
  OPEN: 'var(--gold)',
  PROCESSING: 'var(--gold)',
  HIGH: 'var(--gold)',
  DRAFT: 'var(--chart-6)',
  PLANNED: 'var(--chart-6)',
  ARCHIVED: 'var(--chart-6)',
  REJECTED: 'var(--danger)',
  FAILED: 'var(--danger)',
  EXPIRED: 'var(--danger)',
  OVERDUE: 'var(--danger)',
  CRITICAL: 'var(--danger)',
};

export function chartTone(key: string, index: number) {
  return TONE[key] ?? ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'][index % 6];
}
