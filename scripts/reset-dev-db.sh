#!/usr/bin/env bash
# Drops and recreates the LOCAL development database, then migrates and seeds. Never point this at production.
set -euo pipefail
DB="${1:-slss_dev}"
case "$DB" in *prod*) echo "refusing"; exit 1;; esac
psql -h localhost -U postgres -qc "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
DATABASE_MIGRATION_URL="postgres://postgres@localhost:5432/$DB" npx tsx scripts/migrate.ts
NODE_ENV=development DATABASE_MIGRATION_URL="postgres://postgres@localhost:5432/$DB" npx tsx --env-file-if-exists=.env.local scripts/seed.ts
