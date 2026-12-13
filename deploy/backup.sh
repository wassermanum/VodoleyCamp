#!/bin/sh
# Keep the scheduled command stable. Relative paths start at the repository root.
set -eu
umask 077
cd "$(dirname "$0")/.."
exec python3 deploy/snapshot.py backup --compose \
  --output "${BACKUP_ROOT:-./backups}/$(date -u +%Y%m%dT%H%M%SZ)"
