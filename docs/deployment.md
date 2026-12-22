# Deployment and upgrades

For a workstation demo, follow [getting started](getting-started.md). The root [Compose file](../docker-compose.yml) runs infrastructure only. The local launcher runs the API and Vite on the host. A shared deployment needs its own application services, routing, secrets and persistent storage.

## Prepare a release

1. Record the Git revision, existing migration state and last known working images. Take a coordinated [backup](backup-restore.md) before changing an existing environment.
2. Run the checks in [release tests](REVIEW_FIXES.md#release-tests) against disposable data. Verify both locales, a review download, user scope and the intended workflow engine.
3. Build from the repository root. The [API Dockerfile](../apps/api/Dockerfile) expects a root build context and runs `node dist/main.js`. The [web Dockerfile](../apps/web/Dockerfile) builds static assets for Nginx. Test each image on the target architecture. Verify the API image can load the generated Prisma Client.
4. Set `VITE_KEYCLOAK_TOKEN_URL` to the browser-reachable realm token endpoint and `VITE_KEYCLOAK_CLIENT_ID` to the public client **at web build time**. Changing API environment variables later does not rewrite a static bundle. Keep secrets out of Vite variables.
5. The supplied [Nginx configuration](../apps/web/nginx.conf) serves SPA routes and forwards `/api/` to `api:3000`. Provide that service name or change the upstream. Match the upload limit to `MAX_UPLOAD_BYTES` with room for multipart framing.

## Configure the environment

| Component | Check before serving users |
| --- | --- |
| API | Set `NODE_ENV=production`, `AUTH_MODE=keycloak`, `WEB_ORIGIN` and the API port. Route browser traffic through HTTPS. |
| Identity | Configure a persistent Keycloak database, issuer, realm, audience and allowed origins. Follow the [identity guide](keycloak.md). Remove demo accounts and development credentials. |
| Database | Use a PostgreSQL database with the vector extension installed before the first migration. Set `DATABASE_URL` for the migration job and API. Container loopback addresses refer to the current container. |
| Storage | Configure a durable bucket and credentials, or explicitly mount a persistent disk root. Verify retention capabilities and provision signing keys before enabling mandatory controls. |
| Jobs | Set `REDIS_URL`. Start with a single scheduler until coordination across replicas is tested. |
| Search and models | Provision Elasticsearch and the required Ollama models inside the target network. For offline installation, stage packages, images, models and OCR assets before disconnecting. |
| Workflows | Keep local execution or configure [Zeebe](zeebe.md) and deploy matching definitions. Verify remote delivery separately. |

The demo exposes infrastructure ports, starts Keycloak in development mode and disables Elasticsearch security. Keep infrastructure private and use managed secrets. Review [rollout settings](REVIEW_FIXES.md) for collection feeds, risk thresholds and retention.

## Migrate and release

Run one migration job from the checked-out release with the target database environment supplied externally. These commands assume the full repository and build dependencies.

```sh
npm ci
npm run db:generate
npm run db:migrate
```

The migration command applies committed Prisma migrations. Keep demo seeding out of shared environment upgrades. Do not start the demo launcher against a shared database.

Deploy the matching API and web artifacts. Check `GET /api/v1/health` for process liveness and parse `GET /api/v1/ready` for `status: ready`. A successful HTTP response can contain `degraded`. Check database and storage first. Then test login, upload, processing, search, a reviewer decision and the version-specific download. Check optional services on [Operations](operations.md).

## Rollback

Pause writes and workers if a migration or verification step fails. Save migration logs and the failing revision. Revert application artifacts only when the previous API can use the deployed schema. Otherwise restore a coordinated database and object snapshot in isolation or prepare a reviewed forward migration. Reconcile pending jobs and external workflow starts before reopening traffic.
