<?php
/** Populate unassigned or empty locations without modifying any existing menu. */
if (PHP_SAPI !== 'cli') exit;
if (count($argv) !== 2 || !in_array($argv[1], ['--plan','--apply'], true)) {
    throw new InvalidArgumentException('Use --plan or --apply.');
}
$apply = $argv[1] === '--apply';
$parts = parse_url(getenv('VDC_URL') ?: '');
if (empty($parts['host'])) throw new RuntimeException('Set VDC_URL.');
$_SERVER['HTTP_HOST'] = $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');
$_SERVER['SERVER_NAME'] = $parts['host'];
$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['REQUEST_URI'] = '/';
$_SERVER['SERVER_PORT'] = $parts['port'] ?? ($parts['scheme'] === 'https' ? 443 : 80);
if ($parts['scheme'] === 'https') $_SERVER['HTTPS'] = 'on';
require '/var/www/html/wp-load.php';
if (get_stylesheet() !== 'vodoley' || !function_exists('vdt_menu_seed') || !function_exists('vdc_global')) {
    throw new RuntimeException('Activate the Vodoley theme and core plugin first.');
}

$before = get_nav_menu_locations();
$locations = $before;
$created = [];
echo home_url() . ' ' . $argv[1] . "\n";
try {
    foreach (['primary','footer'] as $location) {
        if (!empty($before[$location]) && wp_get_nav_menu_items($before[$location])) {
            echo "$location: keeping menu #" . $before[$location] . "\n";
            continue;
        }
        if (!empty($before[$location])) {
            echo "$location: leaving empty menu #" . $before[$location] . " intact and assigning a new one\n";
        }
        $links = vdt_menu_seed($location);
        $label = get_registered_nav_menus()[$location];
        $name = $label;
        for ($i = 2; wp_get_nav_menu_object($name); $i++) {
            $name = "$label ($i)";
        }
        echo "$location: $name, " . count($links) . " links\n";
        foreach ($links as [$url, $title]) echo "  $title -> $url\n";
        if (!$apply) continue;

        $menu = wp_create_nav_menu($name);
        if (is_wp_error($menu)) throw new RuntimeException($menu->get_error_message());
        $created[] = $menu;
        foreach ($links as $i => [$url, $title]) {
            $item = wp_update_nav_menu_item($menu, 0, wp_slash([
                'menu-item-status'=>'publish', 'menu-item-position'=>$i + 1,
                'menu-item-type'=>'custom', 'menu-item-title'=>$title, 'menu-item-url'=>$url,
            ]));
            if (is_wp_error($item)) throw new RuntimeException($item->get_error_message());
            if (!$item) throw new RuntimeException("Failed to add link $title");
        }
        $saved = wp_get_nav_menu_items($menu);
        if (!$saved || count($saved) !== count($links)) throw new RuntimeException("Incomplete $location menu");
        foreach ($saved as $i => $item) {
            if ([$item->url, $item->title] !== $links[$i]) throw new RuntimeException("Check $location link #$i");
        }
        $locations[$location] = $menu;
    }
    if ($created) {
        if ($before !== get_nav_menu_locations()) throw new RuntimeException('Menu assignments changed.');
        foreach (array_keys($locations) as $location) {
            if (!empty($before[$location]) && $locations[$location] !== $before[$location]
                && wp_get_nav_menu_items($before[$location])) {
                throw new RuntimeException('Previously empty menu has been filled in.');
            }
        }
        set_theme_mod('nav_menu_locations', $locations);
        if (get_nav_menu_locations() !== $locations) throw new RuntimeException('Could not assign menus.');
        echo "Locations saved.\n";
    }
} catch (Throwable $e) {
    foreach ($created as $id) wp_delete_nav_menu($id);
    throw $e;
}
