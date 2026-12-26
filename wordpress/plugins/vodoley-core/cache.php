<?php
/** Cache policy for requests served by WordPress. See CACHE.md for edge exclusions. */
defined('ABSPATH') || exit;

function vdc_no_page_cache(): void {
    if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
    if (!headers_sent()) {
        nocache_headers();
        // WordPress 6.6 and 6.7 omit these two directives for guests.
        header('Cache-Control: no-cache, must-revalidate, max-age=0, no-store, private');
    }
}

// Scope exclusions to dynamic views. Plain public articles and guides can be cached.
function vdc_cache_dynamic_path(string $path): bool {
    $path = trim($path, '/');
    return $path === '' || in_array(explode('/', $path, 2)[0], [
        'sessions', 'seasons', 'courses', 'programs', 'photos', 'vdc-file', 'wp-json',
    ], true) || preg_match('~(?:^|/)(?:robots\.txt|[^/]*sitemap[^/]*\.xml)$~i', $path);
}

// File delivery and REST requests can finish before the template is chosen.
add_action('init', static function () {
    if (is_admin()) return;
    if (is_user_logged_in() || !empty($_GET) || !in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'HEAD'], true)
        || (function_exists('vdc_guard_machine_response') && vdc_guard_machine_response($_SERVER['REQUEST_URI'] ?? '', $_GET))) {
        vdc_no_page_cache();
    }
}, -100);
add_action('parse_request', static function ($wp) {
    if (!is_admin() && vdc_cache_dynamic_path($wp->request)) vdc_no_page_cache();
}, -100);
add_action('template_redirect', static function () {
    $id = (int) ($GLOBALS['vdc_route']['id'] ?? get_queried_object_id());
    if (is_preview() || is_404() || is_attachment() || !empty($GLOBALS['vdc_preview_id'])
        || ($id && str_contains((string) get_post_field('post_content', $id), '['))) {
        vdc_no_page_cache();
    }
}, 0);

// Only HTML goes through wp_footer. In particular do not append an exclusion
// comment to album JSON, file streams or the sitemap.
add_action('wp_footer', static function () {
    if (defined('DONOTCACHEPAGE') && DONOTCACHEPAGE && function_exists('wpfc_exclude_current_page')) {
        wpfc_exclude_current_page();
    }
}, PHP_INT_MAX);

// A single record can appear at many URLs, in menu widgets and inside
// shortcodes. Purge page caches once per write request, never the object cache.
function vdc_purge_page_cache(): void {
    if (function_exists('wp_cache_clear_cache') && !empty($GLOBALS['cache_enabled']) && !empty($GLOBALS['cache_path'])) {
        wp_cache_clear_cache(is_multisite() ? get_current_blog_id() : 0);
    }
    if (function_exists('wpfc_clear_all_cache')) wpfc_clear_all_cache(false);
    if (function_exists('w3tc_flush_posts')) w3tc_flush_posts(['only' => 'pagecache']);
    do_action('vdc_page_cache_purged');
}

function vdc_queue_cache_purge(): void {
    if (!has_action('shutdown', 'vdc_purge_page_cache')) {
        add_action('shutdown', 'vdc_purge_page_cache', 1);
    }
}
add_action('transition_post_status', static function ($new, $old, $post) {
    if (($new === 'publish' || $old === 'publish') && in_array($post->post_type, vdc_types(), true)) {
        vdc_queue_cache_purge();
    }
}, 10, 3);
add_action('before_delete_post', static function ($id, $post) {
    if ($post->post_status === 'publish' && in_array($post->post_type, vdc_types(), true)) {
        vdc_queue_cache_purge();
    }
}, 10, 2);
add_action('delete_attachment', 'vdc_queue_cache_purge');
foreach (['added_post_meta', 'updated_post_meta', 'deleted_post_meta'] as $hook) {
    add_action($hook, static function ($metaId, $id, $key) {
        if (in_array($key, ['_vdc_hidden', '_vdc_approved', '_vdc_document'], true)
            || (in_array($key, ['_vdc', '_vdc_widgets', '_wp_page_template', '_thumbnail_id'], true)
                && get_post_status($id) === 'publish' && in_array(get_post_type($id), vdc_types(), true))) {
            vdc_queue_cache_purge();
        }
    }, 10, 3);
}
foreach (['added_option', 'updated_option', 'deleted_option'] as $hook) {
    add_action($hook, static function ($key) {
        if (in_array($key, ['sidebars_widgets', 'vdc_form_shortcodes', 'blog_public'], true)
            || str_starts_with($key, 'widget_')) {
            vdc_queue_cache_purge();
        }
    });
}
add_action('wp_update_nav_menu', 'vdc_queue_cache_purge');
