# Backup and restore

A recoverable review needs both the database row identifying the submitted version and the object bytes matching its checksum. Choose a recovery point, pause writes and workers, and record the application revision, migration history and storage configuration. Keep backups encrypted outside the repository and outside the source containers.

## Capture a recovery point

| Data | Capture | Recovery check |
| --- | --- | --- |
| PostgreSQL | Application database, required roles, grants and extension versions | Organization, submission, request, finding, hold and outbox counts |
| MinIO or disk | All referenced keys, versions, metadata and applicable retention settings | Download an older pinned version and compare its checksum |
| Identity | Persistent Keycloak database plus realm and client configuration | Restored subjects still match `User.keycloakSub` |
| Signing and verification | Protected key material, key identifiers and historical trusted public keys | Verify a pre-backup export against a trusted key |
| Jobs and workflows | Capture pending work and the external engine's supported backup if in use | Reconcile incomplete jobs and external instance IDs before retrying |

### Local database example

These shell commands assume the default demo database and user. Run them from the repository root with the PostgreSQL service running. Use a new destination for every capture.

```sh
umask 077
backup_dir=$(mktemp -d "$HOME/aem-backup.XXXXXXXX")
docker compose exec -T postgres pg_dump -U aem -Fc aem > "$backup_dir/aem.dump"
docker compose exec -T postgres pg_restore --list < "$backup_dir/aem.dump"
```

Check exit statuses and retain the path. Listing the archive checks its catalog. A restore drill is still necessary.

### Files and identity

For a local bucket with a preconfigured host-side MinIO client alias named `aem`, run `mc mirror aem/evidence "$backup_dir/evidence"` **on the host**. This only copies current objects. Use a version-aware backup process for versioned or locked storage. For disk storage, capture the configured `DISK_STORAGE_ROOT` with permissions intact.

The demo realm JSON provides initial identities. Compose mounts the import file but does not persist Keycloak's data directory or connect it to the extra PostgreSQL database created by the initialization script. Preserve changed identities before removing the container. A realm import alone cannot recover all runtime state.

## Restore drill

1. Provision an isolated destination matching the captured versions. Keep scheduled jobs and outbound integrations disabled until reconciliation.
2. Prepare an empty database with the necessary roles and pgvector installed on the server. For the demo archive, with an empty database named `aem_restore` already created in the isolated Compose project, run

   ```sh
   docker compose exec -T postgres pg_restore -U aem --exit-on-error -d aem_restore < "$backup_dir/aem.dump"
   ```

3. Restore the original object keys, identity data, signing configuration and any engine state. Point the isolated API at the restored database and storage. Start with the matching application revision. Avoid demo seeding.
4. Validate login, scope, document counts and a pinned submission whose document has a newer version. Compare the downloaded bytes with the stored checksum.
5. Rebuild the search projection with `POST /api/v1/admin/reindex` as an administrator. Review queue and outbox state before replay. Check [readiness](operations.md#health) and export verification.
6. Record restore duration, recovery point, missing records and verification results before deciding whether to switch traffic.
