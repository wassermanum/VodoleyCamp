<?php
defined('ABSPATH') || exit;

function vdt_program_image(?array $program, bool $priority, string $sizes, bool $expandable = false): void {
    $id = (int) ($program['cover'] ?? 0);
    if (!vdt_file($id)) {
        vdt_art(($program['themeKey'] ?? '') === 'wizard-school' ? 'owl-study' : 'lake', '', '', $priority);
    } elseif ($expandable) {
        vdt_photo_button($id, '', 0, 'vdc-card', $priority, '', $sizes);
    } else {
        vdt_photo($id, 'vdc-card', $priority, $sizes);
    }
}

function vdt_course_title(array $course): string {
    return trim(preg_replace('/\s*\(от \d+ до \d+ лет\)\s*$/iu', '', $course['title'])) ?: $course['title'];
}

function vdt_course_ages(array $course): string {
    if (preg_match('/\(от (\d+) до (\d+) лет\)/iu', $course['title'], $ages)) {
        return $ages[1] === $ages[2] ? $ages[1] . ' ' . vdc_plural((int) $ages[1], ['год', 'года', 'лет'])
            : $ages[1] . '–' . $ages[2] . ' лет';
    }
    $labels = [];
    foreach ($course['groups'] ?? [] as $group) {
        if (trim($group['ages'] ?? '') !== '') {
            $labels[] = preg_replace('/(\d)\s*-\s*(\d)/u', '$1–$2', trim($group['ages']));
        }
    }
    return implode(', ', array_unique($labels));
}

function vdt_cards(array $rows, array $courses = [], bool $catalog = false, bool $priority = false): void {
    $sizes = $catalog ? '(max-width:700px) 96vw, 360px' : '(max-width:540px) 96vw, 240px';
    $cards = [];
    foreach ($rows as $item) {
        $program = !empty($item['program']) ? vdc_get((int) $item['program']) : null;
        $venue = $catalog && empty($item['past']) && !empty($item['venue']) ? vdc_get((int) $item['venue']) : null;
        $cards[] = [
            'link' => vdc_url($item),
            'title' => $item['title'],
            'period' => $item['period'],
            'status' => $item['status'],
            'details' => array_filter([isset($item['minAge']) ? $item['age'] : '', isset($item['price']) ? $item['priceText'] : '']),
            'venue' => $catalog ? ($venue['title'] ?? $item['venueTitle'] ?? '') : '',
            'program' => $program,
        ];
    }
    foreach (array_values($courses) as $i => $item) {
        $details = array_filter([vdt_course_ages($item), $item['fee'] ?? '']);
        $cards[] = [
            'link' => vdc_url($item),
            'title' => vdt_course_title($item),
            'period' => trim($item['period'] ?? '') ?: 'Анонс',
            'status' => !$details && !isset($item['remainingPlaces']) ? 'Условия участия уточняются' : vdc_places($item['remainingPlaces'] ?? null),
            'details' => $details,
            'image' => vdt_images($item['images'] ?? [])[0] ?? 0,
            'art' => $i % 2 ? 'plane' : 'compass',
        ];
    }
    ?>
    <ul class="arrivals<?php echo $catalog ? ' session-grid' : ''; ?>">
        <?php foreach ($cards as $i => $card): $high = $priority && !$i; ?>
            <li><a href="<?php echo esc_url($card['link']); ?>">
                <div class="card-art" aria-hidden="true">
                    <?php if (!empty($card['image'])) {
                        vdt_photo($card['image'], 'vdc-card', $high, $sizes);
                    } elseif (isset($card['art'])) {
                        vdt_art($card['art'], 'project-sketch', '', $high);
                    } else {
                        vdt_program_image($card['program'], $high, $sizes);
                    } ?>
                </div>
                <div class="arrival-copy">
                    <span class="period"><?php vdt_icon('date', 18); ?><?php echo esc_html($card['period']); ?></span>
                    <h3><?php echo esc_html($card['title']); ?></h3>
                    <?php if (!empty($card['venue'])): ?><small><?php echo esc_html($card['venue']); ?></small><?php endif; ?>
                    <?php if ($card['details']): ?><span><?php echo esc_html(implode(' · ', $card['details'])); ?></span><?php endif; ?>
                    <small><?php echo esc_html($card['status']); ?></small>
                </div>
                <?php vdt_arrow(); ?>
            </a></li>
        <?php endforeach; ?>
    </ul>
    <?php
}

function vdt_schedule(array $items): void {
    echo '<ul class="schedule">';
    foreach ($items as $item) {
        $where = implode(', ', array_filter([$item['venueTitle'] ?? '', $item['venueLocality'] ?? '']));
        ?>
        <li>
            <a href="<?php echo esc_url(vdc_url($item)); ?>">
                <span><span class="session-name"><?php echo esc_html($item['title']); ?></span>
                    <?php echo esc_html($item['period']); ?>
                    <?php if ($where): ?><small><?php echo esc_html($where); ?></small><?php endif; ?>
                </span>
                <span><?php echo esc_html($item['age']); ?>
                    <small<?php echo $item['booking'] ? ' class="enrolling"' : ''; ?>><?php echo esc_html($item['status']); ?></small>
                </span>
                <strong><?php echo esc_html($item['priceText']); ?> <span aria-hidden="true">↗</span></strong>
            </a>
        </li>
        <?php
    }
    echo '</ul>';
}

function vdt_fact(string $icon, string $title, string $text, string $design = '', bool $link = false): void {
    if ($text === '') {
        return;
    }
    ?>
    <div><dt><?php vdt_icon($icon); echo esc_html($title); ?></dt>
        <dd><?php
            if ($icon === 'bus') {
                echo vdc_rich_render($text, false);
            } else {
                echo $link ? '<a href="#venue">' . esc_html($text) . '</a>' : esc_html($text);
            }
            if ($icon === 'cost') {
                vdt_season_art($design, 'token');
            }
        ?></dd>
    </div>
    <?php
}

function vdt_facts(string $age, string $cost, string $past = '', string $design = ''): void {
    vdt_fact('age', 'Возраст', $age === 'Возраст уточняется' ? 'Уточняется' : $age);
    vdt_fact('cost', $past ? "Стоимость в $past году" : 'Стоимость',
        $cost === 'Стоимость уточняется' ? 'Уточняется' : $cost, $design);
}

function vdt_actions(?string $booking, string $design = '', bool $hasProgram = true): void {
    echo '<div class="session-actions">';
    if ($booking) {
        echo '<a class="action" href="' . esc_url($booking, ['https']) . '">Записаться</a>';
    } elseif ($hasProgram) {
        echo '<a href="#program">О программе</a>';
    }
    echo '<a' . ($booking ? '' : ' class="action"') . ' href="' . esc_url(home_url('/contact')) . '">Задать вопрос';
    vdt_season_art($design, 'friend');
    echo '</a></div>';
}

function vdt_parents(string $design = '', bool $lamp = false): void {
    echo '<section class="session-parents">';
    vdt_season_art($design, 'letter');
    echo '<h2>Родителям';
    if ($lamp) {
        vdt_season_art($design, 'lamp');
    }
    echo '</h2>';
    vdt_subnav(['info', 'contact'], 'Информация для родителей');
    echo '</section>';
}
