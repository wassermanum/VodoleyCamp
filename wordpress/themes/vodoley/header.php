<?php defined('ABSPATH') || exit; ?>
<!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo('charset'); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?> data-theme="journal">
<?php wp_body_open(); ?>
<a class="skip" href="#content">Перейти к содержанию</a>
<header class="mast">
    <div class="wrap mast-inner">
        <?php vdt_brand(true); ?>
        <nav class="main-links" aria-label="Основное меню"><?php vdt_menu('primary'); ?></nav>
        <details class="compact-menu">
            <summary>Меню
                <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
            </summary>
            <nav aria-label="Основное меню"><?php vdt_menu('primary'); ?></nav>
        </details>
        <?php if (function_exists('vdc_projects')): ?>
            <a class="nav-cta" href="<?php echo esc_url(home_url('/sessions#filter')); ?>">Подобрать смену <?php vdt_arrow(); ?></a>
        <?php endif; ?>
    </div>
</header>
<?php if (get_option('vdc_demo') && wp_get_environment_type() === 'local'): ?>
    <aside class="trial-note">Демонстрационная версия. Даты, стоимость, отзывы и фотографии приведены для примера.</aside>
<?php endif; ?>
<?php if (is_preview() && is_user_logged_in()): ?>
    <aside class="trial-note">Предпросмотр. Изменения ещё не опубликованы.</aside>
<?php endif; ?>
<main id="content" class="wrap" tabindex="-1">
