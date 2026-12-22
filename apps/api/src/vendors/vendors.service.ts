import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';

@Injectable()
export class VendorsService {
  constructor(private readonly prisma: PrismaService) {}

  list(organizationId: string) {
    return this.prisma.vendor.findMany({
      where: { organizationId },
      include: { records: { where: { internalOnly: false } } },
      orderBy: { code: 'asc' },
    });
  }

  create(user: AuthUser, body: { code: string; name: string; criticality: string; certificateExpiresAt?: string }) {
    if (!body.code?.trim() || !body.name?.trim()) throw new BadRequestException('Vendor code and name are required');
    return this.prisma.vendor.create({
      data: {
        organizationId: user.organizationId,
        code: body.code.trim(),
        name: body.name.trim(),
        criticality: body.criticality || 'MEDIUM',
        certificateExpiresAt: body.certificateExpiresAt ? new Date(body.certificateExpiresAt) : null,
      },
    });
  }

  async addRecord(user: AuthUser, vendorId: string, body: { kind: string; title: string; body: string; internalOnly?: boolean }) {
    await this.requireVendor(user.organizationId, vendorId);
    return this.prisma.vendorRecord.create({
      data: {
        organizationId: user.organizationId,
        vendorId,
        kind: body.kind || 'NOTE',
        title: body.title,
        body: body.body,
        internalOnly: Boolean(body.internalOnly),
      },
    });
  }

  async invite(user: AuthUser, vendorId: string, expiresAt: string) {
    await this.requireVendor(user.organizationId, vendorId);
    const token = randomBytes(24).toString('hex');
    const invitation = await this.prisma.vendorInvitation.create({
      data: {
        organizationId: user.organizationId,
        vendorId,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(expiresAt),
      },
    });
    return { id: invitation.id, token, expiresAt: invitation.expiresAt };
  }

  async portal(token: string) {
    const invitation = await this.requireInvitation(token);
    const vendor = await this.prisma.vendor.findFirst({
      where: { id: invitation.vendorId },
      include: { records: { where: { internalOnly: false } } },
    });
    return { vendor, invitation: { expiresAt: invitation.expiresAt } };
  }

  async portalUpload(token: string, body: { title: string; body: string }) {
    const invitation = await this.requireInvitation(token);
    return this.prisma.vendorRecord.create({
      data: {
        organizationId: invitation.organizationId,
        vendorId: invitation.vendorId,
        kind: 'SUPPLIER_UPLOAD',
        title: body.title,
        body: body.body,
        internalOnly: false,
      },
    });
  }

  async offboard(user: AuthUser, vendorId: string) {
    await this.requireVendor(user.organizationId, vendorId);
    await this.prisma.vendorInvitation.updateMany({
      where: { vendorId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return this.prisma.vendor.update({ where: { id: vendorId }, data: { status: 'OFFBOARDED' } });
  }

  async tick(organizationId: string) {
    const expired = await this.prisma.vendor.findMany({
      where: { organizationId, certificateExpiresAt: { lte: new Date() }, status: { notIn: ['OFFBOARDED', 'REASSESS'] } },
    });
    for (const vendor of expired) {
      await this.prisma.vendor.updateMany({ where: { id: vendor.id, status: vendor.status, certificateExpiresAt: vendor.certificateExpiresAt }, data: { status: 'REASSESS' } });
    }
    return { reassess: expired.length };
  }

  private async requireVendor(organizationId: string, id: string) {
    const vendor = await this.prisma.vendor.findFirst({ where: { id, organizationId, status: { not: "OFFBOARDED" } } });
    if (!vendor) throw new NotFoundException('Vendor not found');
    return vendor;
  }

  private async requireInvitation(token: string) {
    const invitation = await this.prisma.vendorInvitation.findUnique({
      where: { vendor: { status: { not: "OFFBOARDED" } }, tokenHash: createHash('sha256').update(token).digest('hex') },
    });
    if (!invitation || invitation.revokedAt || invitation.expiresAt.getTime() <= Date.now()) {
      throw new ForbiddenException('Supplier invitation is invalid');
    }
    return invitation;
  }
}
