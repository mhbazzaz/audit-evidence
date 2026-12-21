import { requireReferences } from '../common/references';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuthUser } from '../auth/auth.types';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async me(user: AuthUser) {
    const record = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: {
        organization: true,
        roles: { include: { role: true } },
        memberships: { include: { unit: true } },
        primaryUnit: true,
      },
    });
    if (!record) return record;
    return { ...record, permissions: user.permissions };
  }

  async listStandards(organizationId: string, query: { page?: string; pageSize?: string; q?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      ...(query.q
        ? { OR: [{ name: { contains: query.q, mode: 'insensitive' as const } }, { code: { contains: query.q, mode: 'insensitive' as const } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.standard.findMany({
        where,
        include: { _count: { select: { controls: true, requirements: true } } },
        orderBy: { code: 'asc' },
        skip,
        take,
      }),
      this.prisma.standard.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async getStandard(organizationId: string, id: string) {
    const standard = await this.prisma.standard.findFirst({
      where: { id, organizationId },
      include: { requirements: true, controls: { include: { requirements: { include: { requirement: true } } } } },
    });
    if (!standard) throw new NotFoundException('Standard not found');
    return standard;
  }

  async createStandard(
    user: AuthUser,
    body: { code: string; name: string; version: string; description?: string },
    ip?: string,
  ) {
    const standard = await this.createOrConflict(
      () =>
        this.prisma.standard.create({
          data: { ...body, organizationId: user.organizationId },
        }),
      'A standard with this code and version already exists',
    );
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'standard.create',
      resource: 'standard',
      resourceId: standard.id,
      ip,
      after: standard,
    });
    return standard;
  }

  async addRequirement(
    user: AuthUser,
    standardId: string,
    body: { code: string; title: string; description?: string },
  ) {
    await this.getStandard(user.organizationId, standardId);
    return this.createOrConflict(
      () =>
        this.prisma.requirement.create({
          data: { ...body, standardId, organizationId: user.organizationId },
        }),
      'A requirement with this code already exists on the standard',
    );
  }

  async listControls(organizationId: string, query: { page?: string; pageSize?: string; q?: string; standardId?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = {
      organizationId,
      ...(query.standardId ? { standardId: query.standardId } : {}),
      ...(query.q
        ? { OR: [{ title: { contains: query.q, mode: 'insensitive' as const } }, { code: { contains: query.q, mode: 'insensitive' as const } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.control.findMany({
        where,
        include: {
          standard: true,
          _count: { select: { evidence: true, requirements: true } },
        },
        orderBy: { code: 'asc' },
        skip,
        take,
      }),
      this.prisma.control.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async getControl(organizationId: string, id: string) {
    const control = await this.prisma.control.findFirst({
      where: { id, organizationId },
      include: {
        standard: true,
        requirements: { include: { requirement: true } },
        evidence: { include: { evidence: { include: { owner: true } } } },
      },
    });
    if (!control) throw new NotFoundException('Control not found');
    return control;
  }

  async createControl(
    user: AuthUser,
    body: { standardId: string; code: string; title: string; description?: string; requirementIds?: string[] },
    ip?: string,
  ) {
    await this.getStandard(user.organizationId, body.standardId);
    await requireReferences(body.requirementIds ?? [], ids =>
      this.prisma.requirement.count({ where: { id: { in: ids }, standardId: body.standardId } }),
    );
    const control = await this.createOrConflict(
      () =>
        this.prisma.control.create({
          data: {
            organizationId: user.organizationId,
            standardId: body.standardId,
            code: body.code,
            title: body.title,
            description: body.description,
            requirements: body.requirementIds?.length
              ? { create: body.requirementIds.map((requirementId) => ({ requirementId })) }
              : undefined,
          },
        }),
      'A control with this code already exists on the standard',
    );
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'control.create',
      resource: 'control',
      resourceId: control.id,
      ip,
      after: control,
    });
    return control;
  }

  private async createOrConflict<T>(create: () => Promise<T>, message: string) {
    try {
      return await create();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(message);
      }
      throw error;
    }
  }
}
