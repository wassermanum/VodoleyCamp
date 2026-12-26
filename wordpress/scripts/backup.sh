#!/usr/bin/env bash
# Read-only backup of the local Compose stack. Run in Bash (including Debian WSL).
set -euo pipefail
set +x
umask 077
cd "$(dirname "$0")/../.."

project=vodoley-wp
env_file=wordpress/.env
while getopts 'p:e:' option; do
  case "$option" in
    p) project="$OPTARG" ;;
    e) env_file="$OPTARG" ;;
    *) exit 2 ;;
  esac
done
shift "$((OPTIND - 1))"
if (( $# )) || [[ ! "$project" =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
  printf '%s\n' 'Usage: bash wordpress/scripts/backup.sh -p PROJECT [-e ENV_FILE]' >&2
  exit 2
fi

root=backups/wordpress-port
if [[ -L backups || -L "$root" ]] || ! git check-ignore -q -- "$root/ignore-check"; then
  printf '%s\n' 'Expected a local Git-ignored backup directory.' >&2
  exit 1
fi
if [[ ! -r "$env_file" ]]; then
  printf '%s\n' 'Missing local Compose settings. Supply -e ENV_FILE.' >&2
  exit 1
fi
compose=(docker compose --env-file "$env_file" -f compose.wordpress.yaml -p "$project")
web() { "${compose[@]}" exec -T web "$@"; }
db() { "${compose[@]}" exec -T db "$@"; }
web test -d /var/vodoley-private
web test -f /var/www/html/wp-config.php
db sh -ec 'MYSQL_PWD="$MARIADB_PASSWORD" mariadb --user="$MARIADB_USER" "$MARIADB_DATABASE" -Nse "SELECT 1"' >/dev/null

stamp=$(date -u '+%Y%m%dT%H%M%SZ')
out="$root/$project-$stamp"
mkdir -p "$root"
mkdir "$out"
step=init
trap 'printf "Failed during %s. Incomplete snapshot at %s\n" "$step" "$out" >&2' ERR

step=manifest
{
  printf 'project=%s\ncreated_utc=%s\n' "$project" "$stamp"
  printf 'git_head=%s\n' "$(git rev-parse HEAD)"
  for service in db web; do
    container=$("${compose[@]}" ps -q "$service")
    docker inspect --format "$service={{.Config.Image}} {{.Image}}" "$container"
  done
} > "$out/manifest.txt"

# Include even uncommitted local code. Runtime config and credentials are separate.
step=project
sources=(compose.wordpress.yaml wordpress/.env.example wordpress/uploads.ini
         wordpress/plugins wordpress/themes wordpress/scripts wordpress/tests)
if [[ -f wordpress/README.md ]]; then sources+=(wordpress/README.md); fi
tar --exclude='.env' --exclude='*.key' --exclude='*.pem' --exclude='*.log' \
    --exclude='node_modules' --exclude='__pycache__' -czf "$out/project.tar.gz" "${sources[@]}"

step=database
db sh -ec 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb-dump --user="$MARIADB_USER" \
    --single-transaction --quick --skip-lock-tables --no-tablespaces --hex-blob \
    --default-character-set=utf8mb4 "$MARIADB_DATABASE"' | gzip -1 > "$out/database.sql.gz"

step=wordpress
# Capture all files in the core volume, including extensions and .htaccess.
# Read-only bind mounts are captured separately in project.tar.gz.
web tar -C /var/www/html --exclude='./wp-config.php' \
    --exclude='./wp-content/mu-plugins/vdc-media-guard.php' \
    --exclude='./wp-content/plugins/vodoley-core' \
    --exclude='./wp-content/themes/vodoley' -cf - . 2>/dev/null | gzip -1 > "$out/core.tar.gz"

step=media
# Already compressed images dominate the data. A plain tar avoids expensive recompression.
web tar --sort=name --format=gnu -C /var/vodoley-private -cf - . 2>/dev/null > "$out/private.tar"

step=validation
gzip -t "$out/database.sql.gz"
gzip -dc "$out/database.sql.gz" | awk '/^CREATE TABLE /{n++} /^-- Dump completed/{ok=1} END{if (!ok || !n) exit 1; print "tables=" n}' >> "$out/manifest.txt"
tar -tzf "$out/core.tar.gz" >/dev/null
tar -tzf "$out/project.tar.gz" >/dev/null
tar -tf "$out/private.tar" | awk 'END{print "media_entries=" NR}' >> "$out/manifest.txt"
(
  cd "$out"
  sha256sum database.sql.gz core.tar.gz project.tar.gz private.tar manifest.txt > SHA256SUMS.partial
  sha256sum --check --quiet SHA256SUMS.partial
)
# A second deterministic read catches uploads, edits or withdrawals during the copy.
actual=$(web bash -eo pipefail -c 'tar --sort=name --format=gnu -C /var/vodoley-private -cf - . 2>/dev/null | sha256sum')
expected=$(awk '$2 == "private.tar"{ print $1 }' "$out/SHA256SUMS.partial")
[[ "${actual%% *}" == "$expected" ]]
mv "$out/SHA256SUMS.partial" "$out/SHA256SUMS"
trap - ERR
printf 'Verified %s\n' "$out"
