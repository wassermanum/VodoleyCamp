<?php
defined('ABSPATH') || exit;

/** Source for the one-time migration and fallback when a location is unassigned. */
function vdt_menu_seed(string $position): array {
    $links = [];
    $settings = function_exists('vdc_global') ? vdc_global('site-settings') : [];
    foreach ($settings['navigation'] ?? [] as $item) {
        if (empty($item['path']) || empty($item['label']) || ($position === 'primary' && !empty($item['footerOnly']))) {
            continue;
        }
        $path = preg_replace('~^/programs/?(?=$|[?#])~', '/sessions', $item['path']);
        $links[] = [str_starts_with($path, '/') ? home_url($path) : $path, $item['label']];
    }
    if (!$links) {
        foreach (['about', 'sessions', 'photos', 'reviews', 'contact'] as $name) {
            if ($position !== 'footer' || $name !== 'reviews') {
                $links[] = [home_url('/' . $name), VDT_SECTIONS[$name]];
            }
        }
    }
    return $links;
}

/** Match one link, giving the most specific path priority over the section. */
function vdt_menu_current(array $urls): array {
    global $wp;
    $path = untrailingslashit(home_url('/' . ($wp->request ?? '')));
    $parent = match (vdt_route()['kind']) {
        'session', 'course', 'season' => 'sessions',
        'album', 'videos' => 'photos',
        'team', 'person', 'venues', 'news', 'article', 'parents', 'info', 'guide' => 'about',
        default => '',
    };
    $section = $parent ? home_url('/' . $parent) : '';
    $current = null;
    $matched = 0;
    foreach ($urls as $key => $url) {
        if (!$url || strpbrk($url, '?#') !== false) continue;
        $url = untrailingslashit(str_starts_with($url, '/') && !str_starts_with($url, '//') ? home_url($url) : $url);
        if ($path === $url) return [$key, 'page'];
        if (strlen($url) > $matched && $url !== untrailingslashit(home_url()) && str_starts_with($path, $url . '/')) {
            $current = $key;
            $matched = strlen($url);
        } elseif ($url === $section && $current === null) {
            $current = $key;
        }
    }
    return [$current, 'location'];
}

/** Keep WP's normal link rendering, plugin filters and native list hierarchy. */
final class VDT_Menu_Walker extends Walker_Nav_Menu {
    private $owner;

    public function start_el(&$output, $data_object, $depth = 0, $args = null, $current_object_id = 0) {
        $this->owner = $data_object;
        parent::start_el($output, $data_object, $depth, $args, $current_object_id);
    }

    public function start_lvl(&$output, $depth = 0, $args = null) {
        $title = wp_strip_all_tags($this->owner->title);
        $toggle = vdt_menu_toggle_only($this->owner);
        $label = $toggle ? '' : ' aria-label="Подменю «' . esc_attr($title) . '»"';
        $output .= '<details class="vdt-sub"><summary' . $label . '>' . ($toggle ? esc_html($title) : '') . '</summary>';
        parent::start_lvl($output, $depth, $args);
        wp_enqueue_script('vodoley-menus');
    }

    public function end_lvl(&$output, $depth = 0, $args = null) {
        parent::end_lvl($output, $depth, $args);
        $output .= '</details>';
    }
}

function vdt_menu_toggle_only($entry): bool {
    return in_array($entry->url, ['', '#'], true) && in_array('menu-item-has-children', $entry->classes, true);
}

add_filter('walker_nav_menu_start_el', static function ($html, $entry, $depth, $args) {
    return $args->walker instanceof VDT_Menu_Walker && vdt_menu_toggle_only($entry) ? '' : $html;
}, 10, 4);

add_filter('wp_nav_menu_objects', static function ($items, $args) {
    if ($args->walker instanceof VDT_Menu_Walker) {
        [$args->vdt_current, $args->vdt_state] = vdt_menu_current(wp_list_pluck($items, 'url', 'ID'));
    }
    return $items;
}, 10, 2);

add_filter('nav_menu_link_attributes', static function ($attrs, $entry, $args) {
    if ($args->walker instanceof VDT_Menu_Walker) {
        $attrs['aria-current'] = $entry->ID === $args->vdt_current ? $args->vdt_state : '';
    }
    return $attrs;
}, 10, 3);

// The same WordPress menu appears twice in the header, so namespace its item IDs.
add_filter('nav_menu_item_id', static function ($id, $entry, $args) {
    return $args->walker instanceof VDT_Menu_Walker && $id ? $args->menu_id . '-' . $id : $id;
}, 10, 3);

function vdt_menu(string $position): void {
    $id = wp_unique_id('vdt-menu-');
    if (has_nav_menu($position)) {
        $html = wp_nav_menu([
            'theme_location'=>$position, 'container'=>false, 'menu_class'=>'vdt-links', 'menu_id'=>$id,
            'walker'=>new VDT_Menu_Walker(), 'fallback_cb'=>false, 'item_spacing'=>'discard', 'echo'=>false,
        ]);
        if ($html) {
            echo $html;
            return;
        }
    }
    $links = vdt_menu_seed($position);
    [$current, $state] = vdt_menu_current(array_column($links, 0));
    echo '<ul class="vdt-links">';
    foreach ($links as $key => [$url, $label]) {
        $attr = $key === $current ? ' aria-current="' . $state . '"' : '';
        echo '<li><a href="' . esc_url($url) . '"' . $attr . '>' . esc_html($label) . '</a></li>';
    }
    echo '</ul>';
}

add_action('wp_enqueue_scripts', static function () {
    $version = wp_get_theme()->get('Version');
    wp_enqueue_style('vodoley-menus', get_theme_file_uri('assets/menus.css'), ['vodoley'], $version);
    wp_register_script('vodoley-menus', get_theme_file_uri('assets/menus.js'), [], $version, true);
}, 15);

// Also flush when a menu is reassigned via the Customizer or removed.
add_action('wp_delete_nav_menu', static function () {
    if (function_exists('vdc_queue_cache_purge')) vdc_queue_cache_purge();
});
add_filter('pre_set_theme_mod_nav_menu_locations', static function ($locations, $old) {
    if ($old !== $locations && function_exists('vdc_queue_cache_purge')) vdc_queue_cache_purge();
    return $locations;
}, 10, 2);
