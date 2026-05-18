#!/usr/bin/env bash
# Daily backup of the predefined-replies MongoDB database.
# Writes a compressed mongodump archive and keeps the most recent 14.
# Safe to run by hand or from cron (root). Never deletes DB data.
set -euo pipefail

BACKUP_DIR="/home/ubuntu/predefine/backups"
DB="predefined-replies"
CONTAINER="predefine_mongo_1"
KEEP=14

# root (cron) can call docker directly; the ubuntu user needs sudo.
if [ "$(id -u)" -eq 0 ]; then DOCKER="docker"; else DOCKER="sudo -n docker"; fi

mkdir -p "$BACKUP_DIR"
TS="$(date +%Y%m%d-%H%M%S)"
FILE="$BACKUP_DIR/${DB}-${TS}.archive.gz"
TMP="${FILE}.partial"

# Stream a gzip mongodump archive from inside the container to the host.
if $DOCKER exec "$CONTAINER" mongodump --db "$DB" --archive --gzip > "$TMP" 2>/dev/null \
   && [ -s "$TMP" ]; then
  mv "$TMP" "$FILE"
  SIZE="$(du -h "$FILE" | cut -f1)"
  echo "$(date '+%F %T') OK  backup -> $(basename "$FILE") ($SIZE)"
else
  rm -f "$TMP"
  echo "$(date '+%F %T') ERR backup FAILED (mongodump error or empty output)"
  exit 1
fi

# Retention: keep the newest $KEEP, delete older ones.
ls -1t "$BACKUP_DIR"/${DB}-*.archive.gz 2>/dev/null | tail -n +$((KEEP + 1)) | while read -r old; do
  rm -f "$old" && echo "$(date '+%F %T') --  pruned $(basename "$old")"
done
