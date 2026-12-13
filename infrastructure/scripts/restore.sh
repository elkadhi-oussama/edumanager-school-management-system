#!/usr/bin/env bash
set -euo pipefail

# Restore PostgreSQL backup into target database
BACKUP_FILE="${1:?Usage: ./restore.sh <path-to-sql.gz>}"
gunzip -c "${BACKUP_FILE}" | psql "${DATABASE_URL:?DATABASE_URL must be set}"
echo "Restore completed from ${BACKUP_FILE}"
