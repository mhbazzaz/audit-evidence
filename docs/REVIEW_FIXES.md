# Review fixes and rollout

This change supersedes earlier verification claims for the affected workflows. Run the authenticated integration suite and browser tests with the deployment stack before release. Validate scope changes with representative users and recheck permissions after membership changes.

## Deployment settings

- Set EVIDENCE_RETENTION_DAYS to a positive integer before running a purge preview. Review the held and retained lists. Only expired soft-deleted metadata without linked documents or submissions is eligible. Shared files and submission archives require a separate retention decision. Storage object lock remains provider dependent.
- Set RISK_APPETITE to a value from 1 through 25. The default is 9. Above that value the accepting user needs risk.accept and admin.manage and must document compensating measures.
- SLA simulations use 08:00 to 17:00 in the policy timezone. Pauses extend the recorded deadline by elapsed time. The scheduler uses the request reminder policy as a fallback for other obligation types.
- Existing report snapshots and gap analyses are restricted to their creators. New benchmarks compare current scoped readiness to the user's most recent saved report. Generate a baseline snapshot first.
- The form creates sequential role assignments. The local engine also handles parallel paths with all-predecessor joins. Unsupported conditions, timers and escalations fail validation. Review older definitions before publishing. Camunda requires deployed definitions matching workflow codes.

## Live evidence feeds

Configure EVIDENCE_FEEDS in the API environment as a JSON object. The key is the credential reference entered in the UI. Example with placeholder values follows.

```json
{"ops-backup":{"organizationId":"tenant-uuid","adapter":"veeam","url":"https://reports.example.invalid/backup","tokenEnv":"OPS_BACKUP_READ_TOKEN"}}
```

Set the named token separately in the deployment secret manager. Only bind trusted HTTPS endpoints that return normalized read-only records. Native vendor responses need an upstream adapter. The collector issues GET requests with a bearer token and optional cursor query parameter. A page must conform to this format.

```json
{"records":[{"source":"backup/critical","sourceRevision":"42","sourceTimestamp":"2026-12-22T06:00:00Z","title":"Critical jobs","payload":{"criticalSucceeded":true}}],"nextCursor":null,"complete":true}
```

Use a new source revision for each observation. Monitoring ignores fixture, failed and stale sources. Use a single scheduler replica until multi-worker coordination has been verified. Remote workflow delivery can be retried after a network failure. Require downstream deduplication by event ID.

## Release tests

Run npm ci, npm run db:generate, npm run typecheck, npm run lint, npm test and npm run build. In an isolated deployment run migrations and seed, start the API and identity provider, rerun npm test with API_PUBLIC_URL and KEYCLOAK_URL set and run npm run test:e2e. Check concurrent idempotent writes, failed delivery retries, export byte verification, retention previews, two-role workflows and PDF rendering in both languages.
