<?php
defined('ABSPATH') || exit;
if ($kind === 'album') {
    $album = $item;
    $title = $item['title'];
    if (!empty($item['year']) && !str_contains($title, (string) $item['year'])) {
        $title .= ' · ' . $item['year'];
    }
    $program = !empty($item['program']) ? vdc_get((int) $item['program']) : null;
    $session = !empty($item['session']) ? vdc_get((int) $item['session']) : null;
    $art = ($program['themeKey'] ?? '') === 'wizard-school' ? 'hat' : 'twig';
    vdt_head($title, $art, '', '/photos', 'Фото и видео');
    if ($program): ?>
        <nav class="subnav" aria-label="Ссылки альбома">
            <a href="<?php echo esc_url(vdc_url($session ?: $program)); ?>"><?php echo esc_html($program['title']); ?></a>
            <a href="<?php echo esc_url(add_query_arg('program', $program['slug'], home_url('/photos'))); ?>">Все альбомы по теме</a>
        </nav>
    <?php endif;
    if (!empty($album['description'])) {
        echo '<p>' . esc_html($album['description']) . '</p>';
    }
    if (!empty($album['sourceURL']) && wp_parse_url($album['sourceURL'], PHP_URL_SCHEME) === 'https'
        && wp_parse_url($album['sourceURL'], PHP_URL_HOST) !== wp_parse_url(home_url(), PHP_URL_HOST)) {
        echo '<p><a href="' . esc_url($album['sourceURL']) . '">Исходный альбом</a></p>';
    }
    $photos = $album['photos'] ?? [];
    $size = 24;
    $current = vdt_page($photos, $size);
    $endpoint = is_preview() ? add_query_arg(['vdc_preview' => $album['id'], 'vdc_frames' => 1], home_url('/'))
        : untrailingslashit(vdc_url($album)) . '/frames';
    if ($current): ?>
        <div class="gallery-grid" data-endpoint="<?php echo esc_url($endpoint); ?>"
            data-page="<?php echo vdt_pg(); ?>" data-total="<?php echo count($photos); ?>" data-page-size="<?php echo $size; ?>">
            <?php foreach (array_values($current) as $index => $frame): ?>
                <figure>
                    <?php vdt_photo_button((int) $frame['file'], 'album', $index, 'vdc-thumb', !$index, $frame['caption'] ?? ''); ?>
                    <?php if (!empty($frame['caption'])): ?><figcaption><?php echo esc_html($frame['caption']); ?></figcaption><?php endif; ?>
                </figure>
            <?php endforeach; ?>
        </div>
    <?php else: ?>
        <p>Здесь пока нет опубликованных фотографий.</p>
    <?php endif;
    vdt_pages(count($photos), $size, '', true);
    return;
}

$year = vdt_number('year', 1900, 9999);
$slug = vdt_query('program');
$sessionPath = vdt_number('session');
// Imported project URLs keep their original numeric ID. Album relations use the WordPress ID.
$sessionId = $sessionPath ? (vdc_lookup('sessions', (string) $sessionPath)['id'] ?? -1) : null;
$albums = array_values(array_filter(vdc_all('albums'), static function ($album) use ($year, $slug, $sessionId) {
    if (($year && (int) ($album['year'] ?? 0) !== $year) || ($sessionId && (int) ($album['session'] ?? 0) !== $sessionId)) {
        return false;
    }
    if ($slug) {
        $related = !empty($album['program']) ? vdc_get((int) $album['program']) : null;
        return ($related['slug'] ?? '') === $slug;
    }
    return true;
}));
$shown = vdt_page($albums);
$related = $slug && !empty($albums[0]['program']) ? vdc_get((int) $albums[0]['program']) : null;
$target = $sessionId && !empty($albums) ? vdc_get($sessionId) : $related;
vdt_head('Фото и видео', 'twig', $related['title'] ?? ($sessionId ? 'Альбомы проекта' : ''), $target ? vdc_url($target) : '', 'К проекту');
vdt_media_menu('photos');
?>
<form class="filter" action="<?php echo esc_url(home_url('/photos#filter')); ?>" id="filter" aria-label="Отбор альбомов">
    <?php if ($slug): ?><input type="hidden" name="program" value="<?php echo esc_attr($slug); ?>"><?php endif; ?>
    <?php if ($sessionPath): ?><input type="hidden" name="session" value="<?php echo $sessionPath; ?>"><?php endif; ?>
    <label>Год съёмки <input type="number" min="1900" max="9999" name="year" placeholder="Все годы" value="<?php echo esc_attr($year ?? ''); ?>"></label>
    <button>Показать альбомы</button>
    <?php if ($year && ($slug || $sessionId)): ?>
        <a href="<?php echo esc_url(remove_query_arg(['year', 'pg', 'page'])); ?>">За все годы</a>
    <?php endif; ?>
    <?php if ($year || $slug || $sessionId): ?><a href="<?php echo esc_url(home_url('/photos')); ?>">Все альбомы</a><?php endif; ?>
</form>
<?php if ($shown) {
    vdt_albums($shown, true);
} else {
    echo '<p>' . ($year || $slug || $sessionId ? 'Подходящих альбомов пока нет.' : 'Опубликованных альбомов пока нет.') . '</p>';
}
vdt_pages(count($albums));
