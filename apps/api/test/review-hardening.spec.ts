import { describe, expect, it, vi } from 'vitest';
import { assertIndependentReview } from '../src/access/sod';
import { workflowPlan, WorkflowGraph } from '../src/domain/workflow-graph';
import { evaluateBackup, evaluatePrivilegedMfa, evaluateVulnerability } from '../src/domain/monitoring';
import { addBusinessHours } from '../src/domain/sla';
import { IntegrityService } from '../src/integrity/integrity.service';
import { OutboxService } from '../src/events/outbox.service';
import { adapterByCode } from '../src/collection/adapters';
import { weightedMean } from '../src/domain/quality';

describe('Review regressions', () => {
  it('does not waive conflicts for a substitute', async () => {
    const db = { approvalSubstitute: { findFirst: async () => ({ id: 'sub' }) } };
    for (const id of ['owner', 'sender']) {
      await expect(assertIndependentReview(db as never, { id } as never, {
        ownerId: 'owner', submittedById: 'sender',
      })).rejects.toThrow('cannot approve');
    }
  });

  it('waits for both parallel approvals even with shuffled steps', () => {
    const graph: WorkflowGraph = { steps: [
      { id: 'last', type: 'task', assignee: 'Manager', next: ['end'] },
      { id: 'join', type: 'join', next: ['last'] },
      { id: 'a', type: 'task', assignee: 'A', next: ['join'] },
      { id: 'b', type: 'task', assignee: 'B', next: ['join'] },
      { id: 'start', type: 'start', next: ['a', 'b'] },
      { id: 'end', type: 'end' },
    ] };
    expect(workflowPlan(graph, new Set(['a'])).ready.map(x => x.id)).toEqual(['b']);
    expect(workflowPlan(graph, new Set(['a','b'])).ready.map(x => x.id)).toEqual(['last']);
  });

  it('rejects invalid measurements and scores', () => {
    expect(evaluatePrivilegedMfa({ privilegedTotal: 1, privilegedEnrolled: 2 }).result).toBe('UNKNOWN');
    expect(evaluateBackup({ criticalSucceeded: 'false' as never }).result).toBe('UNKNOWN');
    expect(evaluateVulnerability({ slaBreaches: -1 }).result).toBe('UNKNOWN');
    expect(weightedMean({ a: 100 }, { a: { score: 101, reason: 'outside scale' } }).complete).toBe(false);
  });

  it('skips overnight hours, holidays and weekend days', () => {
    const due = addBusinessHours(new Date('2026-03-18T16:30:00Z'), 1, [4,5], ['2026-03-21'], 'UTC');
    expect(due.toISOString()).toBe('2026-03-22T08:30:00.000Z');
  });

  it('refuses to sign altered pinned bytes', async () => {
    const db = {
      user: { findFirst: async () => ({ roles: [], memberships: [], clearanceRank: 1 }) },
      delegatedScope: { findMany: async () => [] },
      evidence: { findFirst: async () => ({ currentSubmission: { documents: [{ checksum: 'different', sizeBytes: 3 }] } }) },
    };
    const storage = { capabilities: async () => ({ worm: true }), get: async () => Buffer.from('abc') };
    await expect(new IntegrityService(db as never, storage as never).exportEvidence(
      { permissions: ['admin.manage'] } as never, 'e1',
    )).rejects.toThrow('integrity check');
  });

  it('does not mark a failed projection as delivered', async () => {
    const upsert = vi.fn();
    const tx = {
      $queryRaw: vi.fn(),
      outboxEvent: { findUnique: async () => ({ aggregateType: 'evidence', type: 'evidence.submitted', payload: {} }) },
      outboxDelivery: { findUnique: async () => null, upsert },
      auditLog: { create: async () => { throw new Error('write failed'); } },
    };
    const db = { $transaction: (fn: (client: unknown) => unknown) => fn(tx) };
    await expect(new OutboxService(db as never, {} as never).deliver('event')).rejects.toThrow('write failed');
    expect(upsert).not.toHaveBeenCalled();
  });

  it('isolates approved feed bindings by organization', async () => {
    vi.stubEnv('EVIDENCE_FEEDS', JSON.stringify({ ref: { organizationId: 'A', adapter: 'keycloak', url: 'https://test.invalid' } }));
    try {
      await expect(adapterByCode('keycloak')!.collect({
        organizationId: 'B', credentialRef: 'ref', fixtureMode: false, destinations: ['https://test.invalid'],
      }, null)).rejects.toThrow('approved binding');
    } finally { vi.unstubAllEnvs(); }
  });
});
