import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../common/prisma.service';
import { ScopeService } from './scope.service';

export async function filtersFor(db: PrismaService, user: AuthUser) {
  const service = new ScopeService(db);
  const scope = await service.resolve(user);
  const manager = user.permissions.includes('audit.update') || user.permissions.includes('admin.manage');
  const audit = service.auditWhere(scope);
  const request = {
    organizationId: user.organizationId, audit,
    ...(!manager && { OR: [{ ownerId: user.id }, { restricted: false }] }),
  };
  const evidence = { ...service.recordWhere(scope), deletedAt: null, documents: { every: { document: service.documentWhere(scope) } } };
  return {
    request, audit, manager,
    finding: { ...service.findingWhere(scope), audit, OR: [{ evidenceId: null }, { evidence }] },
    document: { ...service.documentWhere(scope), deletedAt: null },
    evidence,
  };
}
