# Backup and restore

PostgreSQL is the transactional source of truth. MinIO holds file bytes. Elasticsearch and pgvector can be rebuilt from those two.

## Backup

```sh
# Database
docker compose exec -T postgres pg_dump -U aem aem > backup-aem.sql

# Files
docker compose exec -T minio mc alias set local http://localhost:9000 "$MINIO_ACCESS_KEY" "$MINIO_SECRET_KEY"
docker compose exec -T minio mc mirror local/evidence ./backup-evidence
```

Also export the Keycloak realm if local users were changed after import.

## Restore

1. Stop the API.
2. Restore PostgreSQL: `docker compose exec -T postgres psql -U aem aem < backup-aem.sql`
3. Restore MinIO objects into the `evidence` bucket.
4. Start the API.
5. Reindex search: `POST /api/v1/admin/reindex` as an administrator.

Do not restore Elasticsearch as a substitute for PostgreSQL.
