import { describe, expect, it, vi } from 'vitest';
import { EvidenceService } from '../src/evidence/evidence.service';

const actor = { id: 'user', organizationId: 'org' } as any;
const evidenceId = 'a4dbe82a-c361-4611-aed2-70c29a1ad289';
const documentId = 'b4dbe82a-c361-4611-aed2-70c29a1ad289';
const versionId = 'c4dbe82a-c361-4611-aed2-70c29a1ad289';
const submissionId = 'd4dbe82a-c361-4611-aed2-70c29a1ad289';

describe('Evidence version pinning', () => {
  it('lists submissions only inside the caller organization', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = {
      evidence: { findFirst: async () => ({ id: evidenceId, status: 'UNDER_REVIEW' }) },
      evidenceSubmission: { findMany },
    };
    const service = new EvidenceService(db as any, null!, null!, null!, null!);
    await service.listSubmissions('org', evidenceId);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { evidenceId, organizationId: 'org' },
    }));
  });

  it('refuses a pinned download when the version is not on that submission', async () => {
    const db = {
      evidence: { findFirst: async () => ({ id: evidenceId, status: 'APPROVED' }) },
      evidenceSubmissionDocument: { findFirst: async () => null },
    };
    const documents = { downloadVersion: vi.fn() };
    const service = new EvidenceService(db as any, null!, null!, null!, documents as any);
    await expect(
      service.downloadSubmissionDocument('org', evidenceId, submissionId, versionId),
    ).rejects.toThrow('Version not found');
    expect(documents.downloadVersion).not.toHaveBeenCalled();
  });

  it('refuses a pinned download for another organization', async () => {
    const db = {
      evidence: { findFirst: async () => null },
    };
    const service = new EvidenceService(db as any, null!, null!, null!, null!);
    await expect(
      service.downloadSubmissionDocument('other-org', evidenceId, submissionId, versionId),
    ).rejects.toThrow('Evidence not found');
  });

  it('exports the pinned checksum after a later replacement', async () => {
    const db = {
      evidence: {
        findFirst: async () => ({
          id: evidenceId,
          title: 'Pack',
          status: 'APPROVED',
          documents: [{
            document: {
              id: documentId,
              title: 'Policy',
              versions: [{ version: 2, checksum: 'later' }],
            },
          }],
          controls: [],
          history: [],
          currentSubmissionId: submissionId,
          currentSubmission: {
            id: submissionId,
            revision: 1,
            integrity: 'PINNED',
            submittedAt: new Date('2026-12-21'),
            submittedBy: { displayName: 'Owner' },
            reviewDecision: 'APPROVED',
            reviewComment: 'Approved',
            documents: [{
              documentId,
              documentVersionId: versionId,
              documentTitle: 'Policy',
              version: 1,
              fileName: 'policy.txt',
              checksum: 'original',
              storageKey: 'org/doc/v1/policy.txt',
            }],
            controls: [],
          },
        }),
      },
    };
    const service = new EvidenceService(db as any, null!, null!, null!, null!);
    const exported = await service.exportReview('org', evidenceId);
    expect(exported.submission.documents[0]).toMatchObject({ version: 1, checksum: 'original' });
    const detail = await service.get('org', evidenceId);
    expect(detail.versionDifference).toBe(true);
    expect(detail.currentSubmission?.documents[0].version).toBe(1);
  });

  it('does not treat a later draft attachment as editable during review', async () => {
    const db = {
      evidence: { findFirst: async () => ({ id: evidenceId, status: 'UNDER_REVIEW' }) },
    };
    const service = new EvidenceService(db as any, null!, null!, null!, null!);
    await expect(service.attachDocument(actor, evidenceId, documentId)).rejects.toThrow('Only draft or rejected');
  });
});
