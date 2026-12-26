<?php
defined('ABSPATH') || exit;

function vdt_widget_areas(): array {
    return [
        'home' => ['Главная', 'После ближайших проектов, перед новостями.'],
        'sessions' => ['Каталог проектов', 'После списка городских и выездных проектов.'],
        'project' => ['Смены и занятия', 'В конце каждой страницы смены или городского проекта. Для одной смены используйте настройки в её карточке.'],
        'contact' => ['Контакты', 'После адресов и телефонов. Подходит для формы обратной связи.'],
        'footer' => ['Перед подвалом', 'На всех страницах сайта перед нижним меню.'],
    ];
}

add_action('widgets_init', static function () {
    foreach (vdt_widget_areas() as $key => [$title, $description]) {
        register_sidebar([
            'id' => 'vodoley-'.$key,
            'name' => $title,
            'description' => $description,
            'before_widget' => '<div id="%1$s" class="vdt-widget %2$s">',
            'after_widget' => '</div>',
            'before_title' => '<h2 class="vdt-widget-title">',
            'after_title' => '</h2>',
        ]);
    }
});

// A site-wide widget or a contact form can contain a nonce or other live content.
// The home, catalog and project pages are already excluded by the core plugin.
add_action('template_redirect', static function () {
    if (function_exists('vdc_no_page_cache') && (is_active_sidebar('vodoley-footer')
        || (vdt_route()['kind'] === 'contact' && is_active_sidebar('vodoley-contact')))) {
        vdc_no_page_cache();
    }
});

function vdt_widget_area(string $area): void {
    $id = 'vodoley-'.$area;
    if (!is_active_sidebar($id)) return;
    ob_start();
    dynamic_sidebar($id);
    $html = ob_get_clean();
    if (function_exists('vdc_media_filter_html')) $html = vdc_media_filter_html($html);
    if (trim($html) === '') return;
    printf('<aside class="vdt-widgets vdt-widgets-%s" aria-label="%s">%s</aside>',
        esc_attr($area), esc_attr(vdt_widget_areas()[$area][0]), $html);
}

// Custom templates can place the project's own form earlier in the layout.
function vdt_project_widgets(int $id): void {
    static $shown = [];
    if (isset($shown[$id]) || !function_exists('vdc_project_widgets')) return;
    $shown[$id] = true;
    vdc_project_widgets($id);
}
