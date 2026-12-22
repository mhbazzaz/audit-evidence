# Rollout and regression checks

Use this checklist after upgrading an existing deployment. Keep a [recovery point](backup-restore.md) and run destructive test cases only against a disposable copy.

## Startup and data

1. Confirm Node.js 22.12 or later and Compose v2 with wait support. For a fresh demo use `npm start`. For an existing local demo use `npm start -- --db-only --seed` if sample records are missing.
2. Check migration output, then run the same setup again. Confirm there are no pending migrations, existing grants and user details remain unchanged and demo records are not duplicated.
3. Exercise occupied ports with disposable listeners. Check that the selected API port serves readiness, Vite proxies to it and both supported web origins can sign in. Confirm `--kill-port` leaves a declined listener running.
4. Open Operations without a license, refresh after import and inspect failures separately. Search for a missing phrase, clear it without submitting and check the visible list and browser Back action. Repeat with a restricted account.

## Deployment settings

- Set `EVIDENCE_RETENTION_DAYS` to a positive integer before running a purge preview. Review the held and retained lists. Only expired soft-deleted metadata without linked documents or submissions is eligible. Shared files and submission archives require a separate retention decision. Storage object lock remains provider dependent.
- Set `RISK_APPETITE` to a value from 1 through 25. The default is 9. Above that value the accepting user needs risk.accept and admin.manage and must document compensating measures.
- SLA simulations use 08:00 to 17:00 in the policy timezone. Pauses extend the recorded deadline by elapsed time. The scheduler uses the request reminder policy as a fallback for other obligation types.
- Existing report snapshots and gap analyses are restricted to their creators. New benchmarks compare current scoped readiness to the user's most recent saved report. Generate a baseline snapshot first.
- The form creates sequential role assignments. The local engine also handles parallel paths with all-predecessor joins. Unsupported conditions, timers and escalations fail validation. Review older definitions before publishing. Camunda requires deployed definitions matching workflow codes.

## Live evidence feeds

Configure `EVIDENCE_FEEDS` in the API environment as a JSON object. The key is the credential reference entered in the UI. Example with placeholder values follows.

```json
{"ops-backup":{"organizationId":"tenant-uuid","adapter":"veeam","url":"https://reports.example.invalid/backup","tokenEnv":"OPS_BACKUP_READ_TOKEN"}}
```

Set the named token separately in the deployment secret manager. Only bind trusted HTTPS endpoints that return normalized read-only records. Native vendor responses need an upstream adapter. The collector issues GET requests with a bearer token and optional cursor query parameter. A page must conform to this format.

```json
{"records":[{"source":"backup/critical","sourceRevision":"42","sourceTimestamp":"2026-12-22T06:00:00Z","title":"Critical jobs","payload":{"criticalSucceeded":true}}],"nextCursor":null,"complete":true}
```

Use a new source revision for each observation. Live monitoring requires an enabled, connected source outside fixture mode. Check the latest run succeeded, the freshness deadline has not passed and the observation is within the last 24 hours. Use a single scheduler replica until multi-worker coordination has been verified. Remote workflow delivery can be retried after a network failure. Require downstream deduplication by event ID.

## Release tests

Run `npm ci`, `npm run db:generate`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` from the repository root. Start the isolated demo at the default ports and follow [development and tests](getting-started.md#development-and-tests). Repeat `npm test` against the healthy API and run `npm run test:e2e`. Record the commit, environment, commands, results and any skipped checks.

| Exercise | Expected observation |
| --- | --- |
| Replace a file after submit | The review download and export still reference the submitted version |
| Repeat an idempotent decision | The same request returns its recorded result. A conflicting body is rejected. |
| Change membership or clearance | Search, linked documents, downloads and counts respect current access |
| Retry a delivery | Inspect local and remote state for duplicate tasks or instances |
| Test a hold | A purge preview excludes held records. Review the preview before any deletion. |
| Verify a signed package | Check the trusted public key and compare independently calculated bytes with the signed manifest |
| Open saved reports | Check owner access and English and Persian PDF and DOCX output |
