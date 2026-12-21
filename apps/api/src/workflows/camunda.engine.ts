import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { LocalWorkflowEngine } from './local.engine';
import { WorkflowEngine } from './workflow.engine';

@Injectable()
export class CamundaWorkflowEngine implements WorkflowEngine {
  private readonly logger = new Logger(CamundaWorkflowEngine.name);
  private readonly baseUrl = process.env.ZEEBE_REST_URL ?? 'http://localhost:8088';

  constructor(
    private readonly prisma: PrismaService,
    private readonly local: LocalWorkflowEngine,
  ) {}

  async start(input: {
    organizationId: string;
    type: 'evidence-approval' | 'audit-lifecycle' | 'remediation';
    businessKey: string;
    payload: Record<string, unknown>;
  }) {
    const local = await this.local.start(input);
    try {
      const response = await fetch(`${this.baseUrl}/v2/process-instances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          processDefinitionId: input.type,
          variables: { ...input.payload, businessKey: input.businessKey },
        }),
      });
      if (response.ok) {
        const body = (await response.json()) as { processInstanceKey?: string | number };
        await this.prisma.workflowInstance.update({
          where: { id: local.id },
          data: { engine: 'camunda', externalId: String(body.processInstanceKey ?? '') },
        });
      } else {
        this.logger.warn(`Camunda start returned ${response.status}; local workflow state remains authoritative`);
      }
    } catch (error) {
      this.logger.warn(`Camunda start failed: ${String(error)}`);
    }
    return local;
  }

  async advance(input: { organizationId: string; type: string; businessKey: string; event: string }) {
    return this.local.advance(input);
  }

  async ping() {
    try {
      const response = await fetch(`${this.baseUrl}/v2/topology`);
      return response.ok;
    } catch {
      return false;
    }
  }
}
