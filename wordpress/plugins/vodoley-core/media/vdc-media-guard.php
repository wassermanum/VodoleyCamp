<?php
/**
 * Plugin Name: Водолей — защита медиатеки
 * Description: Установите этот файл отдельно в wp-content/mu-plugins/.
 */
defined('ABSPATH') || exit;

// Keep this independent of the regular plugin. If its files or private storage
// disappear, WordPress must not resume writing new files into public uploads.
function vdc_guard_ready(): bool {
    return function_exists('vdc_media_root') && vdc_media_root() !== '';
}

add_filter('upload_dir', static function ($uploads) {
    if (!vdc_guard_ready() || $uploads['basedir'] !== vdc_media_root()) {
        $uploads['error'] = 'Закрытое хранилище недоступно. Проверьте плагин «Водолей» и VDC_PRIVATE_DIR.';
    }
    return $uploads;
}, PHP_INT_MAX);

add_filter('rest_pre_dispatch', static function ($result, $server, $request) {
    if (!vdc_guard_ready() && preg_match('~^/wp/v2/media(?:/|$)~i', $request->get_route())) {
        return new WP_Error('rest_not_found', 'Материал не найден.', ['status' => 404]);
    }
    return $result;
}, 10, 3);

add_action('template_redirect', static function () {
    if (!vdc_guard_ready() && (is_attachment() || str_contains($_SERVER['REQUEST_URI'] ?? '', '/vdc-file/'))) {
        nocache_headers();
        status_header(404);
        exit;
    }
}, -100);
