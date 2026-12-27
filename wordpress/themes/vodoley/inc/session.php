<?php
defined('ABSPATH') || exit;

function vdt_icon(string $name, int $size = 22): void {
    static $icons = [
        'date' => 'M6 3v4m12-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1',
        'age' => 'M2 20v-1a6 6 0 0 1 12 0v1M8 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7Zm8 3a3 3 0 0 1 0 6m1 2q5 0 5 5',
        'cost' => 'M4 5h16v15H5q-2 0-2-2V6q0-2 2-2l12-2M21 10h-5a2.5 2.5 0 0 0 0 5h5ZM16.5 12.5h.1',
        'place' => 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
        'bus' => 'M4 16V6q0-3 3-3h10q3 0 3 3v10q0 3-3 3H7q-3 0-3-3ZM4 7h16M4 13h16M8 16h.1m7.9 0h.1M7 19v2m10-2v2',
    ];
    if (isset($icons[$name])) {
        printf('<svg width="%1$d" height="%1$d" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="%2$s"/></svg>', $size, $icons[$name]);
    }
}

function vdt_season_art(string $design, string $part): void {
    static $dimensions = [
        'scene' => [1280,604], 'air' => [320,252], 'friend' => [320,252], 'sprig' => [320,252],
        'canopy' => [320,252], 'token' => [112,112], 'pack' => [212,210], 'peek' => [220,212],
        'map' => [216,176], 'camera' => [196,164], 'cabin' => [360,308], 'pair' => [286,220],
        'gift' => [236,206], 'letter' => [222,178], 'breeze' => [192,160], 'lamp' => [232,228],
        'pillow' => [120,112], 'mug' => [120,112], 'grove' => [120,112], 'bird' => [172,142],
    ];
    if (!isset(VDT_SEASONS[$design], $dimensions[$part])) {
        return;
    }
    [$width, $height] = $dimensions[$part];
    printf('<img class="season-art season-%s" src="%s" width="%d" height="%d" alt="" aria-hidden="true" %s>',
        esc_attr($part), esc_url(vdt_asset("seasons/$design/$part.webp")), $width, $height,
        $part === 'scene' ? 'fetchpriority="high"' : 'loading="lazy"');
}

function vdt_year(array $session): string {
    return substr($session['startDay'] ?? '', 0, 4) ?: (string) ($session['plannedYear'] ?? '');
}

function vdt_trip_head(array $session, array $program, string $design): void {
    $back = !empty($session['dayCamp']) ? '/sessions#city' : '/sessions#trips';
    if (!$design) {
        vdt_head($session['title'], ($program['themeKey'] ?? '') === 'wizard-school' ? 'snitch' : 'compass',
            $session['period'] . ' · ' . $session['status'], $back, 'Наши проекты');
        return;
    }
    ?>
    <header class="season-head">
        <a class="back" href="<?php echo esc_url(home_url($back)); ?>"><?php vdt_arrow(true); ?> Наши проекты</a>
        <div class="season-title">
            <?php if (!empty($session['startDay']) && isset(VDT_SEASONS[$session['season']])): ?>
                <p class="eyebrow"><?php echo esc_html(VDT_SEASONS[$session['season']] . ' ' . vdt_year($session)); ?></p>
            <?php endif; ?>
            <h1><?php echo esc_html($session['title']); ?></h1>
            <div class="season-date">
                <span><?php vdt_icon('date'); echo esc_html($session['period']); ?></span>
                <span><?php echo esc_html($session['status']); ?></span>
            </div>
        </div>
        <div class="season-landscape" aria-hidden="true">
            <?php vdt_season_art($design, 'scene'); vdt_season_art($design, 'air'); ?>
        </div>
    </header>
    <?php
}

function vdt_trip_place(array $session, ?array $venue): array {
    $snapshot = !empty($session['past']);
    return [
        $snapshot && !empty($session['venueTitle']) ? $session['venueTitle'] : ($venue['title'] ?? $session['venueTitle'] ?? ''),
        $snapshot && !empty($session['venueLocality']) ? $session['venueLocality'] : ($venue['locality'] ?? $session['venueLocality'] ?? ''),
    ];
}

function vdt_passport(array $session, array $program, string $design = ''): void {
    $venue = !empty($session['venue']) ? vdc_get((int) $session['venue']) : null;
    $place = implode(', ', array_filter(vdt_trip_place($session, $venue)));
    ?>
    <div class="travel-sheet">
        <div class="travel-image">
            <?php vdt_program_image($program, true, '(max-width:740px) 100vw, 1100px', true); ?>
        </div>
        <div class="travel-copy">
            <?php vdt_season_art($design, 'canopy'); ?>
            <h2><?php echo !empty($session['dayCamp']) ? 'Дневная смена' : 'Паспорт проекта'; ?></h2>
            <dl class="session-facts">
                <?php
                vdt_facts($session['age'], $session['priceText'], $session['past'] ? vdt_year($session) : '', $design);
                vdt_fact('place', 'Место', $place, $design, (bool) $venue);
                vdt_fact('bus', 'Трансфер', $session['transfer'] ?? '');
                ?>
            </dl>
            <?php vdt_actions($session['booking'], $design); ?>
        </div>
    </div>
    <?php
}

