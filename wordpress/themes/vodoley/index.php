<?php
defined('ABSPATH') || exit;

$route = vdt_route();
$kind = $route['kind'];
$item = $route['id'] && function_exists('vdc_get') ? vdc_get($route['id']) : null;
if (in_array($kind, ['session', 'program', 'course', 'album', 'person', 'article', 'guide'], true) && !$item) {
    $kind = '404';
    status_header(404);
}

$layout = in_array($kind, ['session','course'], true) && function_exists('vdc_active_layout')
    ? vdc_active_layout((int)$item['id']) : null;
get_header();
switch ($layout ? 'custom-layout' : $kind) {
    case 'custom-layout':
        echo '<div class="vdc-layout">'.vdc_layout_html($layout['html'], $item).'</div>';
        if ($layout['js'] !== '') {
            wp_print_inline_script_tag($layout['js'], ['id'=>'vdc-layout-script']);
        }
        break;
    case 'home':
        require __DIR__ . '/parts/home.php';
        break;
    case 'sessions':
    case 'season':
        require __DIR__ . '/parts/catalog.php';
        break;
    case 'program':
        echo '<header class="feature"><div><p class="eyebrow">Предпросмотр программы</p><h1>' . esc_html($item['title']) . '</h1></div><div class="feature-image">';
        vdt_program_image($item, true, '(max-width: 640px) 96vw, 600px', true);
        echo '</div></header>';
        vdt_program($item);
        break;
    case 'session':
        $session = vdc_session($item);
        $program = !empty($session['program']) ? vdc_get((int) $session['program']) : null;
        $template = vdt_session_template();
        require $template ? get_theme_file_path($template) : __DIR__ . '/parts/session.php';
        break;
    case 'course':
        require __DIR__ . '/parts/course.php';
        break;
    case 'photos':
    case 'album':
        require __DIR__ . '/parts/photos.php';
        break;
    case 'person':
    case 'article':
    case 'guide':
        require __DIR__ . '/parts/article.php';
        break;
    case 'team':
    case 'news':
    case 'about':
    case 'parents':
    case 'info':
    case 'contact':
    case 'reviews':
    case 'venues':
    case 'videos':
        require __DIR__ . '/parts/directory.php';
        break;
    case '404':
        vdt_head('Эта страница потерялась', 'compass', 'Возможно, страница ещё готовится к публикации. Посмотрите, какие проекты доступны сейчас.');
        vdt_link('/sessions', 'Наши проекты', true);
        break;
    default:
        if (is_404()) {
            vdt_head('Эта страница потерялась');
            vdt_link('/', 'На главную', true);
        } else {
            while (have_posts()) {
                the_post();
                echo '<article class="reading entry-content">';
                if (is_singular()) {
                    the_title('<h1>', '</h1>');
                    the_content();
                    wp_link_pages();
                } else {
                    the_title('<h2><a href="' . esc_url(get_permalink()) . '">', '</a></h2>');
                    the_excerpt();
                }
                echo '</article>';
            }
            the_posts_navigation();
        }
}
if ($kind === 'session' || $kind === 'course') {
    vdt_project_widgets((int) $item['id']);
    vdt_widget_area('project');
} elseif ($kind === 'sessions' || $kind === 'contact') {
    vdt_widget_area($kind);
}
vdt_widget_area('footer');
get_footer();
