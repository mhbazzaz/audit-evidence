import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';

export type AccessScope = {
  organizationId: string;
  userId: string;
  orgWide: boolean;
  unitIds: string[];
  clearanceRank: number;
};

const ORG_WIDE_ROLES = new Set(['Administrator', 'Reviewer', 'Audit Manager']);

@Injectable()
export class ScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(user: AuthUser): Promise<AccessScope> {
    const record = await this.prisma.user.findFirst({
      where: { id: user.id, organizationId: user.organizationId },
      include: { memberships: true, roles: { include: { role: true } } },
    });
    if (!record) throw new NotFoundException('User not found');
    const roles = record.roles.map((item) => item.role.name);
    const orgWide = roles.some((role) => ORG_WIDE_ROLES.has(role)) || user.permissions.includes('admin.manage');
    const now = new Date();
    const delegated = await this.prisma.delegatedScope.findMany({
      where: {
        organizationId: user.organizationId,
        granteeId: user.id,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      select: { unitId: true },
    });
    const seedIds = [
      ...record.memberships.map((item) => item.unitId),
      ...(record.primaryUnitId ? [record.primaryUnitId] : []),
      ...delegated.map((item) => item.unitId),
    ];
    const unitIds = orgWide ? [] : await this.expandUnits(user.organizationId, seedIds);
    return {
      organizationId: user.organizationId,
      userId: user.id,
      orgWide,
      unitIds,
      clearanceRank: record.clearanceRank,
    };
  }

  recordWhere(scope: AccessScope): Prisma.EvidenceWhereInput {
    return {
      organizationId: scope.organizationId,
      AND: [this.unitWhere(scope), this.clearanceWhere(scope)],
    };
  }

  documentWhere(scope: AccessScope): Prisma.DocumentWhereInput {
    return {
      organizationId: scope.organizationId,
      AND: [this.documentUnitWhere(scope), this.clearanceWhere(scope)],
    };
  }

  auditWhere(scope: AccessScope): Prisma.AuditWhereInput {
    return {
      organizationId: scope.organizationId,
      AND: [this.unitWhere(scope), this.clearanceWhere(scope)],
    };
  }

  findingWhere(scope: AccessScope): Prisma.FindingWhereInput {
    return {
      organizationId: scope.organizationId,
      AND: [this.unitWhere(scope), this.clearanceWhere(scope)],
    };
  }

  visible(
    scope: AccessScope,
    record: { organizationId: string; unitId?: string | null; classification?: { rank: number } | null; ownerId?: string },
  ) {
    if (record.organizationId !== scope.organizationId) return false;
    if (record.classification && record.classification.rank > scope.clearanceRank) return false;
    if (scope.orgWide) return true;
    if (record.ownerId && record.ownerId === scope.userId) return true;
    if (!record.unitId) return false;
    return scope.unitIds.includes(record.unitId);
  }

  async defaultUnitId(user: AuthUser) {
    const record = await this.prisma.user.findFirst({
      where: { id: user.id, organizationId: user.organizationId },
      select: { primaryUnitId: true },
    });
    if (record?.primaryUnitId) return record.primaryUnitId;
    const root = await this.prisma.organizationUnit.findFirst({
      where: { organizationId: user.organizationId, code: 'ROOT' },
      select: { id: true },
    });
    return root?.id ?? null;
  }

  private unitWhere(scope: AccessScope) {
    if (scope.orgWide) return {};
    if (!scope.unitIds.length) return { ownerId: scope.userId };
    return {
      OR: [{ unitId: { in: scope.unitIds } }, { unitId: null }, { ownerId: scope.userId }],
    };
  }

  private documentUnitWhere(scope: AccessScope) {
    if (scope.orgWide) return {};
    if (!scope.unitIds.length) return { id: '00000000-0000-4000-8000-000000000000' };
    return { OR: [{ unitId: { in: scope.unitIds } }, { unitId: null }] };
  }

  private clearanceWhere(scope: AccessScope) {
    return {
      OR: [{ classificationId: null }, { classification: { rank: { lte: scope.clearanceRank } } }],
    };
  }

  private async expandUnits(organizationId: string, seedIds: string[]) {
    const units = await this.prisma.organizationUnit.findMany({
      where: { organizationId },
      select: { id: true, parentId: true },
    });
    const children = new Map<string, string[]>();
    for (const unit of units) {
      if (!unit.parentId) continue;
      const list = children.get(unit.parentId) ?? [];
      list.push(unit.id);
      children.set(unit.parentId, list);
    }
    const seen = new Set<string>();
    const stack = [...new Set(seedIds)];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const child of children.get(id) ?? []) stack.push(child);
    }
    return [...seen];
  }
}
