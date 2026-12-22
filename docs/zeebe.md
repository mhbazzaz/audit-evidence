# Local workflows and Zeebe

Two paths can start workflows. Check which path produced the record before diagnosing a missing remote instance.

| Path | Selection | Local record | Remote process ID |
| --- | --- | --- | --- |
| Evidence submission and review | API setting `WORKFLOW_ENGINE`, default `local` | `WorkflowInstance` | `evidence-approval` |
| Published workflow definition | Engine saved on the definition | `DesignedWorkflowInstance` and tasks | Definition code |

The [Compose stack](../docker-compose.yml) starts Zeebe 8.6.7 even when the API uses local approvals. It publishes gateway port 26500 and REST port 8088. The local API reads `ZEEBE_REST_URL`, default `http://localhost:8088`.

## Evidence approval

1. Submission pins the review set and records an outbox event. The [dispatcher](../apps/api/src/events/outbox.service.ts) starts the workflow using the evidence ID as business key.
2. The [local engine](../apps/api/src/workflows/local.engine.ts) stores `UNDER_REVIEW`. The [Camunda adapter](../apps/api/src/workflows/camunda.engine.ts) also attempts `POST /v2/process-instances`. A successful call records the external key. A failed call logs a warning and leaves local state in place.
3. Approve and reject advance local state to `APPROVED` or `REJECTED`. The adapter does not publish those transitions as Zeebe messages. Confirm the local review and any remote work independently.

The engine contract also names audit lifecycle and remediation transitions. Their presence in the contract does not establish a deployed BPMN process.

## Designer workflows

Use **Workflows** to define ordered assignments, validate a revision and publish it. Simulation computes a local path without starting Zeebe. Starting a published definition creates local tasks and pins the revision. Publishing another revision leaves earlier instances on their original version.

The [designer](../apps/api/src/workflows/designer.service.ts) records remote start status separately. Inspect `GET /api/v1/workflow-instances/:id`. A pending or failed Camunda start can be retried through `POST /api/v1/workflow-instances/:id/retry-remote` with `workflow.manage`. Check the external system for an existing instance first, especially after a timeout. A remote start can succeed even when the response is lost.

## Enable and check Camunda

1. Start the broker. For the demo run `curl -fsS http://localhost:8088/v2/topology`.
2. Deploy matching process definitions separately. The application does not deploy BPMN on startup.
3. For evidence approvals set `WORKFLOW_ENGINE=camunda` and `ZEEBE_REST_URL=http://localhost:8088` in the local environment and restart the API. Use a reachable private endpoint for a remote deployment.
4. Check `dependencies.workflow` at `/api/v1/ready`. In Camunda mode this checks topology. Exercise a submission and verify the external key and business key in the broker.
5. For a designer workflow, check the selected engine on the definition and inspect remote state after starting an instance.

To return evidence approvals to PostgreSQL, set `WORKFLOW_ENGINE=local` and restart the API. Existing remote processes and designer definitions require separate management. Preserve broker data and application state during [recovery](backup-restore.md).
