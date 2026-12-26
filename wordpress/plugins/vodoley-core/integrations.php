<?php
defined('ABSPATH') || exit;

const VDC_INLINE_SHORTCODES = ['vodoley', 'gallery', 'caption', 'wp_caption', 'audio', 'video', 'playlist'];

require_once __DIR__.'/integrations/admin.php';

/** A form plugin must be trusted with attributes supplied by a content editor. */
function vdc_form_shortcodes(): array {
    $tags = get_option('vdc_form_shortcodes', ['contact-form-7']);
    return array_values(array_filter((array)$tags,
        static fn($tag) => is_string($tag) && preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/D', $tag)
            && !in_array($tag, VDC_INLINE_SHORTCODES, true) && $tag !== 'embed'));
}

function vdc_widget_preview(): bool {
    return is_preview() || vdc_site_preview() || !empty($GLOBALS['vdc_preview_id']);
}

function vdc_widget_notice(): string {
    return '<span class="vdc-widget-preview">Внешние виджеты и формы выключены в предпросмотре.</span>';
}

/**
 * Keep the normal WordPress HTML policy for editor text, blocks and core shortcodes.
 * Only the output of approved, standalone form callbacks goes around that filter.
 * Never relax the global KSES rules or run a shortcode inside an HTML attribute.
 */
function vdc_render_body(string $html): string {
    $forms = vdc_form_shortcodes();
    $fragments = [];
    $allowForms = false;
    $guard = static function ($value, $tag, $attributes, $match) use ($forms, &$allowForms) {
        if (in_array($tag, $forms, true)) {
            // A dynamic block can call do_shortcode() on one of its attributes.
            if (!$allowForms || !empty($match[5]) || strpbrk($match[3], '<>') !== false) return '';
            if (vdc_widget_preview()) return vdc_widget_notice();
        } elseif (!in_array($tag, VDC_INLINE_SHORTCODES, true)) {
            return '';
        }
        if (($tag === 'vodoley' || in_array($tag, $forms, true)) && function_exists('vdc_no_page_cache')) {
            vdc_no_page_cache();
        }
        return $value;
    };
    $protect = static function ($result, $tag) use ($forms, &$fragments) {
        if (!in_array($tag, $forms, true)) return $result;
        $token = 'vdc-form-'.wp_generate_uuid4();
        $fragments[$token] = $result;
        return $token;
    };
    add_filter('pre_do_shortcode_tag', $guard, PHP_INT_MAX, 4);
    add_filter('do_shortcode_tag', $protect, PHP_INT_MAX, 2);
    try {
        $body = has_blocks($html) ? do_blocks($html) : wpautop($html);
        $missing = array_filter($forms, static fn($tag) => !shortcode_exists($tag));
        if ($missing) {
            // Do not display a form's raw shortcode while the plugin is inactive.
            $body = preg_replace_callback('/'.get_shortcode_regex($missing).'/', 'strip_shortcode_tag', $body);
        }
        $allowForms = true;
        $body = wp_kses_post(do_shortcode(shortcode_unautop($body), true));
        if (!$fragments) return $body;
        // A nested shortcode could also move its output into an attribute.
        // Restore trusted HTML only in text, never in tags or comments.
        $tokens = wp_html_split($body);
        foreach ($tokens as &$part) {
            $part = str_starts_with($part, '<') ? str_replace(array_keys($fragments), '', $part) : strtr($part, $fragments);
        }
        return implode('', $tokens);
    } finally {
        remove_filter('pre_do_shortcode_tag', $guard, PHP_INT_MAX);
        remove_filter('do_shortcode_tag', $protect, PHP_INT_MAX);
    }
}

/** Called once by the active project template, never by editor-supplied shortcodes. */
function vdc_project_widgets(int $id): void {
    global $vdc_route;
    if (!$id || $id !== (int)($vdc_route['id'] ?? 0)
        || !in_array($vdc_route['kind'] ?? '', ['session', 'course'], true)) return;
    $widgets = get_post_meta($id, '_vdc_widgets', true);
    if (!is_array($widgets) || empty($widgets['enabled'])) return;
    if (vdc_widget_preview()) {
        if (current_user_can('edit_post', $id)) echo vdc_widget_notice();
        return;
    }
    if (!vdc_visible($id)) return;
    if (!empty($widgets['bookingOnly'])) {
        $project = vdc_get($id);
        if (!$project || ($project['remainingPlaces'] ?? null) === 0
            || ($vdc_route['kind'] === 'session' && !vdc_session($project)['booking'])) return;
    }
    if (function_exists('vdc_no_page_cache')) vdc_no_page_cache();
    $content = '';
    if (!empty($widgets['form']) && vdc_form_tag($widgets['form'])) {
        $form = vdc_render_body($widgets['form']);
        if (trim($form) !== '') $content .= '<div class="vdc-project-form">'.$form.'</div>';
    }
    if (!empty($widgets['frame']) && wp_parse_url($widgets['frame'], PHP_URL_SCHEME) === 'https') {
        $content .= '<iframe class="vdc-project-frame" src="'.esc_url($widgets['frame'], ['https']).'"'.
            ' title="'.esc_attr($widgets['title'] ?: 'Виджет проекта').'" width="100%" height="'.(int)$widgets['height'].'"'.
            ' loading="lazy" referrerpolicy="no-referrer" allow="payment"></iframe>';
    }
    if (!empty($widgets['script']) && wp_parse_url($widgets['script'], PHP_URL_SCHEME) === 'https') {
        $data = array_filter((array)($widgets['data'] ?? []), static fn($name) =>
            preg_match('/^data-[a-z0-9]+(?:-[a-z0-9]+)*$/D', $name), ARRAY_FILTER_USE_KEY);
        $content .= '<div class="vdc-project-script" id="vdc-widget-'.$id.'">'.
            wp_get_script_tag(['src'=>$widgets['script'], 'defer'=>true, 'referrerpolicy'=>'no-referrer'] + $data).
            '</div>';
    }
    if (!$content) return;
    echo '<div class="vdc-project-widgets">';
    if ($widgets['title'] !== '') echo '<h2>'.esc_html($widgets['title']).'</h2>';
    echo vdc_media_filter_html($content).'</div>';
}
