export type PermissionCode =
  | 'evidence.read'
  | 'evidence.create'
  | 'evidence.update'
  | 'evidence.submit'
  | 'evidence.approve'
  | 'evidence.reject'
  | 'audit.read'
  | 'audit.create'
  | 'audit.update'
  | 'control.read'
  | 'control.manage'
  | 'document.read'
  | 'document.manage'
  | 'report.generate'
  | 'admin.manage'
  | 'search.read'
  | 'ai.use'
  | 'connector.manage'
  | 'collection.run'
  | 'collection.read'
  | 'controltest.manage'
  | 'controltest.read'
  | 'risk.read'
  | 'risk.manage'
  | 'risk.accept'
  | 'workflow.manage'
  | 'audit.plan'
  | 'integrity.read'
  | 'integrity.manage'
  | 'regulatory.read'
  | 'regulatory.manage'
  | 'vendor.read'
  | 'vendor.manage'
  | 'benchmark.read'
  | 'ops.read';

export type Me = {
  id: string;
  displayName: string;
  email: string;
  organization: { name: string; timezone?: string; calendarPolicy?: string };
  permissions: string[];
};

export const PAGE_PERMISSION: Record<string, PermissionCode> = {
  '/': 'control.read',
  '/audits': 'audit.read',
  '/requests': 'audit.read',
  '/evidence': 'evidence.read',
  '/documents': 'document.read',
  '/controls': 'control.read',
  '/common-controls': 'control.read',
  '/framework-mappings': 'control.read',
  '/connectors': 'collection.read',
  '/control-tests': 'controltest.read',
  '/risks': 'risk.read',
  '/workflows': 'audit.read',
  '/planning': 'audit.read',
  '/integrity': 'integrity.read',
  '/gap-analysis': 'ai.use',
  '/regulatory': 'regulatory.read',
  '/vendors': 'vendor.read',
  '/benchmarks': 'benchmark.read',
  '/operations': 'ops.read',
  '/standards': 'control.read',
  '/compliance': 'control.read',
  '/findings': 'audit.read',
  '/assistant': 'ai.use',
  '/reports': 'report.generate',
  '/admin': 'admin.manage',
  '/organization': 'admin.manage',
  '/search': 'search.read',
};

export function can(permissions: string[] | undefined, code: PermissionCode | PermissionCode[]) {
  if (!permissions) return false;
  const needed = Array.isArray(code) ? code : [code];
  return needed.every((item) => permissions.includes(item));
}

export function permissionForPath(pathname: string): PermissionCode | null {
  if (PAGE_PERMISSION[pathname]) return PAGE_PERMISSION[pathname];
  const root = `/${pathname.split('/').filter(Boolean)[0] ?? ''}`;
  return PAGE_PERMISSION[root] ?? null;
}

export function isPermissionError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /permission|مجوز/i.test(message);
}
