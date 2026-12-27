#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
compose=(docker compose --env-file wordpress/.env -p vodoley-wp -f compose.wordpress.yaml)
web() { "${compose[@]}" exec -T -u www-data web "$@"; }
web find wp-content/plugins/vodoley-core wp-content/themes/vodoley /opt/vodoley /opt/checks -name '*.php' -exec php -l '{}' +
web php /opt/checks/catalog.php
web php /opt/checks/editor.php
web php /opt/checks/rich.php
web php /opt/checks/menus.php
web php /opt/checks/layout.php
web php /opt/checks/widgets.php
web php /opt/checks/integrations.php
web php /opt/checks/seo.php
web php /opt/checks/cache.php
web php wp-content/plugins/vodoley-core/media/tests/access.php
