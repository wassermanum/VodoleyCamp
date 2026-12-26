#!/usr/bin/env bash
# Run from a private release directory. Never point this at a live database.
set -euo pipefail
set +x
umask 077
cd "$(dirname "$0")/../.."
work="${VDC_STAGE_DIR:-$PWD/incoming}"
work=$(realpath "$work")
config="${VDC_STAGE_ENV:-$PWD/.env.stage}"
project="${VDC_STAGE_PROJECT:-vodoley-wp-stage}"
[[ "$project" =~ ^(vdc-stage-rehearsal|vodoley-wp-stage)$ && -f "$config" ]]
dc=(docker compose --env-file "$config" -p "$project" -f compose.wordpress.staging.yaml)
web() { "${dc[@]}" exec -T -u www-data web "$@"; }
sql() {
  "${dc[@]}" exec -T db sh -ec 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb --user="$MARIADB_USER" --default-character-set=utf8mb4 "$MARIADB_DATABASE" "$@"' sh "$@"
}
case "${1:-}" in
  init)
    [[ -s "$work/database.sql.gz" && -s "$work/core.tar.gz" ]]
    (cd "$work" && sha256sum --check SHA256SUMS)
    gzip -t "$work/database.sql.gz" "$work/core.tar.gz"
    "${dc[@]}" up -d --wait db
    [[ -z "$(sql -Nse 'SHOW TABLES')" ]] || { echo 'Refusing to overwrite an existing DB.' >&2; exit 1; }
    "${dc[@]}" run --rm --no-deps -T --entrypoint sh web -ec '
      test ! -f /var/www/html/wp-config.php
      test ! -e /var/vodoley-private/library
      chown www-data:www-data /var/vodoley-private
      tar -xzf - -C /var/www/html
      test ! -f /var/www/html/wp-config.php' < "$work/core.tar.gz"
    gzip -dc "$work/database.sql.gz" | sql
    "${dc[@]}" up -d --wait web
    ;;
  configure)
    # Pass a unique password for the staging administrator on stdin.
    web php /opt/vodoley/stage-restore.php --apply
    ;;
  media)
    [[ -s "$work/media.json" && -n "${VDC_SOURCE_VOLUME:-}" ]]
    # Only the one-off process can see Payload's files, and only for reading.
    if [[ "$VDC_SOURCE_VOLUME" == /* ]]; then
      test -d "$VDC_SOURCE_VOLUME"
    else
      docker volume inspect "$VDC_SOURCE_VOLUME" >/dev/null
    fi
    chmod 644 "$work/media.json"
    "${dc[@]}" run --no-deps --rm -T --user www-data \
      --volume "$work/media.json:/opt/media.json:ro" \
      --volume "$VDC_SOURCE_VOLUME:/opt/payload-files:ro" \
      --entrypoint php web /opt/vodoley/stage-media.php --apply
    ;;
  check)
    web php /opt/vodoley/stage-restore.php --check
    ;;
  files)
    [[ -s "$work/media.json" ]]
    "${dc[@]}" cp "$work/media.json" web:/opt/media.json
    "${dc[@]}" exec -T web chmod 644 /opt/media.json
    web php /opt/vodoley/stage-media.php --check
    ;;
  *)
    echo 'Usage: stage.sh init|configure|media|files|check' >&2
    exit 2
    ;;
esac
