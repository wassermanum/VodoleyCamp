<?php
defined('ABSPATH') || exit;

const VDT_SEASONS = ['winter' => 'Зима', 'spring' => 'Весна', 'summer' => 'Лето', 'autumn' => 'Осень'];
const VDT_SECTIONS = [
    'about' => 'О нас', 'sessions' => 'Наши проекты', 'photos' => 'Фото и видео',
    'reviews' => 'Отзывы', 'contact' => 'Контакты', 'parents' => 'Подготовка к поездке',
    'info' => 'Условия и документы', 'news' => 'Новости', 'team' => 'Наша команда',
    'venues' => 'Базы отдыха', 'videos' => 'Видео',
];

function vdt_asset(string $file): string {
    return get_theme_file_uri('assets/journal/' . $file);
}

function vdt_art(string $name, string $class = '', string $alt = '', bool $priority = false): void {
    $landscape = in_array($name, ['lake', 'owl-study'], true);
    $url = vdt_asset($name . ($name === 'plane' ? '.svg' : '.webp'));
    printf('<img src="%s" width="%d" height="%d" alt="%s" class="%s" %s>',
        esc_url($url), $landscape ? 1200 : 240, $landscape ? 800 : 240,
        esc_attr($alt), esc_attr($class), $priority ? 'fetchpriority="high"' : 'loading="lazy"');
}

function vdt_brand(bool $priority = false): void {
    ?><a class="brand" href="<?php echo esc_url(home_url('/')); ?>" aria-label="Детский лагерь Водолей — главная"><img
        src="<?php echo esc_url(vdt_asset('vodoleycamp.png')); ?>" width="2051" height="767" alt="VODOLEYCAMP"
        <?php echo $priority ? 'fetchpriority="high"' : 'loading="lazy"'; ?>></a><?php
}

function vdt_menu(string $position): void {
    $menus = get_nav_menu_locations();
    $links = [];
    if (!empty($menus[$position])) {
        foreach (wp_get_nav_menu_items($menus[$position]) ?: [] as $entry) {
            $links[] = [$entry->url, $entry->title];
        }
    }
    if (!$links && function_exists('vdc_global')) {
        $settings = vdc_global('site-settings');
        foreach ($settings['navigation'] ?? [] as $item) {
            if (empty($item['path']) || empty($item['label']) || ($position === 'primary' && !empty($item['footerOnly']))) {
                continue;
            }
            $path = preg_replace('~^/programs/?(?=$|[?#])~', '/sessions', $item['path']);
            $links[] = [str_starts_with($path, '/') ? home_url($path) : $path, $item['label']];
        }
        if (!$links) {
            foreach (['about', 'sessions', 'photos', 'reviews', 'contact'] as $name) {
                if ($position !== 'footer' || $name !== 'reviews') {
                    $links[] = [home_url('/' . $name), VDT_SECTIONS[$name]];
                }
            }
        }
    }
    global $wp;
    $path = untrailingslashit(home_url('/' . ($wp->request ?? '')));
    $parent = match (vdt_route()['kind']) {
        'session', 'course', 'season' => 'sessions',
        'album', 'videos' => 'photos',
        'team', 'person', 'venues', 'news', 'article', 'parents', 'info', 'guide' => 'about',
        default => '',
    };
    $current = $parent ? home_url('/' . $parent) : '';
    $matched = 0;
    foreach ($links as [$url]) {
        $canonical = untrailingslashit($url);
        if ($path === $canonical || (str_starts_with($path, $canonical . '/') && $canonical !== untrailingslashit(home_url()))) {
            if (strlen($canonical) > $matched) {
                $current = $canonical;
                $matched = strlen($canonical);
            }
        }
    }
    foreach ($links as [$url, $label]) {
        $attr = $current === untrailingslashit($url) ? ($current === $path ? ' aria-current="page"' : ' aria-current="location"') : '';
        echo '<a href="' . esc_url($url) . '"' . $attr . '>' . esc_html($label) . '</a>';
    }
}

function vdt_arrow(bool $back = false): void {
    ?><svg aria-hidden="true" class="arrow" width="22" height="22" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">
        <path d="<?php echo $back ? 'M20 12H4m7-7-7 7 7 7' : 'M4 12h16m-7-7 7 7-7 7'; ?>"/>
    </svg><?php
}

function vdt_link(string $path, string $label, bool $button = false): void {
    $href = str_starts_with($path, '/') ? home_url($path) : $path;
    echo '<a class="' . ($button ? 'action' : 'arrow-link') . '" href="' . esc_url($href) . '">' . esc_html($label);
    vdt_arrow();
    echo '</a>';
}

