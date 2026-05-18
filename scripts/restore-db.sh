#!/usr/bin/env bash
# Restore the predefined-replies database from a backup archive.
#
#   ./scripts/restore-db.sh backups/predefined-replies-YYYYMMDD-HHMMSS.archive.gz
#
# --drop replaces the current contents of the database with the archive's.
# Requires an explicit file argument so it can never run by accident.
set -euo pipefail

ARCHIVE="${1:-}"
CONTAINER="predefine_mongo_1"

if [ -z "$ARCHIVE" ] || [ ! -f "$ARCHIVE" ]; then
  echo "Usage: $0 <path-to-.archive.gz>"
  echo "Available backups:"
  ls -1t /home/ubuntu/predefine/backups/predefined-replies-*.archive.gz 2>/dev/null || echo "  (none)"
  exit 1
fi

if [ "$(id -u)" -eq 0 ]; then DOCKER="docker"; else DOCKER="sudo -n docker"; fi

echo "Restoring '$ARCHIVE' into database (this REPLACES current contents)..."
$DOCKER exec -i "$CONTAINER" mongorestore --archive --gzip --drop < "$ARCHIVE"
echo "Restore complete."
