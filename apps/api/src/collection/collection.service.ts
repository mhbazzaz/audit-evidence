import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { parsePage, pageResult } from '../common/pagination';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuthUser } from '../auth/auth.types';
import { adapterByCode, checksumPayload, fixtureCatalog } from './adapters';

@Injectable()
export class CollectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  catalog() {
    return fixtureCatalog();
  }

  async listConnectors(organizationId: string, query: { page?: string; pageSize?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = { organizationId };
    const [items, total] = await Promise.all([
      this.prisma.connectorInstance.findMany({
        where,
        include: { _count: { select: { runs: true, artifacts: true } } },
        orderBy: { name: 'asc' },
        skip,
        take,
      }),
      this.prisma.connectorInstance.count({ where }),
    ]);
    const now = Date.now();
    return pageResult(
      items.map((item) => ({
        ...item,
        stale: Boolean(item.disconnectedAt) || !item.lastSuccessAt || (item.freshnessDeadline !== null && item.freshnessDeadline.getTime() < now),
      })),
      total,
      page,
      pageSize,
    );
  }

  async createConnector(
    user: AuthUser,
    body: { adapterCode: string; name: string; credentialRef: string; destinations: string[]; fixtureMode?: boolean },
  ) {
    const adapter = adapterByCode(body.adapterCode);
    if (!adapter) throw new BadRequestException('Unknown adapter');
    if (!body.name?.trim()) throw new BadRequestException('Connector name is required');
    const config = {
      fixtureMode: body.fixtureMode !== false,
      destinations: body.destinations ?? [],
      credentialRef: body.credentialRef,
    };
    try {
      adapter.validate(config);
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Invalid connector configuration');
    }
    const record = await this.prisma.connectorInstance.create({
      data: {
        organizationId: user.organizationId,
        adapterCode: adapter.code,
        name: body.name.trim(),
        ownerId: user.id,
        credentialRef: body.credentialRef.trim(),
        destinations: config.destinations,
        fixtureMode: config.fixtureMode,
        enabled: false,
      },
    });
    await this.auditLog.record({
      organizationId: user.organizationId,
      actorId: user.id,
      action: 'connector.create',
      resource: 'connector',
      resourceId: record.id,
      after: { ...record, credentialRef: record.credentialRef },
    });
    return record;
  }

  async testConnector(user: AuthUser, id: string) {
    const connector = await this.requireConnector(user.organizationId, id);
    const adapter = adapterByCode(connector.adapterCode)!;
    return adapter.test({
      organizationId: connector.organizationId, fixtureMode: connector.fixtureMode,
      destinations: connector.destinations as string[],
      credentialRef: connector.credentialRef,
    });
  }

  async setEnabled(user: AuthUser, id: string, enabled: boolean) {
    await this.requireConnector(user.organizationId, id);
    return this.prisma.connectorInstance.update({
      where: { id },
      data: { enabled, disconnectedAt: enabled ? null : new Date(), configRevision: { increment: 1 } },
    });
  }

  async rotateCredential(user: AuthUser, id: string, credentialRef: string) {
    if (!credentialRef?.trim()) throw new BadRequestException('A credential reference is required');
    await this.requireConnector(user.organizationId, id);
    return this.prisma.connectorInstance.update({
      where: { id },
      data: { credentialRef: credentialRef.trim(), configRevision: { increment: 1 } },
    });
  }

  async schedule(user: AuthUser, connectorId: string, intervalHours: number) {
    await this.requireConnector(user.organizationId, connectorId);
    if (!Number.isSafeInteger(intervalHours) || intervalHours < 1) throw new BadRequestException('Interval hours must be a positive integer');
    return this.prisma.collectionSchedule.create({
      data: {
        organizationId: user.organizationId,
        connectorId,
        intervalHours,
        enabled: true,
        nextRunAt: new Date(),
      },
    });
  }

  async enrollCollector(user: AuthUser, body: { name: string; fingerprint: string }) {
    if (!body.name?.trim() || !body.fingerprint?.trim()) throw new BadRequestException('Collector name and fingerprint are required');
    return this.prisma.collector.create({
      data: { organizationId: user.organizationId, name: body.name.trim(), fingerprint: body.fingerprint.trim() },
    });
  }

  async revokeCollector(user: AuthUser, id: string) {
    const collector = await this.prisma.collector.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!collector) throw new NotFoundException('Collector not found');
    return this.prisma.collector.update({ where: { id }, data: { revokedAt: new Date() } });
  }

  async listCollectors(organizationId: string) {
    return this.prisma.collector.findMany({ where: { organizationId }, orderBy: { name: 'asc' } });
  }

  async listRuns(organizationId: string, query: { page?: string; pageSize?: string; connectorId?: string }) {
    const { page, pageSize, skip, take } = parsePage(query);
    const where = { organizationId, ...(query.connectorId ? { connectorId: query.connectorId } : {}) };
    const [items, total] = await Promise.all([
      this.prisma.collectionRun.findMany({
        where,
        include: { connector: { select: { name: true, adapterCode: true } }, _count: { select: { artifacts: true } } },
        orderBy: { startedAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.collectionRun.count({ where }),
    ]);
    return pageResult(items, total, page, pageSize);
  }

  async getRun(organizationId: string, id: string) {
    const run = await this.prisma.collectionRun.findFirst({
      where: { id, organizationId },
      include: { artifacts: true, connector: true },
    });
    if (!run) throw new NotFoundException('Collection run not found');
    return run;
  }

  async run(user: AuthUser, connectorId: string, options?: { interruptAfterPage?: number; replayOfId?: string }) {
    const connector = await this.requireConnector(user.organizationId, connectorId);
    if (!connector.enabled) throw new BadRequestException('Connector is disabled');
    if (connector.disconnectedAt) throw new BadRequestException('Connector is disconnected');
    const adapter = adapterByCode(connector.adapterCode);
    if (!adapter) throw new BadRequestException('Unknown adapter');
    const run = await this.prisma.collectionRun.create({
      data: {
        organizationId: user.organizationId,
        connectorId,
        status: 'RUNNING',
        cursorBefore: connector.cursor,
        replayOfId: options?.replayOfId ?? null,
      },
    });
    try {
      let cursor = connector.cursor;
      const records: import('./adapters').AdapterRecord[] = [];
      let pages = 0;
      let complete = false;
      while (!complete) {
        const page = await adapter.collect(
          {
            organizationId: connector.organizationId, fixtureMode: connector.fixtureMode,
            destinations: connector.destinations as string[],
            credentialRef: connector.credentialRef,
          },
          cursor,
        );
        if (++pages > 100 || (!page.complete && !page.nextCursor)) throw new BadRequestException('Invalid pagination');
        for (const record of page.records) {
          if (records.length >= 1000) throw new BadRequestException('Collection batch exceeds 1000 records');
          records.push(record);
        }
        cursor = page.nextCursor;
        complete = page.complete;
        if (options?.interruptAfterPage && pages >= options.interruptAfterPage && !complete) {
          await this.prisma.collectionRun.update({
            where: { id: run.id },
            data: { status: 'INTERRUPTED', pages, cursorAfter: connector.cursor, finishedAt: new Date(), error: 'Transfer interrupted before cursor commit' },
          });
          return this.getRun(user.organizationId, run.id);
        }
      }
      await this.prisma.$transaction(async tx => {
        await tx.collectionRun.update({
          where: { id: run.id, status: 'RUNNING' },
          data: { status: 'SUCCEEDED', pages, cursorAfter: cursor, finishedAt: new Date() },
        });
        await tx.connectorInstance.update({
          where: { id: connector.id, enabled: true, disconnectedAt: null, updatedAt: connector.updatedAt },
          data: { cursor, lastSuccessAt: new Date(), freshnessDeadline: new Date(Date.now() + 86400000), lastError: null },
        });
        for (const record of records) await this.storeArtifact(tx, user, connector.id, run.id, adapter.version, record, connector.fixtureMode);
      }, { timeout: 60000 });
      return this.getRun(user.organizationId, run.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Collection failed';
      await this.prisma.connectorInstance.update({ where: { id: connector.id }, data: { lastError: message } });
      await this.prisma.collectionRun.updateMany({
        where: { id: run.id, status: 'RUNNING' },
        data: { status: 'FAILED', error: message, finishedAt: new Date() },
      });
      return this.getRun(user.organizationId, run.id);
    }
  }

  async cancel(user: AuthUser, id: string) {
    const run = await this.getRun(user.organizationId, id);
    if (run.status !== 'RUNNING' && run.status !== 'QUEUED') return run;
    return this.prisma.collectionRun.update({ where: { id, status: run.status }, data: { status: 'CANCELLED', finishedAt: new Date() } });
  }

  async tick(organizationId: string) {
    const due = await this.prisma.collectionSchedule.findMany({
      where: { organizationId, enabled: true, nextRunAt: { lte: new Date() } },
      include: { connector: true },
    });

    let ran = 0;
    for (const schedule of due) {
      if (!schedule.connector.enabled) continue;
      const owner = await this.prisma.user.findFirst({ where: { organizationId, id: schedule.connector.ownerId } });
      if (!owner) continue;
      const claim = await this.prisma.collectionSchedule.updateMany({
        where: { id: schedule.id, enabled: true, nextRunAt: schedule.nextRunAt },
        data: { nextRunAt: new Date(Date.now() + schedule.intervalHours * 3600000) },
      });
      if (!claim.count) continue;
      await this.run(
        { id: owner.id, organizationId, email: owner.email, displayName: owner.displayName, permissions: [], roles: [] },
        schedule.connectorId,
      );
      ran += 1;
    }
    return { ran };
  }

  private async storeArtifact(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    connectorId: string,
    runId: string,
    adapterVersion: string,
    record: { source: string; sourceRevision: string; sourceTimestamp: string; title: string; payload: Record<string, unknown> },
    fixture: boolean,
  ) {
    const checksum = checksumPayload(record.payload);
    const existing = await tx.collectionArtifact.findUnique({
      where: {
        organizationId_connectorId_source_sourceRevision: {
          organizationId: user.organizationId,
          connectorId,
          source: record.source,
          sourceRevision: record.sourceRevision,
        },
      },
    });
    if (existing) {
      if (existing.checksum !== checksum) throw new BadRequestException("Source revision changed");
      await tx.collectionArtifact.update({
        where: { id: existing.id },
        data: { runId, reusedBytes: true, collectedAt: new Date() },
      });
      return existing;
    }
    const evidence = fixture ? null : await tx.evidence.create({
      data: {
        organizationId: user.organizationId,
        title: record.title,
        description: `Collected from ${record.source} revision ${record.sourceRevision}`,
        status: 'DRAFT',
        ownerId: user.id,
        history: { create: { toStatus: 'DRAFT', comment: 'Collected draft requires approval' } },
      },
    });
    return tx.collectionArtifact.create({
      data: {
        organizationId: user.organizationId,
        connectorId,
        runId,
        source: record.source,
        sourceRevision: record.sourceRevision,
        sourceTimestamp: new Date(record.sourceTimestamp),
        checksum,
        adapterVersion,
        payload: record.payload as Prisma.InputJsonValue,
        evidenceId: evidence?.id,
      },
    });
  }

  private async requireConnector(organizationId: string, id: string) {
    const connector = await this.prisma.connectorInstance.findFirst({ where: { id, organizationId } });
    if (!connector) throw new NotFoundException('Connector not found');
    return connector;
  }
}
