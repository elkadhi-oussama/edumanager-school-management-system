#!/usr/bin/env bash
set -euo pipefail

# Encrypted PostgreSQL backup script for EduManager
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
FILENAME="edumanager_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
pg_dump "${DATABASE_URL:?DATABASE_URL must be set}" | gzip > "${BACKUP_DIR}/${FILENAME}"

if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --yes --encrypt --recipient "${BACKUP_GPG_RECIPIENT}" "${BACKUP_DIR}/${FILENAME}"
  rm -f "${BACKUP_DIR}/${FILENAME}"
  echo "Encrypted backup created: ${BACKUP_DIR}/${FILENAME}.gpg"
else
  echo "Backup created: ${BACKUP_DIR}/${FILENAME}"
fi
