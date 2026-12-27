<?php
defined('ABSPATH') || exit;
$title = VDT_SECTIONS[$kind];
$back = match ($kind) {
    'team', 'venues', 'news', 'info' => 'about',
    'parents' => 'info',
    default => '',
};
vdt_head($title, in_array($kind, ['parents', 'info'], true) ? 'envelope' : 'compass', '',
    $back ? '/' . $back : '', VDT_SECTIONS[$back] ?? '');

if ($kind === 'contact') {
    $data = vdc_global('site-settings');
    $contacts = array_filter(array_merge([$data], $data['contacts'] ?? []),
        static fn($c) => !empty($c['phone']) || !empty($c['email']));
    echo '<div class="reading contacts">';
    if (!empty($data['address'])) {
        echo '<p>' . esc_html($data['address']) . '</p>';
    } elseif (!$contacts && empty($data['links'])) {
        echo '<p>Контакты пока не опубликованы.</p>';
    }
    foreach ($contacts as $entry) {
        echo '<div class="contact-block">';
        if (!empty($entry['label'])) {
            echo '<h2>' . esc_html($entry['label']) . '</h2>';
        }
        if (!empty($entry['phone'])) {
            echo '<a href="tel:' . esc_attr(preg_replace('/[^0-9+]/', '', $entry['phone'])) . '">' . esc_html($entry['phone']) . '</a>';
        }
        if (!empty($entry['email'])) {
            echo '<a href="mailto:' . esc_attr(sanitize_email($entry['email'])) . '">' . esc_html($entry['email']) . '</a>';
        }
        echo '</div>';
    }
    foreach ($data['links'] ?? [] as $link) {
        echo '<p><a href="' . esc_url($link['url']) . '">' . esc_html($link['label']) . '</a></p>';
    }
    vdt_subnav(['sessions', 'info'], 'Полезные ссылки');
    echo '</div>';
    return;
}

if (in_array($kind, ['about', 'parents', 'info'], true)) {
    if ($kind === 'about') {
        vdt_subnav(['team', 'venues', 'info', 'news'], 'О нас');
        $home = vdt_pg() === 1 ? vdc_global('homepage') : [];
        if (!empty($home['highlights'])) {
            echo '<div class="home-facts">';
            foreach ($home['highlights'] as $point) {
                echo '<div><h2>' . esc_html($point['title']) . '</h2><p>' . esc_html($point['description']) . '</p></div>';
            }
            echo '</div>';
        }
        if (!empty($home['about'])) {
            echo '<details class="reading"><summary>Как проходят выездные проекты</summary>' . vdc_rich_render($home['about']) . '</details>';
        }
    }
    $guides = array_filter(vdc_all('pages'), static fn($page) => ($page['section'] ?? 'parents') === $kind);
    $shown = vdt_page($guides, 12);
    if ($shown) {
        echo '<ul class="guide-list">';
        foreach ($shown as $guide) {
            $name = $kind === 'about' && $guide['title'] === 'О нас' ? 'Подробнее о «Водолее»' : $guide['title'];
            echo '<li><a href="' . esc_url(vdc_url($guide)) . '">' . esc_html($name) . '<span aria-hidden="true">↗</span></a></li>';
        }
        echo '</ul>';
    } elseif ($kind === 'parents') {
        echo '<p>Памятки пока готовятся.</p>';
    }
    vdt_pages(count($guides), 12);
    if ($kind === 'info') {
        if (vdt_pg() === 1) {
            vdt_downloads(vdc_all('documents'));
        }
        vdt_subnav(['sessions', 'parents', 'contact'], 'Другие разделы');
    }
    if ($kind === 'parents') {
        vdt_subnav(['about', 'venues', 'contact'], 'Другие разделы');
    }
    return;
}

