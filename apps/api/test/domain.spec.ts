import { describe, expect, it } from 'vitest';
import { canSubmit, canTransition, isEvidenceCurrent } from '../src/domain/evidence-lifecycle';
import { computeCompliance } from '../src/domain/compliance';
import { validateUpload } from '../src/domain/file-validation';
import { hasPermission, ROLE_PERMISSIONS } from '../src/domain/permissions';
import {
  answerLooksGrounded,
  buildGroundedPrompt,
  groundedFallbackAnswer,
  insufficientEvidenceAnswer,
  looksLikeRefusal,
  rankHybrid,
} from '../src/domain/rag';
import { parseLocale, translateMessage } from '../src/common/locale';
import { scopedWhere } from '../src/domain/tenant';
import { chunkText } from '../src/extraction/extract';
import { pageResult, parsePage } from '../src/common/pagination';

describe('evidence lifecycle', () => {
  it('allows the documented happy path', () => {
    expect(canTransition('DRAFT', 'SUBMITTED')).toBe(true);
    expect(canTransition('SUBMITTED', 'UNDER_REVIEW')).toBe(true);
    expect(canTransition('UNDER_REVIEW', 'APPROVED')).toBe(true);
    expect(canTransition('UNDER_REVIEW', 'REJECTED')).toBe(true);
    expect(canTransition('REJECTED', 'DRAFT')).toBe(true);
    expect(canTransition('APPROVED', 'EXPIRED')).toBe(true);
  });

  it('blocks illegal jumps', () => {
    expect(canTransition('DRAFT', 'APPROVED')).toBe(false);
    expect(canTransition('ARCHIVED', 'DRAFT')).toBe(false);
  });

  it('requires a control and a document before submit', () => {
    expect(canSubmit({ status: 'DRAFT', controlCount: 0, documentCount: 1 }).ok).toBe(false);
    expect(canSubmit({ status: 'DRAFT', controlCount: 1, documentCount: 0 }).ok).toBe(false);
    expect(canSubmit({ status: 'DRAFT', controlCount: 1, documentCount: 1 }).ok).toBe(true);
  });

  it('treats approved evidence as current only while in date', () => {
    expect(isEvidenceCurrent('APPROVED', new Date('2027-01-01'), new Date('2026-12-21'))).toBe(true);
    expect(isEvidenceCurrent('APPROVED', new Date('2026-01-01'), new Date('2026-12-21'))).toBe(false);
  });
});

describe('compliance readiness', () => {
  it('uses a transparent covered/applicable formula', () => {
    const snapshot = computeCompliance(
      [
        {
          controlId: '1',
          status: 'ACTIVE',
          evidence: [{ status: 'APPROVED', validUntil: new Date('2027-01-01') }],
        },
        { controlId: '2', status: 'ACTIVE', evidence: [] },
        { controlId: '3', status: 'RETIRED', evidence: [{ status: 'APPROVED', validUntil: null }] },
      ],
      new Date('2026-12-21'),
    );
    expect(snapshot.applicable).toBe(2);
    expect(snapshot.covered).toBe(1);
    expect(snapshot.readiness).toBe(0.5);
    expect(snapshot.formula).toContain('covered controls / applicable active controls');
  });
});

describe('file validation', () => {
  it('accepts a PDF within the size limit', () => {
    expect(
      validateUpload({
        fileName: 'policy.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1200,
        maxBytes: 5000,
      }).ok,
    ).toBe(true);
  });

  it('rejects path traversal and mismatched extensions', () => {
    expect(
      validateUpload({
        fileName: '../secret.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 10,
        maxBytes: 5000,
      }).ok,
    ).toBe(false);
    expect(
      validateUpload({
        fileName: 'policy.exe',
        mimeType: 'application/pdf',
        sizeBytes: 10,
        maxBytes: 5000,
      }).ok,
    ).toBe(false);
  });
});

describe('rbac and tenant helpers', () => {
  it('grants administrators every permission and viewers only reads', () => {
    expect(hasPermission(ROLE_PERMISSIONS.Administrator, 'admin.manage')).toBe(true);
    expect(hasPermission(ROLE_PERMISSIONS.Viewer, 'evidence.approve')).toBe(false);
    expect(hasPermission(ROLE_PERMISSIONS['Evidence Owner'], ['evidence.create', 'evidence.submit'])).toBe(true);
  });

  it('always injects organizationId', () => {
    expect(scopedWhere('org-1', { status: 'DRAFT' })).toEqual({ status: 'DRAFT', organizationId: 'org-1' });
  });
});

describe('rag grounding', () => {
  it('states insufficient evidence without citations', () => {
    const result = insufficientEvidenceAnswer('Is the DR test complete?');
    expect(result.sufficient).toBe(false);
    expect(result.citations).toHaveLength(0);
    expect(result.answer).toMatch(/not sufficient/i);
    expect(insufficientEvidenceAnswer('Is the DR test complete?', 'fa').answer).toContain('کافی نیست');
  });

  it('ranks hybrid results and keeps source text in the prompt', () => {
    const ranked = rankHybrid(
      [
        {
          documentId: 'd1',
          documentTitle: 'Policy',
          version: 1,
          page: 1,
          chunkIndex: 0,
          content: 'Board approved the policy',
          score: 1,
        },
      ],
      [
        {
          documentId: 'd2',
          documentTitle: 'Scan',
          version: 1,
          page: 1,
          chunkIndex: 0,
          content: 'No critical findings',
          score: 1,
        },
      ],
    );
    expect(ranked.length).toBe(2);
    expect(buildGroundedPrompt('Was the policy approved?', ranked)).toContain('Never invent');
  });

  it('replaces ungrounded refusals with cited source facts', () => {
    expect(looksLikeRefusal("I can't provide an answer about the policy.")).toBe(true);
    const citation = {
      documentId: '1',
      documentTitle: 'Information Security Policy 4.2',
      version: 1,
      page: 1,
      chunkIndex: 0,
      excerpt: 'Approved by the Board Risk Committee',
    };
    expect(answerLooksGrounded('Approved according to [1].', [citation])).toBe(true);
    expect(groundedFallbackAnswer([citation])).toContain('Information Security Policy 4.2');
  });
});

describe('chunking', () => {
  it('splits long text with overlap', () => {
    const chunks = chunkText('a'.repeat(2000), 900, 120);
    expect(chunks.length).toBeGreaterThan(1);
  });
});

describe('pagination', () => {
  it('parses page windows and reports page counts', () => {
    expect(parsePage({ page: '2', pageSize: '10' })).toEqual({ page: 2, pageSize: 10, skip: 10, take: 10 });
    expect(pageResult(['a'], 21, 2, 10)).toMatchObject({ total: 21, page: 2, pageSize: 10, pageCount: 3 });
  });
});

describe('locale', () => {
  it('reads Persian from language headers and translates known errors', () => {
    expect(parseLocale('fa-IR,fa;q=0.9')).toBe('fa');
    expect(parseLocale('en')).toBe('en');
    expect(translateMessage('Session expired', 'fa')).toBe('نشست منقضی شده است');
    expect(translateMessage('Session expired', 'en')).toBe('Session expired');
  });
});
