<?php
/**
 * Plugin Name: Водолей — проекты лагеря
 * Description: Программы, заезды, расписание, фотодневник и публикация материалов.
 * Version: 1.2.0
 * Requires PHP: 8.2
 * Requires at least: 6.6
 */
defined('ABSPATH') || exit;
if (in_array(wp_get_environment_type(), ['local','staging'], true)) {
    add_filter('pre_option_show_avatars', static fn()=>'0');
}

function vdc_types(): array {
    return [
        'programs'=>'vdc_program', 'sessions'=>'vdc_session', 'courses'=>'vdc_course',
        'albums'=>'vdc_album', 'people'=>'vdc_person', 'venues'=>'vdc_venue',
        'reviews'=>'vdc_review', 'videos'=>'vdc_video', 'homepage'=>'vdc_home',
        'site-settings'=>'vdc_settings', 'news'=>'post', 'pages'=>'page',
    ];
}

function vdc_register(): void {
    $labels = [
        'programs'=>['Программы','Программа','book-alt'],
        'sessions'=>['Смены и выезды','Смена','calendar-alt'],
        'courses'=>['Городские занятия','Занятие','clock'],
        'albums'=>['Фотоальбомы','Альбом','format-gallery'],
        'people'=>['Наша команда','Профиль','groups'],
        'venues'=>['Площадки','Площадка','location-alt'],
        'reviews'=>['Отзывы','Отзыв','format-quote'],
        'videos'=>['Видео','Видео','format-video'],
        'homepage'=>['Главная','Главная страница','admin-home'],
        'site-settings'=>['Контакты и меню','Настройки сайта','menu'],
    ];
    foreach (vdc_types() as $key=>$type) {
        if (isset($labels[$key])) {
            [$plural,$one,$icon] = $labels[$key];
            $supports = ['title', 'revisions', 'custom-fields'];
            if (in_array($key, ['sessions','courses','reviews'], true)) $supports[] = 'editor';
            if ($key === 'sessions') $supports[] = 'page-attributes';
            $caps = [];
            if ($key === 'site-settings') {
                foreach (['edit_posts','edit_others_posts','edit_published_posts','publish_posts','create_posts','read_private_posts','edit_private_posts'] as $cap) {
                    $caps[$cap] = 'manage_options';
                }
            }
            foreach (['delete_posts','delete_others_posts','delete_published_posts','delete_private_posts'] as $cap) $caps[$cap] = 'manage_options';
            register_post_type($type, [
                'labels'=>['name'=>$plural,'singular_name'=>$one,'add_new_item'=>'Создать · '.$one,
                    'edit_item'=>'Изменить · '.$one, 'all_items'=>$plural, 'not_found'=>'Пока нет записей'],
                'menu_icon'=>'dashicons-'.$icon, 'supports'=>$supports, 'rewrite'=>false,
                'public'=>false, 'show_ui'=>true, 'show_in_menu'=>true, 'show_in_rest'=>false,
                'publicly_queryable'=>in_array($key, ['sessions','programs','albums','people','courses'], true),
                'query_var'=>false, 'map_meta_cap'=>true, 'capabilities'=>$caps,
            ]);
        }
        register_post_meta($type, '_vdc', ['single'=>true, 'type'=>'object',
            'show_in_rest'=>false, 'revisions_enabled'=>true, 'auth_callback'=>'__return_false']);
    }
}
add_action('init', 'vdc_register', 5);
add_filter('use_block_editor_for_post_type', static function ($enabled,$type) {
    return in_array($type, vdc_types(), true) ? false : $enabled;
}, 10, 2);

require_once __DIR__.'/catalog.php';
require_once __DIR__.'/routes.php';
require_once __DIR__.'/cache.php';
require_once __DIR__.'/media/media.php';
require_once __DIR__.'/admin/admin.php';
require_once __DIR__.'/integrations.php';
require_once __DIR__.'/layout.php';
if (is_admin()) require_once __DIR__.'/admin/layout-editor.php';
if (is_admin()) require_once __DIR__.'/admin/compatibility.php';

// Keep a recovery account when roles are edited through the dashboard or REST.
add_filter('map_meta_cap', static function ($caps, $cap, $actor, $args) {
    if (is_multisite() || !in_array($cap, ['delete_user','remove_user','promote_user'], true) || empty($args[0])) {
        return $caps;
    }
    $target = get_userdata((int)$args[0]);
    if ($target && in_array('administrator', $target->roles, true) &&
        !get_users(['role'=>'administrator','exclude'=>[$target->ID],'number'=>1,'fields'=>'ID'])) {
        return ['do_not_allow'];
    }
    return $caps;
}, 10, 4);

register_activation_hook(__FILE__, static function () {
    vdc_register();
    flush_rewrite_rules(false);
});

function vdc_linked_records(int $id): bool {
    $links = match (get_post_type($id)) {
        'vdc_program'=>['vdc_session'=>'program','vdc_album'=>'program','vdc_review'=>'program','post'=>'program','vdc_video'=>'program'],
        'vdc_venue'=>['vdc_session'=>'venue'],
        'vdc_session'=>['vdc_album'=>'session'],
        'vdc_person'=>['vdc_session'=>'team'],
        default=>[],
    };
    if (!$links) return false;
    $posts = get_posts(['post_type'=>array_keys($links),'numberposts'=>-1,'post_status'=>['publish','future','pending','private','draft']]);
    foreach ($posts as $post) {
        $key = $links[$post->post_type];
        $field = vdc_fields($post->ID)[$key] ?? null;
        if ($key === 'team') {
            if (in_array($id, array_map('intval',array_column((array)$field,'person')),true)) return true;
        } elseif ((int)$field === $id) return true;
    }
    return false;
}
foreach (['pre_trash_post','pre_delete_post'] as $hook) {
    add_filter($hook, static function ($decision, $post) {
        if (!vdc_linked_records($post->ID)) return $decision;
        if (is_admin() && !wp_doing_ajax()) {
            wp_die('Эта запись используется в других материалах. Сначала измените связи с ней.', '', ['back_link'=>true, 'response'=>409]);
        }
        return false;
    },10,2);
}