$records = vdc_all($kind === 'team' ? 'people' : $kind);
if ($kind === 'videos') {
    vdt_media_menu('videos');
}
if ($kind === 'team' || $kind === 'venues') {
    $records = array_filter($records, static fn($row) => $row['listed'] ?? true);
}
$category = $kind === 'news' ? vdt_query('category') : '';
$venueId = $kind === 'venues' ? vdt_number('venue') : null;
if ($category) {
    $records = array_filter($records, static fn($row) => ($row['category'] ?? '') === $category);
    echo '<p>Рубрика «' . esc_html(vdt_category($category)) . '» · <a href="' . esc_url(home_url('/news')) . '">Все новости</a></p>';
}
if ($venueId) {
    $records = array_filter($records, static fn($row) => (int) $row['id'] === $venueId);
    echo '<a href="' . esc_url(home_url('/venues')) . '">Все базы отдыха</a>';
}
$shown = vdt_page($records, 12);
if (!$shown) {
    $empty = match (true) {
        vdt_pg() > 1 => 'На этой странице больше нет материалов.',
        $category !== '' => 'В этой рубрике пока нет новостей.',
        $venueId !== null => 'Описание этой базы пока недоступно.',
        default => 'Материалы пока не опубликованы.',
    };
    echo '<p>' . esc_html($empty) . '</p>';
}
?>
<div class="directory directory-<?php echo esc_attr($kind); ?>">
    <?php foreach ($shown as $row):
        $name = $row['name'] ?? $row['title'];
        $href = in_array($kind, ['team', 'news'], true) && !empty($row['slug']) ? vdc_url($row) : '';
        $anchor = match ($kind) {
            'venues' => 'venue-', 'reviews' => 'review-', 'videos' => 'video-', default => '',
        };
        ?>
        <article class="reading"<?php if ($anchor) echo ' id="' . esc_attr($anchor . (int) $row['id']) . '"'; ?>>
            <?php
            if ($kind === 'team' && !empty($row['portrait']) && vdt_file($row['portrait'])) {
                if ($href) {
                    echo '<a href="' . esc_url($href) . '" aria-label="' . esc_attr($name) . '" tabindex="-1">';
                }
                vdt_photo($row['portrait']);
                if ($href) {
                    echo '</a>';
                }
            }
            if (!empty($row['cover'])) {
                vdt_photo_button((int) $row['cover']);
            }
            if ($kind === 'news') {
                echo '<small>';
                vdt_news_stamp($row);
                echo '</small>';
            }
            echo '<h2>' . ($href ? '<a href="' . esc_url($href) . '">' . esc_html($name) . '</a>' : esc_html($name)) . '</h2>';
            if ($kind === 'venues') {
                echo '<p>' . esc_html($row['locality'] ?? '') . '</p>';
                vdt_venue($row);
            }
            if ($kind === 'team' && !empty($row['bio'])) {
                if ($href) {
                    echo '<p>' . esc_html(preg_split('/\R{2}/u', vdc_rich_text($row['bio']))[0]) . '</p>';
                } else {
                    echo vdc_rich_render($row['bio']);
                }
            }
            if ($kind === 'reviews') {
                vdt_body($row['body'] ?? '');
                vdt_pictures($row['images'] ?? []);
                $signature = implode(' · ', array_filter([$row['year'] ?? '', $row['signature'] ?? '']));
                if ($signature) {
                    echo '<small>' . esc_html($signature) . '</small>';
                }
            }
            if ($kind === 'videos') {
                if (!(defined('VDC_EXTERNAL_VIDEO_ONLY') && VDC_EXTERNAL_VIDEO_ONLY)
                    && !empty($row['clip']) && ($clip = vdt_file($row['clip']))) {
                    echo '<video class="archive-video" controls preload="none" playsinline aria-label="' . esc_attr($name) . '" src="' . esc_url($clip) . '"></video>';
                }
                if (!empty($row['url'])) {
                    echo '<a href="' . esc_url($row['url']) . '">Смотреть видео у источника</a>';
                }
            }
            vdt_related_program($row);
            ?>
        </article>
    <?php endforeach; ?>
</div>
<?php vdt_pages(count($records), 12);
