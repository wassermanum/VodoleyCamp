<?php
defined('ABSPATH') || exit;

/** Project descriptions are editorial text. Media, embeds and scripts use their own controls. */
function vdc_rich_clean(string $source): string {
    if (!str_contains($source, '<')) return trim($source);
    $tags = [
        'p'=>[], 'br'=>[], 'strong'=>[], 'b'=>[], 'em'=>[], 'i'=>[], 'u'=>[], 's'=>[],
        'ul'=>[], 'ol'=>[], 'li'=>[], 'blockquote'=>[], 'h3'=>[], 'h4'=>[],
        'a'=>['href'=>true, 'title'=>true],
    ];
    $source = preg_replace('~<(script|style)\b[^>]*>.*?</\1\s*>~is', '', $source);
    $protocols = ['https','http','mailto','tel'];
    // Drop a disallowed URL entirely. KSES alone can leave a broken relative link.
    if (stripos($source, 'href') !== false) {
        $links = new WP_HTML_Tag_Processor($source);
        while ($links->next_tag('A')) {
            $href = $links->get_attribute('href');
            if (is_string($href) && strcasecmp($href, wp_kses_bad_protocol($href, $protocols)) !== 0) {
                $links->remove_attribute('href');
            }
        }
        $source = $links->get_updated_html();
    }
    return trim(wp_kses(force_balance_tags($source), $tags, $protocols));
}

function vdc_rich_text(string $source): string {
    $text = preg_replace('~</(?:p|li|h[34]|blockquote)>|<br\s*/?>~i', "\n\n", $source);
    return trim(html_entity_decode(wp_strip_all_tags($text), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
}

/** The front end filters older imports and restored revisions too. No shortcode evaluation. */
function vdc_rich_render(string $source, bool $paragraph = true): string {
    $clean = vdc_rich_clean($source);
    if ($clean === '') return '';
    if (str_contains($clean, '<')) {
        $clean = vdc_media_filter_html($clean);
        if (preg_match('~<(?:p|ul|ol|li|blockquote|h[34])\b~i', $clean)) {
            return $paragraph ? wpautop($clean, false) : $clean;
        }
    } else {
        $clean = esc_html($clean);
    }
    return $paragraph ? '<p>'.$clean.'</p>' : $clean;
}
