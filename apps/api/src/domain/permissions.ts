export const PERMISSIONS = [
  'evidence.read',
  'evidence.create',
  'evidence.update',
  'evidence.submit',
  'evidence.approve',
  'evidence.reject',
  'audit.read',
  'audit.create',
  'audit.update',
  'control.read',
  'control.manage',
  'document.read',
  'document.manage',
  'report.generate',
  'admin.manage',
  'search.read',
  'ai.use',
] as const;

export type PermissionCode = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<string, PermissionCode[]> = {
  Administrator: [...PERMISSIONS],
  'Audit Manager': [
    'evidence.read',
    'evidence.approve',
    'evidence.reject',
    'audit.read',
    'audit.create',
    'audit.update',
    'control.read',
    'document.read',
    'report.generate',
    'search.read',
    'ai.use',
  ],
  Reviewer: [
    'evidence.read',
    'evidence.approve',
    'evidence.reject',
    'audit.read',
    'control.read',
    'document.read',
    'search.read',
    'ai.use',
  ],
  'Evidence Owner': [
    'evidence.read',
    'evidence.create',
    'evidence.update',
    'evidence.submit',
    'audit.read',
    'control.read',
    'document.read',
    'document.manage',
    'search.read',
    'ai.use',
  ],
  Viewer: ['evidence.read', 'audit.read', 'control.read', 'document.read', 'search.read'],
};

export function hasPermission(granted: string[], required: string | string[]): boolean {
  const needed = Array.isArray(required) ? required : [required];
  return needed.every((code) => granted.includes(code));
}
