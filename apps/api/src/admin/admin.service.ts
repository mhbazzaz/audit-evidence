import { referenceIds } from '../common/references';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { ProcessingService } from '../documents/processing.service';
import { AuthUser } from '../auth/auth.types';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly processing: ProcessingService,
  ) {}

  users(organizationId: string) {
    return this.prisma.user.findMany({
      where: { organizationId },
      include: { roles: { include: { role: true } } },
      orderBy: { displayName: 'asc' },
    });
  }

  roles(organizationId: string) {
    return this.prisma.role.findMany({
      where: { organizationId },
      include: { permissions: { include: { permission: true } } },
    });
  }

  async setRoles(actor: AuthUser, userId: string, roleIds: string[]) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, organizationId: actor.organizationId } });
    if (!user) throw new NotFoundException('User not found');
    const ids = referenceIds(roleIds);
    await this.prisma.$transaction(async tx => {
      const count = await tx.role.count({ where: { organizationId: actor.organizationId, id: { in: ids } } });
      if (count !== ids.length) throw new NotFoundException('Role not found');
      await tx.userRole.deleteMany({ where: { userId } });
      if (ids.length) await tx.userRole.createMany({ data: ids.map(roleId => ({ userId, roleId })) });
    });
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
  }

  async auditLogs(organizationId: string, query: { page?: string; pageSize?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  reindex(organizationId: string) {
    return this.processing.reindexOrganization(organizationId);
  }
}
