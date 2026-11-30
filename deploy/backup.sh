#!/bin/sh
# Daily pg_dump of the Talklith database into the "backups" volume, keeping BACKUP_KEEP_DAYS days (default 14).
# These copies live on the same server: also turn on your provider's server backups or snapshots (see COMO_COLOCAR_NO_AR.md).
set -u
KEEP="${BACKUP_KEEP_DAYS:-14}"
notify() {
  [ -n "${ALERT_WEBHOOK_URL:-}" ] || return 0
  wget -q -O /dev/null --header 'content-type: application/json' \
    --post-data "{\"text\":\"Talklith backup: $1\",\"content\":\"Talklith backup: $1\"}" "$ALERT_WEBHOOK_URL" || true
}
while true; do
  STAMP=$(date -u +%Y-%m-%dT%H%MZ)
  FILE="/backups/talklith-$STAMP.dump"
  if pg_dump -h db -U talklith -d talklith -Fc -f "$FILE.tmp" && [ -s "$FILE.tmp" ]; then
    mv "$FILE.tmp" "$FILE"
    echo "backup ok: $FILE ($(du -h "$FILE" | cut -f1))"
  else
    rm -f "$FILE.tmp"
    echo "backup FAILED at $STAMP" >&2
    notify "failed at $STAMP"
  fi
  find /backups -name 'talklith-*.dump' -mtime +"$KEEP" -delete
  sleep 86400
done
