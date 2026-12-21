import { describe, expect, it } from 'vitest';
import { can, permissionForPath } from './access';

describe('access', () => {
  it('maps pages and detail routes to the permission that opens them', () => {
    expect(permissionForPath('/admin')).toBe('admin.manage');
    expect(permissionForPath('/evidence/abc')).toBe('evidence.read');
    expect(permissionForPath('/reports')).toBe('report.generate');
    expect(permissionForPath('/assistant')).toBe('ai.use');
  });

  it('hides a page until the signed-in user has its permission', () => {
    expect(can(['evidence.read'], 'admin.manage')).toBe(false);
    expect(can(['admin.manage', 'control.read'], 'admin.manage')).toBe(true);
  });
});
