import { WORKFLOW_ENGINE, WorkflowEngine } from "../workflows/workflow.engine";
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma.service';

const CONSUMERS = ['audit-projection', 'notification-fanout'] as const;
const MAX_ATTEMPTS = 8;

@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService, @Inject(WORKFLOW_ENGINE) private readonly workflow: WorkflowEngine) {}

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.publishDue().catch((error) => this.logger.warn(String(error)));
    }, 2000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async enqueue(
    tx: Prisma.TransactionClient | PrismaService,
    input: {
      organizationId: string;
      aggregateType: string;
      aggregateId: string;
      revision: number;
      actorId?: string | null;
      correlationId?: string | null;
      type: string;
      payload: Prisma.InputJsonValue;
    },
  ) {
    return tx.outboxEvent.create({
      data: {
        organizationId: input.organizationId,
        eventId: randomUUID(),
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        revision: input.revision,
        actorId: input.actorId ?? null,
        correlationId: input.correlationId ?? null,
        type: input.type,
        payload: input.payload,
      },
    });
  }

  async publishDue(limit = 25) {
    const events = await this.prisma.outboxEvent.findMany({
      where: { publishedAt: null, deadLetteredAt: null },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    let published = 0;
    for (const event of events) {
      try {
        await this.deliver(event.id);
        published += 1;
      } catch (error) {
        const attempts = event.attempts + 1;
        await this.prisma.outboxEvent.update({
          where: { id: event.id },
          data: {
            attempts,
            lastError: String(error).slice(0, 500),
            deadLetteredAt: attempts >= MAX_ATTEMPTS ? new Date() : null,
          },
        });
      }
    }
    return { published };
  }

  async deliver(outboxEventId: string) {
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "OutboxEvent" WHERE id = ${outboxEventId}::uuid FOR UPDATE`;
      const event = await tx.outboxEvent.findUnique({ where: { id: outboxEventId } });
      if (!event) throw new NotFoundException('Event not found');
      if (event.publishedAt) return;
      const { organizationId, aggregateId, actorId } = event;
      const action = ({ 'evidence.submitted': 'submit', 'evidence.approved': 'approve', 'evidence.rejected': 'reject' } as Record<string, string>)[event.type];
      if (!action || event.aggregateType !== 'evidence') throw new Error('Unsupported event type');
      const payload = event.payload as { ownerId?: string; ip?: string };
      const workflow = { organizationId, type: 'evidence-approval' as const, businessKey: aggregateId };
      for (const consumer of CONSUMERS) {
        const existing = await tx.outboxDelivery.findUnique({
          where: {
            organizationId_consumer_eventId: {
              organizationId: event.organizationId,
              consumer,
              eventId: event.eventId,
            },
          },
        });
        if (existing?.status === 'DELIVERED') continue;
        if (consumer === 'audit-projection') {
          await tx.auditLog.create({ data: {
            organizationId, actorId, action: 'evidence.' + action, resource: 'evidence', resourceId: aggregateId,
            ip: payload.ip, after: event.payload as Prisma.InputJsonValue, createdAt: event.createdAt,
          } });
        } else {
          const recipients = action === 'submit'
            ? await tx.user.findMany({ where: { organizationId, roles: { some: { role: { permissions: { some: { permission: { code: 'evidence.approve' } } } } } } }, select: { id: true } })
            : [await tx.user.findFirstOrThrow({ where: { id: payload.ownerId ?? (await tx.evidence.findFirstOrThrow({ where: { id: aggregateId, organizationId } })).ownerId, organizationId } })];
          await tx.notification.createMany({ data: recipients.map(({ id }) => ({
            organizationId, userId: id, title: action === 'submit' ? 'Evidence ready for review' : action === 'approve' ? 'Evidence approved' : 'Evidence rejected',
            body: 'Open the record to view details', href: '/evidence/' + aggregateId,
          })) });
        }
        await tx.outboxDelivery.upsert({
          where: {
            organizationId_consumer_eventId: {
              organizationId: event.organizationId,
              consumer,
              eventId: event.eventId,
            },
          },
          update: { status: 'DELIVERED', deliveredAt: new Date(), attempts: { increment: 1 }, lastError: null },
          create: {
            organizationId: event.organizationId,
            outboxEventId: event.id,
            eventId: event.eventId,
            consumer,
            status: 'DELIVERED',
            attempts: 1,
            deliveredAt: new Date(),
          },
        });
      }
      if (action === 'submit') await this.workflow.start({ ...workflow, payload: { evidenceId: aggregateId, eventId: event.eventId } });
      else await this.workflow.advance({ ...workflow, event: action });
      await tx.outboxEvent.update({
        where: { id: event.id },
        data: { publishedAt: new Date(), lastError: null },
      });
    }, { timeout: 15000 });
  }

  list(organizationId: string, deadLetters = false) {
    return this.prisma.outboxEvent.findMany({
      where: {
        organizationId,
        ...(deadLetters ? { deadLetteredAt: { not: null } } : {}),
      },
      include: { deliveries: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async replay(organizationId: string, id: string) {
    const event = await this.prisma.outboxEvent.findFirst({ where: { id, organizationId } });
    if (!event) throw new NotFoundException('Event not found');
    if (event.publishedAt) return event;
    await this.prisma.outboxEvent.update({
      where: { id: event.id },
      data: { publishedAt: null, deadLetteredAt: null, lastError: null },
    });
    await this.deliver(event.id);
    return this.prisma.outboxEvent.findUnique({ where: { id: event.id }, include: { deliveries: true } });
  }
}
