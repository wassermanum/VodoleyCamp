#!/usr/bin/env bash
# Run from any directory. The two sites have independent databases and file volumes.
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${1:-demo}" in
  demo) project=vodoley-wp; port=9080 ;;
  content) project=vodoley-content; port=9081 ;;
  empty) project=vodoley-empty; port=9082 ;;
  *) echo "Use demo, content or empty" >&2; exit 2 ;;
esac
envfile=wordpress/.env
if [[ ! -f $envfile ]]; then
  (
    umask 077
    set -o noclobber
    sed -e 's/\r$//' -e "s/^VDC_DB_PASSWORD=$/VDC_DB_PASSWORD=$(openssl rand -hex 24)/" \
        -e "s/^VDC_ADMIN_PASSWORD=$/VDC_ADMIN_PASSWORD=$(openssl rand -hex 24)/" \
        wordpress/.env.example > "$envfile"
  )
fi
export VDC_PORT="${VDC_PORT:-$port}"
export VDC_URL="http://127.0.0.1:$VDC_PORT"
compose=(docker compose --env-file "$envfile" -p "$project" -f compose.wordpress.yaml)
"${compose[@]}" up -d --wait
web() { "${compose[@]}" exec -T web "$@"; }
php_script() { "${compose[@]}" exec -T -u www-data web php "/opt/vodoley/$1" "${@:2}"; }
web chown www-data:www-data /var/vodoley-private
if ! web test -e wp-content/languages/ru_RU.mo; then
  languages="${VDC_LANG_DIR:-temp/wp-port/wordpress/wp-content/languages}"
  if [[ -d $languages ]]; then
    web mkdir -p wp-content/languages
    "${compose[@]}" cp "$languages/." web:/var/www/html/wp-content/languages/
    web chown -R www-data:www-data wp-content/languages
  else
    echo "Russian language files optional. Set VDC_LANG_DIR to the official wp-content/languages directory."
  fi
fi
php_script setup.php < "$envfile"
if [[ $project = vodoley-wp ]]; then
  web mkdir -p /tmp/vdc-demo
  "${compose[@]}" cp site/scripts/trial-photos/. web:/tmp/vdc-demo/
  php_script demo.php --demo
fi
echo "$VDC_URL/wp-admin/  (wordpress/.env)"
