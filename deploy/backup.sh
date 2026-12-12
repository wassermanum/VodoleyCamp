#!/bin/sh
# A coordinated snapshot for single-instance Docker Compose deployments.
set -eu
umask 077
cd "$(dirname "$0")/.."
compose() { docker compose -f compose.deploy.yaml "$@"; }
out="${BACKUP_ROOT:-./backups}/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$(dirname "$out")"
mkdir "$out"
git rev-parse HEAD > "$out/revision.txt"
test -n "$(compose ps -q --status running web)"
compose stop web
trap 'compose start web' EXIT
compose exec -T db pg_dump -U vodoley -d vodoley -Fc --no-owner --no-acl > "$out/database.dump"
compose run --rm --no-deps -T web tar -C /data -cf - . > "$out/files.tar"
test -s "$out/database.dump"
test -s "$out/files.tar"
(cd "$out" && sha256sum database.dump files.tar revision.txt > SHA256SUMS)