function vdt_head(string $title, string $art = 'compass', string $intro = '', string $back = '', string $label = ''): void {
    echo '<header class="page-head">';
    if ($back !== '') {
        $href = str_starts_with($back, '/') ? home_url($back) : $back;
        echo '<a class="back" href="' . esc_url($href) . '">← ' . esc_html($label) . '</a>';
    }
    echo '<div><h1>' . esc_html($title) . '</h1>';
    vdt_art($art, 'head-spot');
    echo '</div>';
    if ($intro !== '') {
        echo '<p>' . esc_html($intro) . '</p>';
    }
    echo '</header>';
}

function vdt_subnav(array $sections, string $label): void {
    echo '<nav class="subnav" aria-label="' . esc_attr($label) . '">';
    foreach ($sections as $section) {
        echo '<a href="' . esc_url(home_url('/' . $section)) . '">' . esc_html(VDT_SECTIONS[$section]) . '</a>';
    }
    echo '</nav>';
}

function vdt_section(string $title, string $href, string $action): void {
    echo '<div class="section-head"><h2>' . esc_html($title) . '</h2>';
    vdt_link($href, $action);
    echo '</div>';
}

function vdt_query(string $field): string {
    return isset($_GET[$field]) && is_string($_GET[$field]) ? sanitize_text_field(wp_unslash($_GET[$field])) : '';
}

function vdt_number(string $name, int $min = 1, int $max = PHP_INT_MAX): ?int {
    $value = vdt_query($name);
    return ctype_digit($value) && (int) $value >= $min && (int) $value <= $max ? (int) $value : null;
}

function vdt_pg(): int {
    return vdt_number('pg', 1, 100000) ?? vdt_number('page', 1, 100000) ?? 1;
}

function vdt_page(array $items, int $size = 24): array {
    return array_slice($items, (vdt_pg() - 1) * $size, $size);
}

function vdt_pages(int $total, int $size = 24, string $anchor = '', bool $album = false): void {
    $pg = vdt_pg();
    $max = (int) ceil($total / $size);
    if ($max <= 1 && $pg === 1) {
        return;
    }
    $url = static function ($n) use ($anchor) {
        return esc_url(add_query_arg('pg', $n, remove_query_arg('page')) . ($anchor ? '#' . $anchor : ''));
    };
    echo '<nav class="pagination" aria-label="' . ($album ? 'Страницы альбома' : 'Страницы списка') . '">';
    if ($pg > 1) {
        echo '<a rel="prev" href="' . $url(min($pg - 1, max(1, $max))) . '">' . ($album ? 'Предыдущие фотографии' : '← Назад') . '</a>';
    }
    if ($pg <= $max) {
        echo '<span aria-current="page">' . (int) $pg . ' из ' . $max . '</span>';
    }
    if ($pg < $max) {
        echo '<a rel="next" href="' . $url($pg + 1) . '">' . ($album ? 'Следующие фотографии' : 'Далее →') . '</a>';
    }
    echo '</nav>';
}

function vdt_date(array $article): void {
    $stamp = strtotime($article['publishedAt'] ?? '');
    if ($stamp) {
        echo '<time datetime="' . esc_attr(wp_date('c', $stamp)) . '">' . esc_html(wp_date('d.m.Y', $stamp)) . '</time>';
    }
}

function vdt_category(string $name): string {
    return ['news' => 'Новости', 'announce' => 'Анонсы', 'лагерь' => 'Лагерь'][$name] ?? $name;
}

function vdt_news_stamp(array $article): void {
    vdt_date($article);
    if (!empty($article['category'])) {
        $href = add_query_arg('category', rawurlencode($article['category']), home_url('/news'));
        echo ' <a href="' . esc_url($href) . '">' . esc_html(vdt_category($article['category'])) . '</a>';
    }
}

function vdt_related_program(array $record): void {
    if (!empty($record['program']) && ($program = vdc_get((int) $record['program']))) {
        echo '<p><a href="' . esc_url(vdc_url($program)) . '">' . esc_html($program['title']) . '</a></p>';
    }
}

function vdt_body(?string $html): void {
    if (trim((string) $html) === '') {
        return;
    }
    $body = has_blocks($html) ? do_blocks($html) : wpautop($html);
    $body = wp_kses_post(do_shortcode(shortcode_unautop($body)));
    if (function_exists('vdc_media_filter_html')) {
        $body = vdc_media_filter_html($body);
    }
    echo '<div class="entry-content">' . $body . '</div>';
}
