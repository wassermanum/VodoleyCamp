<?php
defined('ABSPATH') || exit;
$venue = !empty($session['venue']) ? vdc_get((int) $session['venue']) : null;
[$venueTitle, $locality] = vdt_trip_place($session, $venue);
$roster = [];
foreach ($session['team'] ?? [] as $assignment) {
    $person = !empty($assignment['person']) ? vdc_get((int) $assignment['person']) : null;
    if ($person) {
        $roster[] = [$person, $assignment['role'] ?? ''];
    }
}
$offers = array_filter(array_column($session['loyaltyOffers'] ?? [], 'text'));
$schedule = preg_split('/\R+/u', trim($session['schedule'] ?? ''), -1, PREG_SPLIT_NO_EMPTY);
$questions = array_filter($session['questions'] ?? [], static fn($row) => !empty($row['question']) && !empty($row['answer']));
$related = array_filter(vdc_all('albums'), static function ($album) use ($session) {
    return !empty($album['session'])
        ? (int) $album['session'] === (int) $session['id']
        : !empty($album['program']) && (int) $album['program'] === (int) ($session['program'] ?? 0);
});
?>
<?php if ($venue || $venueTitle || $locality || !empty($session['meals']) || !empty($session['accommodation'])): ?>
    <section class="trip-venue" id="venue">
        <p class="eyebrow">Место проведения</p>
        <h2><?php echo esc_html($venueTitle ?: 'Размещение'); ?></h2>
        <?php if ($locality): ?><p><?php echo esc_html($locality); ?></p><?php endif; ?>
        <?php vdt_venue($venue, $design, $session); ?>
    </section>
<?php endif; ?>
<?php if ($roster): ?>
    <section class="trip-team" id="team">
        <h2>Команда проекта<?php vdt_season_art($design, 'pair'); ?></h2>
        <ul>
            <?php foreach ($roster as [$person, $role]): ?>
                <li>
                    <?php if (!empty($person['slug'])): ?><a href="<?php echo esc_url(vdc_url($person)); ?>"><?php endif; ?>
                    <?php vdt_photo((int) ($person['portrait'] ?? 0), 'vdc-card', false, '(max-width:640px) 42vw, 220px'); ?>
                    <span><?php echo esc_html($person['name'] ?? $person['title']); ?></span>
                    <small><?php echo esc_html($role); ?></small>
                    <?php if (!empty($person['slug'])): ?></a><?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
        <a href="<?php echo esc_url(home_url('/team')); ?>">Наша команда<?php vdt_season_art($design, 'bird'); ?></a>
    </section>
<?php endif; ?>
<?php if (!empty($session['loyalty']) && ($offers || !empty($session['discounts']))): ?>
    <section class="trip-loyalty" id="loyalty">
        <?php vdt_season_art($design, 'gift'); ?>
        <h2>Программа лояльности</h2>
        <?php if ($session['past']): ?><p>Условия на момент проведения проекта</p><?php endif; ?>
        <?php if ($offers): ?>
            <ul><?php foreach ($offers as $offer) { echo '<li>' . esc_html($offer) . '</li>'; } ?></ul>
        <?php endif; ?>
        <?php if (!empty($session['discounts'])): ?><p><?php echo esc_html($session['discounts']); ?></p><?php endif; ?>
        <?php if (!empty($session['discountUntil'])): ?>
            <small>Срок действия до <time datetime="<?php echo esc_attr($session['discountUntil']); ?>"><?php
                echo esc_html(implode('.', array_reverse(explode('-', $session['discountUntil']))));
            ?></time> включительно</small>
        <?php endif; ?>
    </section>
<?php endif; ?>
<?php if ($schedule): ?>
    <section id="schedule">
        <h2 class="trip-day-heading">Распорядок дня<?php vdt_season_art($design, 'lamp'); ?></h2>
        <ol class="trip-timetable">
            <?php foreach ($schedule as $line): ?>
                <li><?php if (preg_match('/^(\d{1,2}[:.]\d{2}(?:\s*[-–—]\s*\d{1,2}[:.]\d{2})?)\s+(.+)/u', trim($line), $match)) {
                    echo '<strong>' . esc_html($match[1]) . '</strong><span>' . esc_html($match[2]) . '</span>';
                } else {
                    echo esc_html($line);
                } ?></li>
            <?php endforeach; ?>
        </ol>
    </section>
<?php endif; ?>
<?php if (!empty($session['preparation'])): ?>
    <section class="reading" id="preparation">
        <h2>Как подготовиться<?php vdt_season_art($design, 'token'); ?></h2>
        <p><?php echo esc_html($session['preparation']); ?></p>
    </section>
<?php endif; ?>
<?php if ($questions): ?>
    <section id="questions">
        <h2>Частые вопросы<?php vdt_season_art($design, 'air'); ?></h2>
        <?php foreach ($questions as $row): ?>
            <details><summary><?php echo esc_html($row['question']); ?></summary><p><?php echo esc_html($row['answer']); ?></p></details>
        <?php endforeach; ?>
    </section>
<?php endif; ?>
<?php if ($related): ?>
    <section id="diary">
        <h2 class="trip-diary-heading">Фотодневник<?php vdt_season_art($design, !empty($program['gallery']) ? 'breeze' : 'camera'); ?></h2>
        <?php vdt_albums(array_slice($related, 0, 24)); ?>
        <?php if (count($related) > 24): ?>
            <a href="<?php echo esc_url(add_query_arg('program', $program['slug'] ?? '', home_url('/photos'))); ?>">Все альбомы</a>
        <?php endif; ?>
    </section>
<?php endif; ?>
<?php vdt_parents($design, !$schedule); ?>
