import { describe, expect, it } from 'vitest';
import { DiskStorage } from '../src/storage/disk.storage';
import { canonicalManifest, sha256, signDigest, verifyExportPackage } from '../src/domain/integrity';
import { simplePdf } from '../src/domain/pdf';

describe('M5 integrity and reporting', () => {
  it('never reports WORM protection for disk storage', async () => {
    const storage = new DiskStorage('/tmp/aem-disk-test');
    await expect(storage.capabilities()).resolves.toEqual({ provider: 'disk', worm: false, versioning: false });
  });

  it('signs a manifest and rejects modified bytes', () => {
    const manifest = { evidenceId: 'e1', contentDigest: 'abc', version: 1 };
    const digest = sha256(canonicalManifest(manifest));
    const signature = signDigest(digest);
    expect(signature).toBeTruthy();
    expect(verifyExportPackage({ manifest, digest, signature }).state).toBe('verified');
    expect(verifyExportPackage({ manifest, digest, signature, bytesDigest: 'changed' }).state).toBe('invalid');
  });

  it('builds a PDF snapshot from the same readiness figures', async () => {
    const pdf = await simplePdf('Audit readiness report', ['Covered 8', 'Applicable 10', 'Readiness 80']);
    expect((await simplePdf('گزارش آمادگی ممیزی', ['آمادگی\t80'])).length).toBeGreaterThan(1000);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