function vdt_included(array $session, string $design = ''): void {
    $rows = array_filter(array_column($session['includedItems'] ?? [], 'text'));
    if (!$rows && !empty($session['included'])) {
        $rows = preg_split('/\R+/u', $session['included'], -1, PREG_SPLIT_NO_EMPTY);
    }
    if (!$rows) {
        return;
    }
    ?>
    <section class="trip-included">
        <h2>Что входит в стоимость
            <?php if ($design): ?>
                <svg class="season-trail" aria-hidden="true" viewBox="0 0 360 56" preserveAspectRatio="none" fill="none">
                    <path d="M2 32C54 4 95 50 146 35S198 -2 179 6C156 16 188 59 241 44S311 9 358 32"
                        stroke="currentColor" stroke-dasharray="4 7" stroke-linecap="round" stroke-width="1.6"
                        vector-effect="non-scaling-stroke"/>
                </svg>
                <?php vdt_season_art($design, 'pack'); ?>
            <?php endif; ?>
        </h2>
        <ul><?php foreach ($rows as $text) { echo '<li>' . esc_html($text) . '</li>'; } ?></ul>
    </section>
    <?php
}

function vdt_activities(array $activities, string $design): void {
    $group = wp_unique_id('activities-');
    $index = 0;
    echo '<h3>Чем займёмся';
    vdt_season_art($design, 'map');
    echo '</h3><ul class="trip-activities">';
    foreach ($activities as $activity) {
        echo '<li>';
        if (!empty($activity['image']) && vdt_file($activity['image'])) {
            vdt_photo_button((int) $activity['image'], $group, $index++);
        }
        echo '<span>' . esc_html($activity['title']) . '</span>';
        if (!empty($activity['description'])) {
            echo vdc_rich_render($activity['description']);
        }
        echo '</li>';
    }
    echo '</ul>';
}

function vdt_program(array $program, array $session = [], string $design = ''): void {
    $images = vdt_images($program['images'] ?? []);
    $activities = array_filter($program['activities'] ?? [], static fn($a) => !empty($a['title']));
    $slides = vdt_images($program['gallery'] ?? []);
    // The short rail reuses this project's images. An empty gallery stays hidden.
    if ($slides && count($slides) < 6) {
        $slides = array_slice(vdt_images(array_merge($slides, array_column($activities, 'image'),
            $images, [$program['cover'] ?? 0])), 0, 6);
    }
    $blocks = [];
    $seen = [];
    foreach (['summary', 'legend', 'activities', 'notes'] as $field) {
        if ($field === 'activities') {
            if ($activities) {
                $blocks[] = ['activities' => $activities];
            }
            continue;
        }
        $text = $program[$field] ?? '';
        if ($field === 'summary' && vdc_rich_text($text) === ($session['edition'] ?? '') && !empty($program['legend'])) {
            continue;
        }
        // Never split an HTML list, link or quote to make room for a photo strip.
        $paragraphs = str_contains($text, '<') ? [$text] : preg_split('/(?:\r?\n){2,}/u', $text, -1, PREG_SPLIT_NO_EMPTY);
        foreach ($paragraphs as $paragraph) {
            $key = preg_replace('/\s+/u', ' ', trim($paragraph));
            if ($key !== '' && !isset($seen[$key])) {
                $blocks[] = ['text' => trim($paragraph)];
                $seen[$key] = true;
            }
        }
    }
    if (!$blocks && !$images && !$slides) {
        return;
    }
    if (!$blocks) {
        $blocks[] = [];
    }

    // Distribute photos between paragraphs without reordering the editor's list.
    $count = count($images);
    $groups = min(count($blocks), (int) ceil($count / 4));
    $last = count($blocks) - (count($blocks) > $groups && $slides ? 2 : 1);
    $rows = [];
    for ($i = 0; $i < $groups; $i++) {
        $after = $groups === 1 ? 0 : (int) round($i * $last / ($groups - 1));
        $start = (int) round($i * $count / $groups);
        $end = (int) round(($i + 1) * $count / $groups);
        $rows[$after] = [$i, array_slice($images, $start, $end - $start, true)];
    }

    $group = wp_unique_id('program-');
    echo '<section class="trip-program" id="program">';
    if (!empty($program['eyebrow'])) {
        echo '<p class="eyebrow">' . esc_html($program['eyebrow']) . '</p>';
    }
    echo '<div class="trip-heading"><h2>' . esc_html(trim($program['legendTitle'] ?? '') ?: 'О программе') . '</h2>';
    vdt_season_art($design, 'sprig');
    echo '</div>';
    foreach ($blocks as $i => $block) {
        if (isset($block['text'])) {
            echo vdc_rich_render($block['text']);
        } elseif (isset($block['activities'])) {
            vdt_activities($block['activities'], $design);
        }
        if (isset($rows[$i])) {
            [$row, $files] = $rows[$i];
            echo '<div class="trip-moments">';
            foreach ($files as $index => $file) {
                vdt_photo_button($file, $group, $index);
            }
            vdt_season_art($design, [0 => 'peek', 1 => 'breeze', 3 => 'token'][$row] ?? '');
            echo '</div>';
        }
    }
    vdt_rail('Фото программы', $slides, $design, 'camera');
    echo '</section>';
}
