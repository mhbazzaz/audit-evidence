import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { AdminService } from '../src/admin/admin.service';
import { DocumentsService } from '../src/documents/documents.service';
import { ProcessingService } from '../src/documents/processing.service';
import { EvidenceService } from '../src/evidence/evidence.service';
import { ComplianceService } from '../src/compliance/compliance.service';
import { RagService } from '../src/ai/rag.service';
import { evidenceDates, startOfLocalDay } from '../src/common/dates';
import { parsePage } from '../src/common/pagination';
import { computeCompliance } from '../src/domain/compliance';
import { answerLooksGrounded } from '../src/domain/rag';
import { extractText, chunkText } from '../src/extraction/extract';

const actor = { id: 'user', organizationId: 'org' } as any;
const id = 'a4dbe82a-c361-4611-aed2-70c29a1ad289';

describe('Record consistency', () => {
  it('rejects unknown roles before deleting assignments', async () => {
    const deleteMany = vi.fn();
    const db = { user: { findFirst: async () => actor }, $transaction: (fn: any) =>
      fn({ role: { count: async () => 0 }, userRole: { deleteMany } }) };
    await expect(new AdminService(db as any, null!).setRoles(actor, actor.id, [id])).rejects.toThrow('Role not found');
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('rejects concurrent reviews before writing history', async () => {
    const create = vi.fn();
    const db = { evidence: { findFirst: async () => ({
      status: 'UNDER_REVIEW', documents: [], controls: [], history: [], currentSubmission: null, currentSubmissionId: 'sub',
    }) },
      $transaction: (fn: any) => fn({ evidence: { updateMany: async () => ({ count: 0 }) }, evidenceHistory: { create } }) };
    const service = new EvidenceService(db as any, null!, null!, null!, null!);
    await expect(service.approve(actor, id)).rejects.toThrow('status changed');
    expect(create).not.toHaveBeenCalled();
  });

  it('checks nested document references against the current organization', async () => {
    const count = vi.fn().mockResolvedValue(0);
    const service = new EvidenceService({ document: { count } } as any, null!, null!, null!, null!);
    await expect(service.create(actor, { title: 'Test', documentIds: [id] })).rejects.toThrow('not found');
    expect(count).toHaveBeenCalledWith({ where: { id: { in: [id] }, organizationId: 'org', deletedAt: null } });
  });

  it('checks both initial and replacement files before storage', async () => {
    const scan = vi.fn().mockResolvedValue({ clean: false });
    const put = vi.fn();
    const service = new DocumentsService({ document: { findFirst: async () => ({ currentVersion: 1 }) } } as any,
      { scan } as any, null!, null!, { put } as any);
    const file = { originalname: 'a.txt', mimetype: 'text/plain', size: 1, buffer: Buffer.from('a') };
    await expect(service.upload(actor, file, 'Test')).rejects.toThrow('scanning');
    await expect(service.addVersion(actor, id, file)).rejects.toThrow('scanning');
    await expect(service.upload(actor, undefined!, 'Test')).rejects.toThrow('required');
    expect(scan).toHaveBeenCalledTimes(2);
    expect(put).not.toHaveBeenCalled();
  });

  it('only updates current document status and propagates worker errors for retry', async () => {
    const updateMany = vi.fn();
    const db = { documentVersion: { findUnique: async () => ({ documentId: id, version: 2 }), update: vi.fn() },
      document: { updateMany } };
    const service = new ProcessingService(db as any, null!, { get: async () => { throw Error('offline'); } } as any, null!, null!);
    await expect(service.processVersion(id, true)).rejects.toThrow('offline');
    expect(updateMany).toHaveBeenCalledTimes(2);
    for (const [args] of updateMany.mock.calls) expect(args.where.currentVersion).toBe(2);
  });
});

describe('Reports and retrieval', () => {
  it('does not count future approvals or expire a date-only value before day end', () => {
    const dates = evidenceDates({ validFrom: '2026-03-01', validUntil: '2026-03-02' });
    const controls = [{ controlId: id, status: 'ACTIVE' as const, evidence: [{ status: 'APPROVED',
      validFrom: dates.validFrom!, validUntil: dates.validUntil! }] }];
    expect(computeCompliance(controls, new Date(2026, 1, 28)).covered).toBe(0);
    expect(computeCompliance(controls, new Date(2026, 2, 2, 23, 59)).covered).toBe(1);
    expect(computeCompliance(controls, new Date(2026, 2, 3)).covered).toBe(0);
    expect(() => startOfLocalDay('2026-02-29')).toThrow();
    expect(() => evidenceDates({ validUntil: '2026-02-01' }, { validFrom: dates.validFrom!, validUntil: null })).toThrow();
  });

  it('includes the last day of a report longer than 31 days', async () => {
    const rows = { groupBy: async () => [], count: async () => 0, findMany: async () => [] };
    const db = { control: rows, evidence: rows, finding: rows, document: rows, audit: rows, remediation: rows,
      auditLog: { findMany: async () => [{ createdAt: new Date(2026, 1, 5, 12) }] } };
    const service = new ComplianceService(db as any, { expireOverdue: vi.fn() } as any);
    const data = await service.dashboard('org', { from: '2026-01-01', to: '2026-02-05' });
    expect(data.activityByDay).toHaveLength(36);
    expect(data.activityByDay.at(-1)).toEqual({ date: '2026-02-05', count: 1 });
  });

  it('does not fall back to unrelated documents', async () => {
    const db = {
      evidence: { findMany: async () => [{ currentSubmissionId: id }] },
      evidenceSubmissionDocument: { findMany: async () => [{ documentId: id, documentVersionId: id }] },
      documentVersion: { findMany: async () => [{ documentId: id, version: 1 }] },
    };
    const search = { lexicalSearch: async () => [{ documentId: 'other', version: 1 }] };
    const result = await new RagService(db as any, search as any, null!, null!).ask('org', 'question', 'control');
    expect(result.citations).toEqual([]);
    expect(result.sufficient).toBe(false);
  });

  it('rejects out-of-range citation numbers', () => {
    expect(answerLooksGrounded('Answer [2]', [{ documentTitle: 'Policy' } as any])).toBe(false);
  });

  it('extracts Persian PowerPoint text in numeric slide order', async () => {
    const zip = new JSZip();
    for (const i of [10, 2]) zip.file('ppt/slides/slide' + i + '.xml', '<a:t xmlns:a="urn:a">آزمون ' + i + '</a:t>');
    const out = await extractText(await zip.generateAsync({ type: 'nodebuffer' }),
      'application/vnd.openxmlformats-officedocument.presentationml.presentation', null!);
    expect(out).toEqual({ text: 'آزمون 2\nآزمون 10', pageCount: 2 });
    expect(() => chunkText('test', 2, 2)).toThrow();
  });

  it('keeps invalid pagination values out of Prisma', () => {
    expect(parsePage({ page: 'Infinity', pageSize: '1.2' })).toMatchObject({ skip: 0, take: 25 });
  });
});

it('downloads a seeded text document without a nonexistent object', async () => {
  const version = { version: 1, checksum: 'seed', mimeType: 'text/plain', extractedText: 'نمونه' };
  const db = { document: { findFirst: async () => ({ versions: [version] }) } };
  const service = new DocumentsService(db as any, null!, null!, null!, null!);
  expect((await service.download('org', id)).buffer.toString()).toBe('نمونه');
  await expect(service.download('org', id, NaN)).rejects.toThrow('Invalid version');
});
