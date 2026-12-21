# Zeebe and workflows

Camunda 8 uses Zeebe as the workflow broker. This application talks to Zeebe through a small `WorkflowEngine` contract:

- `start` a process for a business key
- `advance` that process with an event
- `ping` the engine

Two implementations exist.

| Engine | When it is used | Where state lives |
|---|---|---|
| Local | `WORKFLOW_ENGINE=local` (default) | PostgreSQL `WorkflowInstance` |
| Camunda | `WORKFLOW_ENGINE=camunda` | Local row plus a Zeebe process instance when Zeebe accepts the start call |

Evidence approval is the path that currently starts and advances a workflow. Submit starts `evidence-approval`. Approve sends `approve`. Reject sends `reject`.

## Local engine

The local engine is a PostgreSQL state machine. It does not need Zeebe.

Evidence approval states:

```text
start   → UNDER_REVIEW
approve → APPROVED
reject  → REJECTED
```

The same table can store `audit-lifecycle` and `remediation` instances. Those process names are part of the engine contract. The current audit and remediation screens write their own PostgreSQL status fields.

Use the local engine for development, CI, and any environment where Zeebe is optional.

## What Compose starts

`docker-compose.yml` starts Camunda Zeebe 8.6:

| Port | Purpose |
|---|---|
| 26500 | Zeebe gateway |
| 8088 | Zeebe REST API, mapped from container port 8080 |

The API reads `ZEEBE_REST_URL`, default `http://localhost:8088`.

This repository does not ship BPMN files and does not deploy process definitions on startup. Zeebe can be healthy while a process start still fails if `evidence-approval` has not been deployed.

## Camunda adapter behavior

When `WORKFLOW_ENGINE=camunda`:

1. The adapter first writes the local workflow row. That keeps the desk consistent if Zeebe is down.
2. It then `POST`s to `{ZEEBE_REST_URL}/v2/process-instances` with `processDefinitionId` set to the process type, for example `evidence-approval`, and variables that include the business key.
3. If Zeebe returns success, the local row stores `engine=camunda` and the Zeebe process instance key.
4. If Zeebe is unreachable or returns an error, the API logs a warning and keeps the local state.
5. `advance` currently updates the local state machine. It does not publish a Zeebe message.
6. Readiness calls `{ZEEBE_REST_URL}/v2/topology`. A failed ping marks workflow as down and does not block login or evidence CRUD.

PostgreSQL evidence status remains the record auditors see. Zeebe is the optional process ledger beside that record.

## Switch to Camunda

1. Start Compose and confirm Zeebe REST:

```sh
curl -s http://localhost:8088/v2/topology
```

2. Deploy BPMN process definitions whose ids match the engine types you intend to start:

- `evidence-approval`
- `audit-lifecycle`
- `remediation`

Deploy them with the Camunda 8 REST or `zbctl` tools for your Zeebe version. The application will not deploy them for you.

3. Set the API environment and restart the API:

```sh
WORKFLOW_ENGINE=camunda
ZEEBE_REST_URL=http://localhost:8088
```

4. Check readiness:

```sh
curl -s http://localhost:3000/api/v1/ready
```

`dependencies.workflow` should be `true` when topology responds.

5. Submit a draft evidence item as `owner`, then approve it as `reviewer`. Confirm the evidence status in the desk, the `WorkflowInstance` row in PostgreSQL, and the process instance in Zeebe.

## Switch back to local

```sh
WORKFLOW_ENGINE=local
```

Restart the API. New workflow starts stay in PostgreSQL only.

## Operate Zeebe

- Persist `zeebe-data`. Losing the volume loses broker state.
- Keep Zeebe on the private network. The local Compose ports are for development.
- Watch disk watermarks. The Compose service raises the disk usage watermarks so a laptop disk does not pause the broker too early.
- Back up PostgreSQL even when Zeebe is enabled. Evidence status, history, and the local workflow row live there.
- If topology fails, the desk continues on local workflow state. Fix Zeebe, then decide whether to replay process instances.

## Health

| Check | Meaning |
|---|---|
| `GET http://localhost:8088/v2/topology` | Zeebe REST is reachable |
| `GET http://localhost:3000/api/v1/ready` | API reports `dependencies.workflow` |
| Evidence submit / approve | Local workflow row changes even if Zeebe start fails |

See [operations.md](operations.md) for the other infrastructure services.
