<?php
defined('ABSPATH') || exit;

require_once __DIR__ . '/inc/journal.php';
require_once __DIR__ . '/inc/media.php';
require_once __DIR__ . '/inc/projects.php';
require_once __DIR__ . '/inc/session.php';
require_once __DIR__ . '/inc/widgets.php';

add_action('after_setup_theme', function () {
    add_theme_support('title-tag');
    add_theme_support('post-thumbnails');
    add_theme_support('html5', ['gallery', 'caption', 'script', 'style', 'search-form']);
    register_nav_menus(['primary' => 'Основное меню', 'footer' => 'Меню в подвале']);
});

// Discover the Cyrillic heading face before the browser finishes resolving CSS.
add_filter('wp_preload_resources', static function ($resources) {
    if (vdt_route()['kind'] === 'home') {
        foreach (['display-normal-700-cyrillic', 'sans-normal-cyrillic'] as $file) {
            $resources[] = ['href'=>vdt_asset($file.'.woff2'), 'as'=>'font',
                'type'=>'font/woff2', 'crossorigin'=>'anonymous'];
        }
    }
    return $resources;
});

function vdt_route(): array {
    global $vdc_route;
    return (array) $vdc_route + ['kind' => 'native', 'id' => 0];
}

// Only use files declared by the active theme for this post type.
function vdt_session_template(): string {
    $route = vdt_route();
    if ($route['kind'] !== 'session' || !$route['id']) {
        return '';
    }
    if (function_exists('vdc_active_layout') && vdc_active_layout($route['id'])) return '';
    $slug = $GLOBALS['vdc_layout_preview']['template'] ?? get_page_template_slug($route['id']);
    if (!$slug || validate_file($slug) || !isset(wp_get_theme()->get_page_templates(null, 'vdc_session')[$slug])) {
        return '';
    }
    return $slug;
}

add_action('wp_enqueue_scripts', function () {
    $version = wp_get_theme()->get('Version');
    $layers = ['journal-fonts', 'tokens', 'base', 'home', 'inner', 'responsive', 'sections',
        'opening', 'seasons', 'trip', 'viewer'];
    if (vdt_route()['kind'] === 'sessions') {
        $layers[] = 'catalog';
    }
    foreach ($layers as $name) {
        wp_enqueue_style('vodoley-' . $name, get_theme_file_uri("assets/$name.css"), [], $version);
    }
    wp_enqueue_style('vodoley', get_stylesheet_uri(), [], $version);
    $route = vdt_route();
    if (function_exists('vdc_active_layout') && in_array($route['kind'], ['session','course'], true)) {
        $layout = vdc_active_layout((int)$route['id']);
        if (!empty($layout['css'])) wp_add_inline_style('vodoley', $layout['css']);
    }
    foreach (['journal', 'viewer'] as $name) {
        wp_enqueue_script('vodoley-' . $name, get_theme_file_uri("assets/$name.js"), [], $version, true);
    }
    $template = vdt_session_template();
    if ($template) {
        $base = substr($template, 0, -4);
        foreach (['css', 'js'] as $ext) {
            $file = "$base.$ext";
            if (!is_file(get_theme_file_path($file))) {
                continue;
            }
            $stamp = (string) filemtime(get_theme_file_path($file));
            if ($ext === 'css') {
                wp_enqueue_style('vodoley-special', get_theme_file_uri($file), ['vodoley'], $stamp);
            } else {
                wp_enqueue_script('vodoley-special', get_theme_file_uri($file), [], $stamp, true);
            }
        }
    }
});

add_action('wp_head', function () {
    if (!has_site_icon()) {
        echo '<link rel="icon" href="' . esc_url(vdt_asset('rays.svg')) . '">' . "\n";
    }
});
