import { ForbiddenException, BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { AuthUser } from '../auth/auth.types';
import { workflowPlan, validateGraph, type WorkflowGraph } from '../domain/workflow-graph';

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

  assignees(organizationId: string) {
    return this.prisma.role.findMany({
      where: { organizationId },
      select: { name: true },
      orderBy: { name: 'asc' },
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
    const path = workflowPlan(graph, new Set(graph.steps.map((step) => step.id))).path.map((id) => {
      const step = graph.steps.find((item) => item.id === id);
      return step?.assignee || step?.type || id;
    });
    return { engine: definition.engine, remote: definition.engine === 'camunda' ? 'not-started' : 'local-only', path, validation: this.validate(graph) };
  }

  async start(user: AuthUser, definitionId: string, businessKey: string) {
    const definition = await this.requireDefinition(user.organizationId, definitionId);
    const published = definition.revisions.find((item) => item.status === 'PUBLISHED');
    if (!published) throw new ConflictException('No published revision is available');
    const graph = published.graph as unknown as WorkflowGraph;
    const errors = validateGraph(graph);
    if (errors.length) throw new BadRequestException(errors);
    const { ready } = workflowPlan(graph, new Set());
    const instance = await this.prisma.designedWorkflowInstance.create({
      data: {
        organizationId: user.organizationId,
        revisionId: published.id,
        businessKey,
        state: ready.map(step => step.id).join(',') || 'end',
        tasks: { create: ready.map(step => ({ stepId: step.id, assigneeId: step.assignee })) },
        engine: definition.engine,
        remoteState: definition.engine === 'camunda' ? 'REMOTE_START_PENDING' : 'LOCAL',
      },
    });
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
    const instance = await this.prisma.designedWorkflowInstance.findUniqueOrThrow({
      where: { id: instanceId }, include: { revision: { include: { definition: true } } },
    });
    const claim = await this.prisma.designedWorkflowInstance.updateMany({
      where: { id: instanceId, remoteState: { in: ['REMOTE_START_PENDING', 'REMOTE_START_FAILED'] } },
      data: { remoteState: 'REMOTE_STARTING' },
    });
    if (!claim.count) throw new ConflictException('Remote start already attempted');
    const baseUrl = process.env.ZEEBE_REST_URL ?? 'http://localhost:8088';
    try {
      const response = await fetch(`${baseUrl}/v2/process-instances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ processDefinitionId: instance.revision.definition.code, variables: { businessKey, instanceId, revisionId: instance.revisionId } }),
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
    await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "DesignedWorkflowInstance" WHERE id = ${instanceId}::uuid AND "organizationId" = ${user.organizationId}::uuid FOR UPDATE`;
      const instance = await tx.designedWorkflowInstance.findFirstOrThrow({
        where: { id: instanceId, organizationId: user.organizationId }, include: { tasks: true, revision: true },
      });
      const task = instance.tasks.find(row => row.stepId === stepId);
      if (!task || task.status !== 'OPEN') throw new ConflictException('Task is not open');
      const graph = instance.revision.graph as unknown as WorkflowGraph;
      if (validateGraph(graph).length) throw new ConflictException('Unsupported workflow');
      const done = new Set(instance.tasks.filter(row => row.status === 'DONE').map(row => row.stepId));
      const step = workflowPlan(graph, done).ready.find(row => row.id === stepId);
      if (!step) throw new ConflictException('Prerequisites incomplete');
      if (!this.canComplete(user, step.assignee)) {
        throw new ForbiddenException('Task assigned to another reviewer');
      }
      await tx.designedWorkflowTask.update({
        where: { id: task.id, status: 'OPEN' },
        data: { status: 'DONE', completedById: user.id, completedAt: new Date() },
      });
      done.add(stepId);
      const { ready } = workflowPlan(graph, done);
      if (ready.length) await tx.designedWorkflowTask.createMany({
        data: ready.map(row => ({ instanceId, stepId: row.id, assigneeId: row.assignee })), skipDuplicates: true,
      });
      await tx.designedWorkflowInstance.update({
        where: { id: instanceId }, data: { state: ready.map(row => row.id).join(',') || 'end' },
      });
    });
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

  private canComplete(user: AuthUser, assignee?: string) {
    if (user.permissions.includes('workflow.manage')) return true;
    if (!assignee) return false;
    const needle = assignee.trim().toLowerCase();
    if (user.id === assignee) return true;
    if (user.email.toLowerCase() === needle) return true;
    if (user.email.split('@')[0]?.toLowerCase() === needle) return true;
    if (user.displayName.toLowerCase() === needle) return true;
    return user.roles.some((role) => role.toLowerCase() === needle);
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
