export const WORKFLOW_ENGINE = 'WORKFLOW_ENGINE';

export interface WorkflowEngine {
  start(input: {
    organizationId: string;
    type: 'evidence-approval' | 'audit-lifecycle' | 'remediation';
    businessKey: string;
    payload: Record<string, unknown>;
  }): Promise<{ id: string; state: string }>;
  advance(input: {
    organizationId: string;
    type: string;
    businessKey: string;
    event: string;
  }): Promise<{ id: string; state: string }>;
  ping(): Promise<boolean>;
}
