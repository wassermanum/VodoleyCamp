<?php
defined('ABSPATH') || exit;
$groups = $item['groups'] ?? [];
$places = vdc_places($item['remainingPlaces'] ?? null);
$link = $item['url'] ?? '';
$booking = ($item['remainingPlaces'] ?? null) !== 0 && wp_parse_url($link, PHP_URL_SCHEME) === 'https' ? $link : null;
$locations = array_values(array_unique(array_filter(array_map('trim', array_column($groups, 'location')))));
$separate = count(array_unique(array_column($groups, 'ages'))) > 1;
$schedules = [];
foreach ($groups as $group) {
    $schedules[] = implode(' · ', array_filter([
        $group['schedule'] ?? '',
        $separate ? ($group['ages'] ?? '') : '',
        count($locations) > 1 ? ($group['location'] ?? '') : '',
    ]));
}
$intro = implode(' · ', array_filter([$item['period'] ?? '', $places]));
?>
<div class="trip city-project">
    <?php vdt_head(vdt_course_title($item), 'compass', $intro, '/sessions#city', 'Наши проекты'); ?>
    <div class="travel-sheet">
        <?php vdt_rail('Фото проекта', $item['images'] ?? [], '', '', true); ?>
        <div class="travel-copy">
            <h2>Паспорт проекта</h2>
            <dl class="session-facts">
                <?php
                vdt_facts(vdt_course_ages($item) ?: 'Уточняется', trim($item['fee'] ?? '') ?: 'Уточняется');
                vdt_fact('date', 'Расписание', implode("\n", array_filter($schedules)));
                if (count($locations) === 1) {
                    vdt_fact('place', 'Место', $locations[0]);
                }
                ?>
            </dl>
            <?php vdt_actions($booking, '', !empty($item['body'])); ?>
        </div>
    </div>
    <?php if (!empty($item['body'])): ?>
        <section class="trip-program" id="program">
            <div class="trip-heading"><h2>О программе</h2></div>
            <?php vdt_body($item['body']); ?>
        </section>
    <?php endif; ?>
    <?php vdt_project_widgets((int) $item['id']); ?>
    <?php vdt_parents(); ?>
</div>
