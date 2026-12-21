import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { WorkflowEngine } from './workflow.engine';

const NEXT: Record<string, Record<string, string>> = {
  'evidence-approval': {
    start: 'UNDER_REVIEW',
    approve: 'APPROVED',
    reject: 'REJECTED',
  },
  'audit-lifecycle': {
    start: 'PLANNED',
    begin: 'IN_PROGRESS',
    fieldwork: 'FIELDWORK',
    report: 'REPORTING',
    close: 'CLOSED',
  },
  remediation: {
    start: 'OPEN',
    begin: 'IN_PROGRESS',
    complete: 'COMPLETED',
    cancel: 'CANCELLED',
  },
};

@Injectable()
export class LocalWorkflowEngine implements WorkflowEngine {
  constructor(private readonly prisma: PrismaService) {}

  async start(input: {
    organizationId: string;
    type: 'evidence-approval' | 'audit-lifecycle' | 'remediation';
    businessKey: string;
    payload: Record<string, unknown>;
  }) {
    const state = NEXT[input.type].start;
    const record = await this.prisma.workflowInstance.upsert({
      where: {
        organizationId_type_businessKey: {
          organizationId: input.organizationId,
          type: input.type,
          businessKey: input.businessKey,
        },
      },
      update: { state, externalId: null, payload: input.payload as Prisma.InputJsonValue, engine: 'local' },
      create: {
        organizationId: input.organizationId,
        type: input.type,
        businessKey: input.businessKey,
        state,
        payload: input.payload as Prisma.InputJsonValue,
        engine: 'local',
      },
    });
    return { id: record.id, state: record.state };
  }

  async advance(input: { organizationId: string; type: string; businessKey: string; event: string }) {
    const next = NEXT[input.type]?.[input.event];
    if (!next) {
      throw new Error(`Unknown workflow event ${input.event} for ${input.type}`);
    }
    const record = await this.prisma.workflowInstance.upsert({
      where: {
        organizationId_type_businessKey: {
          organizationId: input.organizationId,
          type: input.type,
          businessKey: input.businessKey,
        },
      },
      update: { state: next },
      // Imported and seeded reviews may predate the workflow row.
      create: {
        organizationId: input.organizationId,
        type: input.type,
        businessKey: input.businessKey,
        state: next,
        engine: 'local',
        payload: input.type === 'evidence-approval' ? { evidenceId: input.businessKey } : {},
      },
    });
    return { id: record.id, state: record.state };
  }

  async ping() {
    return true;
  }
}
