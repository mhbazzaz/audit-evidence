import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuthUser } from '../auth/auth.types';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  listUnits(organizationId: string) {
    return this.prisma.organizationUnit.findMany({
      where: { organizationId },
      include: { _count: { select: { members: true, children: true } } },
      orderBy: { code: 'asc' },
    });
  }

  async createUnit(user: AuthUser, body: { code: string; name: string; parentId?: string }) {
    if (!body.code?.trim() || !body.name?.trim()) throw new BadRequestException('Unit code and name are required');
    if (body.parentId) await this.requireUnit(user.organizationId, body.parentId);
    const unit = await this.prisma.organizationUnit.create({
      data: {
        organizationId: user.organizationId,
        code: body.code.trim(),
        name: body.name.trim(),
        parentId: body.parentId ?? null,
      },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'unit.create',
      resource: 'organization-unit',
      resourceId: unit.id,
      after: unit,
    });
    return unit;
  }

  async moveUnit(user: AuthUser, id: string, parentId: string | null) {
    const unit = await this.requireUnit(user.organizationId, id);
    if (parentId === id) throw new BadRequestException('A unit cannot be its own parent');
    if (parentId) {
      await this.requireUnit(user.organizationId, parentId);
      if (await this.isDescendant(user.organizationId, parentId, id)) {
        throw new BadRequestException('A unit cannot move under one of its descendants');
      }
    }
    return this.prisma.organizationUnit.update({
      where: { id: unit.id },
      data: { parentId },
    });
  }

  async addMember(user: AuthUser, unitId: string, userId: string) {
    await this.requireUnit(user.organizationId, unitId);
    const member = await this.prisma.user.findFirst({ where: { id: userId, organizationId: user.organizationId } });
    if (!member) throw new NotFoundException('User not found');
    await this.prisma.unitMembership.upsert({
      where: { userId_unitId: { userId, unitId } },
      update: {},
      create: { userId, unitId },
    });
    if (!member.primaryUnitId) {
      await this.prisma.user.update({ where: { id: userId }, data: { primaryUnitId: unitId } });
    }
    return this.listUnits(user.organizationId);
  }

  listClassifications(organizationId: string) {
    return this.prisma.dataClassification.findMany({
      where: { organizationId },
      orderBy: { rank: 'asc' },
    });
  }

  listAssets(organizationId: string) {
    return this.prisma.asset.findMany({
      where: { organizationId },
      include: { unit: true, classification: true },
      orderBy: { code: 'asc' },
    });
  }

  async createAsset(
    user: AuthUser,
    body: { code: string; name: string; description?: string; unitId?: string; classificationId?: string },
  ) {
    if (body.unitId) await this.requireUnit(user.organizationId, body.unitId);
    if (body.classificationId) {
      const classification = await this.prisma.dataClassification.findFirst({
        where: { id: body.classificationId, organizationId: user.organizationId },
      });
      if (!classification) throw new NotFoundException('Classification not found');
    }
    return this.prisma.asset.create({
      data: {
        organizationId: user.organizationId,
        code: body.code.trim(),
        name: body.name.trim(),
        description: body.description,
        unitId: body.unitId,
        classificationId: body.classificationId,
      },
    });
  }

  async delegate(
    user: AuthUser,
    body: { granteeId: string; unitId: string; reason: string; startsAt: string; endsAt: string },
  ) {
    if (!body.reason?.trim()) throw new BadRequestException('A delegation reason is required');
    await this.requireUnit(user.organizationId, body.unitId);
    const grantee = await this.prisma.user.findFirst({
      where: { id: body.granteeId, organizationId: user.organizationId },
    });
    if (!grantee) throw new NotFoundException('User not found');
    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    if (!(startsAt < endsAt)) throw new BadRequestException('Delegation dates are invalid');
    return this.prisma.delegatedScope.create({
      data: {
        organizationId: user.organizationId,
        grantorId: user.id,
        granteeId: body.granteeId,
        unitId: body.unitId,
        reason: body.reason.trim(),
        startsAt,
        endsAt,
      },
    });
  }

  listDelegations(organizationId: string) {
    return this.prisma.delegatedScope.findMany({
      where: { organizationId },
      include: { grantor: true, grantee: true, unit: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async substitute(
    user: AuthUser,
    body: { principalId: string; substituteId: string; reason: string; startsAt: string; endsAt: string },
  ) {
    if (!body.reason?.trim()) throw new BadRequestException('A substitute reason is required');
    if (body.principalId === body.substituteId) throw new BadRequestException('A substitute must be a different person');
    const [principal, substitute] = await Promise.all([
      this.prisma.user.findFirst({ where: { id: body.principalId, organizationId: user.organizationId } }),
      this.prisma.user.findFirst({ where: { id: body.substituteId, organizationId: user.organizationId } }),
    ]);
    if (!principal || !substitute) throw new NotFoundException('User not found');
    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    if (!(startsAt < endsAt)) throw new BadRequestException('Substitute dates are invalid');
    return this.prisma.approvalSubstitute.create({
      data: {
        organizationId: user.organizationId,
        principalId: body.principalId,
        substituteId: body.substituteId,
        reason: body.reason.trim(),
        startsAt,
        endsAt,
      },
    });
  }

  listSubstitutes(organizationId: string) {
    return this.prisma.approvalSubstitute.findMany({
      where: { organizationId },
      include: { principal: true, substitute: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async requireUnit(organizationId: string, id: string) {
    const unit = await this.prisma.organizationUnit.findFirst({ where: { id, organizationId } });
    if (!unit) throw new NotFoundException('Unit not found');
    return unit;
  }

  private async isDescendant(organizationId: string, candidateId: string, ancestorId: string) {
    let current = await this.prisma.organizationUnit.findFirst({
      where: { id: candidateId, organizationId },
      select: { parentId: true },
    });
    const seen = new Set<string>();
    while (current?.parentId) {
      if (current.parentId === ancestorId) return true;
      if (seen.has(current.parentId)) return true;
      seen.add(current.parentId);
      current = await this.prisma.organizationUnit.findFirst({
        where: { id: current.parentId, organizationId },
        select: { parentId: true },
      });
    }
    return false;
  }
}
