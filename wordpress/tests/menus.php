<?php
/** Test the classic theme with a temporary menu, without changing real locations. */
require '/opt/vodoley/bootstrap.php';
if (get_stylesheet() !== 'vodoley' || !get_option('vdc_demo') || get_option('blog_public')) {
    throw new RuntimeException('Run on the local demo.');
}

function menu_check(bool $ok, string $test): void {
    if (!$ok) throw new RuntimeException('Menu test failed: ' . $test);
}

function menu_render(string $position): string {
    ob_start();
    vdt_menu($position);
    return ob_get_clean();
}

$original = get_nav_menu_locations();
$menu = wp_create_nav_menu('test-' . wp_generate_uuid4());
menu_check(!is_wp_error($menu) && $menu, 'create temporary menu');
$assign = static fn() => ['primary'=>$menu];
$add = static function (string $title, string $url, int $parent = 0, bool $blank = false) use ($menu): int {
    $item = wp_update_nav_menu_item($menu, 0, [
        'menu-item-status'=>'publish', 'menu-item-type'=>'custom', 'menu-item-title'=>$title,
        'menu-item-url'=>$url, 'menu-item-parent-id'=>$parent, 'menu-item-target'=>$blank ? '_blank' : '',
    ]);
    menu_check(!is_wp_error($item) && $item, 'insert item');
    return $item;
};
try {
    add_filter('theme_mod_nav_menu_locations', $assign);
    menu_check(substr_count(menu_render('primary'), '<a ') === count(vdt_menu_seed('primary')), 'empty assigned menu fallback');
    $about = $add('О нас', home_url('/about'));
    $group = $add('Справочная информация', '#', $about);
    $add('Базы отдыха', '/venues', $group);
    $add('Новости', home_url('/news/'), $about);
    $add('Внешняя страница', 'https://example.invalid/contacts', 0, true);
    $add('Наши проекты', home_url('/sessions'));
    $GLOBALS['wp']->request = 'venues';
    $GLOBALS['vdc_route'] = ['kind'=>'venues'];
    $desktop = menu_render('primary');
    $mobile = menu_render('primary');
    foreach ([$desktop,$mobile] as $html) {
        menu_check(substr_count($html, '<details class="vdt-sub">') === 2, 'two levels of disclosures');
        menu_check(str_contains($html, '<summary>Справочная информация</summary>') && !str_contains($html, 'href="#"'), 'label without fake link');
        menu_check(str_contains($html, 'href="' . home_url('/about') . '"') && str_contains($html, 'aria-label="Подменю «О нас»"'), 'clickable parent and toggle');
        menu_check(str_contains($html, 'target="_blank"') && str_contains($html, 'https://example.invalid/contacts'), 'link attributes');
        menu_check(substr_count($html, 'aria-current=') === 1 && str_contains($html, 'aria-current="page">Базы отдыха'), 'current nested item');
    }
    preg_match_all('~ id="([^"]+)"~', $desktop . $mobile, $ids);
    menu_check(count($ids[1]) === count(array_unique($ids[1])), 'duplicate IDs');
    $GLOBALS['wp']->request = 'news/article';
    $GLOBALS['vdc_route'] = ['kind'=>'article'];
    menu_check(str_contains(menu_render('primary'), 'aria-current="location">Новости'), 'closest section wins');
    $GLOBALS['wp']->request = 'courses/one';
    $GLOBALS['vdc_route'] = ['kind'=>'course'];
    menu_check(str_contains(menu_render('primary'), 'aria-current="location">Наши проекты'), 'project section');
    menu_check(str_contains(menu_render('footer'), 'aria-current="location">Наши проекты'), 'unassigned location fallback');
    echo "Native menus, nested links, current labels, unique IDs and fallback OK.\n";
} finally {
    remove_filter('theme_mod_nav_menu_locations', $assign);
    wp_delete_nav_menu($menu);
    menu_check(get_nav_menu_locations() === $original, 'menu assignments changed');
}
