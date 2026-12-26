<?php
/**
 * Template Name: Экспедиция
 * Template Post Type: vdc_session
 *
 * Подключается из index.php. Каждая смена может выбрать свой набор PHP, CSS и JS.
 * Актуальные условия и ссылку на запись всегда получаем из vdc_session().
 */
defined('ABSPATH') || exit;
if (!isset($session)) {
    require dirname(__DIR__) . '/index.php';
    return;
}
$design = '';
$program ??= [];
$venue = !empty($session['venue']) ? vdc_get((int) $session['venue']) : null;
$place = implode(', ', array_filter(vdt_trip_place($session, $venue)));
?>
<div class="trip expedition" data-template="expedition">
    <a class="back" href="<?php echo esc_url(home_url(!empty($session['dayCamp']) ? '/sessions#city' : '/sessions#trips')); ?>">
        <?php vdt_arrow(true); ?> Наши проекты
    </a>
    <header class="expedition-cover">
        <div class="expedition-picture">
            <?php vdt_program_image($program, true, '(max-width: 760px) 100vw, 690px', true); ?>
        </div>
        <div class="expedition-title">
            <p class="eyebrow"><?php echo esc_html($session['period']); ?></p>
            <h1><?php echo esc_html($session['title']); ?></h1>
            <p class="expedition-status"><?php echo esc_html($session['status']); ?></p>
            <?php vdt_actions($session['booking']); ?>
        </div>
    </header>
    <dl class="session-facts expedition-facts">
        <?php
        vdt_facts($session['age'], $session['priceText'], $session['past'] ? vdt_year($session) : '');
        vdt_fact('place', 'Место', $place, '', (bool) $venue);
        vdt_fact('bus', 'Трансфер', $session['transfer'] ?? '');
        ?>
    </dl>
    <nav class="expedition-index" aria-label="Разделы смены" hidden></nav>
    <?php
    vdt_body($session['body'] ?? '');
    vdt_project_widgets((int) $session['id']);
    vdt_program($program, $session);
    vdt_included($session);
    require dirname(__DIR__) . '/parts/session-extra.php';
    ?>
</div>
