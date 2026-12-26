<?php
defined('ABSPATH') || exit;
if ($kind === 'guide') {
    $parent = in_array($item['section'] ?? '', ['about', 'parents', 'info'], true) ? $item['section'] : 'info';
    echo '<article>';
    vdt_head($item['title'], 'envelope', '', '/' . $parent, VDT_SECTIONS[$parent]);
    vdt_body($item['body'] ?? '');
    vdt_pictures($item['images'] ?? []);
    vdt_downloads($item['documents'] ?? []);
    vdt_subnav([$parent === 'about' ? 'info' : 'about', 'sessions', 'contact'], 'Другие материалы');
    echo '</article>';
    return;
}
$parent = $kind === 'person' ? 'team' : 'news';
vdt_head($item['name'] ?? $item['title'], 'twig', '', '/' . $parent, VDT_SECTIONS[$parent]);
if ($kind === 'person') {
    echo '<article class="reading profile">';
    vdt_photo_button((int) ($item['portrait'] ?? 0));
    echo '<p>' . esc_html($item['bio'] ?? '') . '</p>';
} else {
    echo '<article class="reading"><p>';
    vdt_news_stamp($item);
    echo '</p>';
    vdt_body($item['body'] ?? '');
    vdt_downloads($item['documents'] ?? []);
    vdt_related_program($item);
    if (!empty($item['url'])) {
        echo '<a class="action" href="' . esc_url($item['url']) . '">Подробнее</a>';
    }
}
echo '</article>';
vdt_pictures($item['images'] ?? []);
