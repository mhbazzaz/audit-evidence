# Product

Facts below are taken from `AI_Audit_Evidence_Manager_Cursor_Spec.md` in this folder. They were not re-interviewed.

## Platform

web

## Users

Internal audit, compliance, and control owners at banks and financial institutions. They collect evidence, map it to controls, survive review, and show an auditor what is covered.

## Job

Keep a reconstructable chain from standard to requirement to control to evidence to document, then through audit, finding, and remediation.

## Positioning

On-premise audit evidence manager with private RAG. Not a generic drive and not a full GRC platform.

## Constraints

- On-premise, including Keycloak, Ollama, MinIO, Elasticsearch, PostgreSQL
- Tenant isolation on the server
- AI is advisory and must cite sources
- WCAG 2.2 AA, light/dark, RTL/LTR
- English and Persian UI, with Persian using right-to-left layout

## Stack

Delegated from the spec: NestJS, React, Vite, Prisma, PostgreSQL, Redis, BullMQ, MinIO, Elasticsearch, Keycloak, Ollama, Camunda 8.
