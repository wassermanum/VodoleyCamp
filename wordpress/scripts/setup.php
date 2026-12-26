<?php
if (PHP_SAPI!=='cli') exit;
define('WP_INSTALLING',true);
require __DIR__.'/bootstrap.php';
require_once ABSPATH.'wp-admin/includes/upgrade.php';
if (!is_blog_installed()) {
    $values=parse_ini_string(stream_get_contents(STDIN),false,INI_SCANNER_RAW);
    $pass=$values['VDC_ADMIN_PASSWORD']??'';
    $email=$values['VDC_ADMIN_EMAIL']??'';
    $user=$values['VDC_ADMIN_USER']??'';
    if (strlen($pass)<16 || !is_email($email) || !$user) throw new Exception('Set VDC_ADMIN_* in wordpress/.env');
    $result=wp_install('Водолей',$user,$email,false,'',$pass,'ru_RU');
    if (is_wp_error($result)) throw new Exception($result->get_error_message());
    wp_set_current_user($result['user_id']);
    // Keep the generic sample widgets from being assigned to the new theme's footer.
    // This block runs only on a brand new install, before any editor can place widgets.
    $inactive = [];
    foreach (wp_get_sidebars_widgets() as $widgets) {
        if (is_array($widgets)) $inactive = array_merge($inactive, $widgets);
    }
    wp_set_sidebars_widgets(['wp_inactive_widgets' => array_unique($inactive)]);
    foreach (get_posts(['post_type'=>['post','page'],'post_status'=>['publish','draft'],'numberposts'=>-1]) as $p) {
        wp_delete_post($p->ID,true);
    }
    update_option('timezone_string','Europe/Moscow');
    update_option('blogdescription','Городские и выездные проекты для детей и подростков');
    update_option('default_comment_status','closed');
    update_option('default_ping_status','closed');
    update_option('permalink_structure','/%postname%/');
    update_option('blog_public','0');
}
wp_installing(false);
update_option('WPLANG','ru_RU');
if (in_array('--setup-only',$argv,true)) exit;
$result=activate_plugin('vodoley-core/vodoley-core.php');
if (is_wp_error($result)) throw new Exception($result->get_error_message());
if (get_stylesheet() !== 'vodoley') switch_theme('vodoley');
flush_rewrite_rules();
echo "WordPress ".get_bloginfo('version').", ".home_url()."\n";
