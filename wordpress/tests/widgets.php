<?php
/** Test the classic theme's native WordPress areas without persisting demo settings. */
require '/opt/vodoley/bootstrap.php';
if (!get_option('vdc_demo') || get_stylesheet() !== 'vodoley') throw new RuntimeException('Run on the local demo.');
function area_check(bool $ok, string $test): void {
    if (!$ok) throw new RuntimeException('Widget areas: '.$test);
}
$keys = ['home', 'sessions', 'project', 'contact', 'footer'];
foreach ($keys as $key) {
    area_check(isset($wp_registered_sidebars['vodoley-'.$key]), 'missing '.$key);
}
$areas = [];
add_filter('sidebars_widgets', static function () use (&$areas) { return $areas; });
wp_register_sidebar_widget('vdc-widget-test', 'Local form', static function ($args) {
    echo $args['before_widget'].'<form><input type="email" name="test"></form>'.$args['after_widget'];
});
ob_start();
vdt_widget_area('home');
area_check(ob_get_clean() === '', 'empty area changed the page');
$areas['vodoley-contact'] = ['vdc-widget-test'];
ob_start();
vdt_widget_area('home');
vdt_widget_area('contact');
$markup = ob_get_clean();
area_check(substr_count($markup, '<form>') === 1 && str_contains($markup, 'vdt-widgets-contact')
    && !str_contains($markup, 'vdt-widgets-home'), 'form output or page isolation');
echo "Native widget areas, empty layout and form output OK.\n";
