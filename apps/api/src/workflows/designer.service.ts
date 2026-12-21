import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { validateGraph, type WorkflowGraph } from '../domain/workflow-graph';

@Injectable()
export class DesignerService {
  constructor(private readonly prisma: PrismaService) {}

  list(organizationId: string) {
    return this.prisma.workflowDefinition.findMany({
      where: { organizationId },
      include: { revisions: { orderBy: { revision: 'desc' } } },
      orderBy: { code: 'asc' },
    });
  }

  async create(user: AuthUser, body: { code: string; name: string; engine?: string; graph: WorkflowGraph }) {
    if (!body.code?.trim() || !body.name?.trim()) throw new BadRequestException('Workflow code and name are required');
    const definition = await this.prisma.workflowDefinition.create({
      data: { organizationId: user.organizationId, code: body.code.trim(), name: body.name.trim(), engine: body.engine === 'camunda' ? 'camunda' : 'local' },
    });
    const revision = await this.prisma.workflowDefinitionRevision.create({
      data: { definitionId: definition.id, revision: 1, graph: body.graph as unknown as Prisma.InputJsonValue },
    });
    return { ...definition, revisions: [revision] };
  }

  async addRevision(user: AuthUser, id: string, graph: WorkflowGraph) {
    const definition = await this.requireDefinition(user.organizationId, id);
    const latest = definition.revisions[0];
    return this.prisma.workflowDefinitionRevision.create({
      data: { definitionId: id, revision: (latest?.revision ?? 0) + 1, graph: graph as unknown as Prisma.InputJsonValue },
    });
  }

  validate(graph: WorkflowGraph) {
    const errors = validateGraph(graph);
    return { ok: errors.length === 0, errors };
  }

  async publish(user: AuthUser, definitionId: string, revisionId: string) {
    const definition = await this.requireDefinition(user.organizationId, definitionId);
    const revision = definition.revisions.find((item) => item.id === revisionId);
    if (!revision) throw new NotFoundException('Workflow revision not found');
    const errors = validateGraph(revision.graph as unknown as WorkflowGraph);
    if (errors.length) throw new BadRequestException(errors.join('; '));
    return this.prisma.workflowDefinitionRevision.update({
      where: { id: revisionId },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
  }

  async simulate(user: AuthUser, definitionId: string, revisionId: string) {
    const definition = await this.requireDefinition(user.organizationId, definitionId);
    const revision = definition.revisions.find((item) => item.id === revisionId);
    if (!revision) throw new NotFoundException('Workflow revision not found');
    const graph = revision.graph as unknown as WorkflowGraph;
    return { engine: definition.engine, remote: definition.engine === 'camunda' ? 'not-started' : 'local-only', path: graph.steps.map((step) => step.id), validation: this.validate(graph) };
  }

  async start(user: AuthUser, definitionId: string, businessKey: string) {
    const definition = await this.requireDefinition(user.organizationId, definitionId);
    const published = definition.revisions.find((item) => item.status === 'PUBLISHED');
    if (!published) throw new ConflictException('No published revision is available');
    const graph = published.graph as unknown as WorkflowGraph;
    const firstTask = graph.steps.find((step) => step.type === 'task' || step.type === 'parallel');
    const instance = await this.prisma.designedWorkflowInstance.create({
      data: {
        organizationId: user.organizationId,
        revisionId: published.id,
        businessKey,
        state: firstTask?.id ?? 'end',
        engine: definition.engine,
        remoteState: definition.engine === 'camunda' ? 'REMOTE_START_PENDING' : 'LOCAL',
      },
    });
    const tasks = graph.steps.filter((step) => step.type === 'task' || step.type === 'parallel');
    if (tasks.length) {
      await this.prisma.designedWorkflowTask.createMany({
        data: tasks.map((step) => ({ instanceId: instance.id, stepId: step.id, assigneeId: step.assignee ?? user.id })),
      });
    }
    if (definition.engine === 'camunda') await this.tryRemoteStart(instance.id, businessKey);
    return this.inspect(user.organizationId, instance.id);
  }

  async retryRemote(user: AuthUser, instanceId: string) {
    const instance = await this.inspect(user.organizationId, instanceId);
    if (instance.engine !== 'camunda') throw new ConflictException('Local workflows have no remote start');
    await this.tryRemoteStart(instance.id, instance.businessKey);
    return this.inspect(user.organizationId, instanceId);
  }

  listInstances(organizationId: string) {
    return this.prisma.designedWorkflowInstance.findMany({
      where: { organizationId },
      include: { revision: true, tasks: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  private async tryRemoteStart(instanceId: string, businessKey: string) {
    const baseUrl = process.env.ZEEBE_REST_URL ?? 'http://localhost:8088';
    try {
      const response = await fetch(`${baseUrl}/v2/process-instances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ processDefinitionId: 'designed-workflow', variables: { businessKey } }),
      });
      await this.prisma.designedWorkflowInstance.update({
        where: { id: instanceId },
        data: { remoteState: response.ok ? 'REMOTE_STARTED' : 'REMOTE_START_FAILED' },
      });
    } catch {
      await this.prisma.designedWorkflowInstance.update({
        where: { id: instanceId },
        data: { remoteState: 'REMOTE_START_FAILED' },
      });
    }
  }

  async complete(user: AuthUser, instanceId: string, stepId: string) {
    const instance = await this.inspect(user.organizationId, instanceId);
    const task = instance.tasks.find((item) => item.stepId === stepId);
    if (!task) throw new NotFoundException('Workflow task not found');
    if (task.status === 'DONE') throw new ConflictException('Parallel approval cannot complete twice');
    await this.prisma.designedWorkflowTask.update({
      where: { id: task.id },
      data: { status: 'DONE', completedById: user.id, completedAt: new Date() },
    });
    const remaining = await this.prisma.designedWorkflowTask.count({ where: { instanceId, status: 'OPEN' } });
    if (remaining === 0) {
      await this.prisma.designedWorkflowInstance.update({ where: { id: instanceId }, data: { state: 'end' } });
    }
    return this.inspect(user.organizationId, instanceId);
  }

  async inspect(organizationId: string, id: string) {
    const instance = await this.prisma.designedWorkflowInstance.findFirst({
      where: { id, organizationId },
      include: { tasks: true, revision: true },
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');
    return instance;
  }

  private async requireDefinition(organizationId: string, id: string) {
    const definition = await this.prisma.workflowDefinition.findFirst({
      where: { id, organizationId },
      include: { revisions: { orderBy: { revision: 'desc' } } },
    });
    if (!definition) throw new NotFoundException('Workflow definition not found');
    return definition;
  }
}
