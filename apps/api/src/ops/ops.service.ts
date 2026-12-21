import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { entitlementActive, verifyEntitlement, type EntitlementPayload } from '../domain/license';

@Injectable()
export class OpsService {
  constructor(private readonly prisma: PrismaService) {}

  async metrics(organizationId: string) {
    const [outbox, runs, holds] = await Promise.all([
      this.prisma.outboxEvent.count({ where: { organizationId, publishedAt: null, deadLetteredAt: null } }),
      this.prisma.collectionRun.count({ where: { organizationId, status: 'FAILED' } }),
      this.prisma.legalHold.count({ where: { organizationId, releasedAt: null } }),
    ]);
    return {
      outboxBacklog: outbox,
      failedCollectionRuns: runs,
      activeHolds: holds,
      generatedAt: new Date().toISOString(),
    };
  }

  license(organizationId: string) {
    return this.prisma.licenseEntitlement.findFirst({ where: { organizationId }, orderBy: { createdAt: 'desc' } });
  }

  async importLicense(user: AuthUser, body: { payload: EntitlementPayload; signature: string }) {
    const publicPem = process.env.LICENSE_PUBLIC_KEY;
    if (!publicPem) throw new BadRequestException('License public trust material is not configured');
    if (!verifyEntitlement(body.payload, body.signature, publicPem)) throw new BadRequestException('Entitlement signature is invalid');
    const validUntil = new Date(body.payload.validUntil);
    return this.prisma.licenseEntitlement.create({
      data: {
        organizationId: user.organizationId,
        installationId: body.payload.installationId,
        payload: body.payload,
        signature: body.signature,
        validUntil,
        status: entitlementActive(validUntil),
      },
    });
  }
}
