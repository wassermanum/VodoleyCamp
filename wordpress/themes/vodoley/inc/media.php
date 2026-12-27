<?php
defined('ABSPATH') || exit;

// Check public visibility even if wp_get_attachment_url() returns a private file's URL.
function vdt_file(int $id): string {
    if (!$id) {
        return '';
    }
    if (function_exists('vdc_media_public') && !(is_preview() && vdc_media_can_preview())) {
        static $visible = [];
        $visible[$id] ??= vdc_media_public($id);
        if (!$visible[$id]) {
            return '';
        }
    }
    return (string) wp_get_attachment_url($id);
}

function vdt_images(?array $files): array {
    $out = [];
    foreach ($files ?? [] as $id) {
        $id = (int) $id;
        if ($id && !isset($out[$id]) && vdt_file($id) && wp_get_attachment_image_url($id, 'vdc-large')) {
            $out[$id] = $id;
        }
    }
    return array_values($out);
}

function vdt_photo(int $id, string $size = 'vdc-card', bool $priority = false, string $sizes = ''): void {
    if (!vdt_file($id)) {
        return;
    }
    $attrs = [
        'loading' => $priority ? 'eager' : 'lazy',
        'sizes' => $sizes ?: '(max-width:640px) 96vw, (max-width:1024px) 48vw, 560px',
    ];
    if ($priority) {
        $attrs['fetchpriority'] = 'high';
    }
    echo wp_get_attachment_image($id, $size, false, $attrs);
}

function vdt_photo_button(int $id, string $group = '', int $index = 0, string $size = 'vdc-card',
    bool $priority = false, string $caption = '', string $sizes = ''): void {
    $frame = $id ? wp_get_attachment_image_src($id, 'vdc-large') : false;
    if (!$frame || !vdt_file($id)) {
        return;
    }
    $alt = (string) get_post_meta($id, '_wp_attachment_image_alt', true);
    $label = $caption ?: ($alt ?: 'Фотография ' . ($index + 1));
    $ratio = $frame[2] ? $frame[1] / $frame[2] : 0;
    $group = $group ?: wp_unique_id('single-');
    ?>
    <button type="button" class="photo-trigger" data-viewer-index="<?php echo $index; ?>"
        data-group="<?php echo esc_attr($group); ?>" data-src="<?php echo esc_url($frame[0]); ?>"
        data-caption="<?php echo esc_attr($caption); ?>" data-ratio="<?php echo esc_attr((string) $ratio); ?>"
        aria-haspopup="dialog" aria-label="Открыть фото · <?php echo esc_attr($label); ?>">
        <?php vdt_photo($id, $size, $priority, $sizes); ?>
    </button>
    <?php
}

function vdt_pictures(?array $files): void {
    $ids = vdt_images($files);
    if ($ids) {
        $group = wp_unique_id('pictures-');
        echo '<div class="article-pictures">';
        foreach ($ids as $i => $id) {
            vdt_photo_button($id, $group, $i);
        }
        echo '</div>';
    }
}

function vdt_downloads(?array $files): void {
    $links = [];
    foreach ($files ?? [] as $file) {
        $id = (int) (is_array($file) ? $file['id'] : $file);
        $url = vdt_file($id);
        if (!$url) {
            continue;
        }
        $title = is_array($file) && !empty($file['title']) ? $file['title'] : get_the_title($id);
        $type = get_post_mime_type($id) === 'application/pdf' ? 'PDF' : 'DOCX';
        $links[] = '<li><a href="' . esc_url($url) . '">' . esc_html($title . ' (' . $type . ')') . '</a></li>';
    }
    if ($links) {
        echo '<section class="reading"><h2>Документы</h2><ul>' . implode('', $links) . '</ul></section>';
    }
}

function vdt_rail(string $title, ?array $files, string $design = '', string $part = '', bool $priority = false): void {
    $images = vdt_images($files);
    if (!$images) {
        return;
    }
    $group = wp_unique_id('rail-');
    ?>
    <div class="trip-gallery" role="group" aria-label="<?php echo esc_attr($title); ?>">
        <div class="rail-head">
            <span><?php echo esc_html($title); ?></span>
            <?php vdt_season_art($design, $part); ?>
            <?php if (count($images) > 1): ?>
                <div class="rail-tools" hidden>
                    <button type="button" aria-label="Предыдущее фото · <?php echo esc_attr($title); ?>"><?php vdt_arrow(true); ?></button>
                    <button type="button" aria-label="Следующее фото · <?php echo esc_attr($title); ?>"><?php vdt_arrow(); ?></button>
                </div>
            <?php endif; ?>
        </div>
        <div class="rail-photos" data-count="<?php echo count($images); ?>" role="region" aria-label="<?php echo esc_attr($title); ?>" tabindex="0">
            <?php foreach ($images as $i => $id) {
                vdt_photo_button($id, $group, $i, 'vdc-card', $priority && !$i);
            } ?>
        </div>
    </div>
    <?php
}

function vdt_venue(?array $venue, string $design = '', ?array $session = null): void {
    $photos = $venue['gallery'] ?? [];
    if ($session && !empty($venue['cover'])) {
        array_unshift($photos, $venue['cover']);
    }
    if (!empty($venue['description']) || $design) {
        echo '<div class="trip-prose">';
        vdt_season_art($design, 'cabin');
        if (!empty($venue['description'])) {
            echo '<div>' . wpautop(vdc_rich_render($venue['description'], false)) . '</div>';
        }
        echo '</div>';
    }
    vdt_rail('Фотографии базы', $photos, $design, 'breeze');
    $facts = [
        ['Проживание', trim($session['accommodation'] ?? '') ?: ($venue['lodging'] ?? ''), 'pillow'],
        ['Питание', trim($session['meals'] ?? '') ?: ($venue['meals'] ?? ''), 'mug'],
        ['Территория', $venue['grounds'] ?? '', 'grove'],
    ];
    $facts = array_filter($facts, static fn($fact) => trim($fact[1]) !== '');
    if ($facts) {
        echo '<dl class="venue-facts">';
        foreach ($facts as [$label, $text, $part]) {
            echo '<div><dt>';
            vdt_season_art($design, $part);
            echo esc_html($label) . '</dt><dd>' . vdc_rich_render($text, false) . '</dd></div>';
        }
        echo '</dl>';
    }
}

function vdt_albums(array $albums, bool $standalone = false): void {
    $tag = $standalone ? 'h2' : 'h3';
    echo '<ul class="albums">';
    foreach ($albums as $album) {
        $year = (string) ($album['year'] ?? '');
        ?>
        <li><a href="<?php echo esc_url(vdc_url($album)); ?>">
            <div class="photo-mat">
                <?php if (!empty($album['cover']) && vdt_file($album['cover'])) {
                    vdt_photo($album['cover']);
                } else {
                    echo '<span class="album-placeholder">Архив · ' . esc_html($year) . '</span>';
                } ?>
            </div>
            <?php if ($year && !str_contains($album['title'], $year)) {
                echo '<small>' . esc_html($year) . '</small>';
            }
            echo '<' . $tag . '>' . esc_html($album['title']) . '</' . $tag . '>'; ?>
        </a></li>
        <?php
    }
    echo '</ul>';
}

function vdt_media_menu(string $kind): void {
    echo '<nav class="media-menu" aria-label="Фото и видео">';
    foreach (['photos' => 'Фотоальбомы', 'videos' => 'Видео'] as $name => $label) {
        echo '<a href="' . esc_url(home_url('/' . $name)) . '"' . ($name === $kind ? ' aria-current="page"' : '') . '>' . esc_html($label) . '</a>';
    }
    echo '</nav>';
}
