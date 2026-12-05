#!/bin/sh
# Restores a backup over the current database. Stop the app and worker first:
#   docker compose -f docker-compose.prod.yml stop app worker
#   docker compose -f docker-compose.prod.yml exec backup sh /deploy/restore.sh /backups/talklith-<date>.dump
#   docker compose -f docker-compose.prod.yml start app worker
set -eu
[ $# -eq 1 ] && [ -f "$1" ] || { echo "Usage: restore.sh /backups/talklith-<date>.dump"; ls -1 /backups; exit 1; }
echo "Restoring $1 into database talklith (existing data is replaced)..."
pg_restore -h db -U talklith -d talklith --clean --if-exists --no-owner "$1"
echo "Done."
