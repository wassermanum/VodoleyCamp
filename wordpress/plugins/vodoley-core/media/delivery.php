<?php
defined('ABSPATH') || exit;

function vdc_media_can_preview(): bool {
    // Authors can upload their own files but must not browse private archive photos.
    return current_user_can('upload_files') && current_user_can('edit_others_posts');
}

/** The on-disk filename must be an original or a registered variant of this attachment. */
function vdc_media_files(int $id): array {
    $file = (string) get_post_meta($id, '_wp_attached_file', true);
    if (!str_starts_with($file, 'library/')) {
        return [];
    }
    $meta = get_post_meta($id, '_wp_attachment_metadata', true);
    $files = [$file];
    $names = array_column($meta['sizes'] ?? [], 'file');
    $names[] = $meta['original_image'] ?? '';
    foreach (array_filter($names) as $name) {
        $files[] = dirname($file) . '/' . wp_basename($name);
    }
    return array_values(array_unique($files));
}

function vdc_media_file_key(string $file): string {
    return '_vdc_file_' . hash('sha256', $file);
}

function vdc_media_file_id(string $file): int {
    global $wpdb;
    $id = (int) $wpdb->get_var($wpdb->prepare(
        "SELECT post_id FROM $wpdb->postmeta WHERE meta_key = %s LIMIT 1",
        vdc_media_file_key($file)
    ));
    return $id && in_array($file, vdc_media_files($id), true) ? $id : 0;
}

function vdc_media_relative(string $url): string {
    $prefix = home_url('/vdc-file/');
    $path = (string) wp_parse_url($url, PHP_URL_PATH);
    $base = wp_parse_url($prefix, PHP_URL_PATH);
    if (!str_starts_with($path, $base) || (wp_parse_url($url, PHP_URL_HOST)
        && wp_parse_url($url, PHP_URL_HOST) !== wp_parse_url($prefix, PHP_URL_HOST))) {
        return '';
    }
    $file = rawurldecode(substr($path, strlen($base)));
    if (!str_starts_with($file, 'library/') || preg_match('~(?:^|/)\.{1,2}(?:/|$)|[\\\\\x00-\x1f]~', $file)) {
        return '';
    }
    return $file;
}

/** Remove revoked inline images from the rendered body, never from the saved editor text. */
function vdc_media_filter_html(string $html): string {
    if (!str_contains($html, '/vdc-file/') || (vdc_media_can_preview()
        && (is_preview() || vdc_site_preview() || !empty($GLOBALS['vdc_preview_id'])))) {
        return $html;
    }
    $tokens = wp_html_split($html);
    $visible = [];
    foreach ($tokens as &$token) {
        if (!str_contains($token, '/vdc-file/')) {
            continue;
        }
        $tag = new WP_HTML_Tag_Processor($token);
        if (!$tag->next_tag()) {
            continue;
        }
        foreach (['src', 'srcset', 'href', 'poster'] as $name) {
            $value = $tag->get_attribute($name);
            if (!is_string($value) || !str_contains($value, '/vdc-file/')) {
                continue;
            }
            foreach ($name === 'srcset' ? explode(',', $value) : [$value] as $entry) {
                $relative = vdc_media_relative(strtok(trim($entry), " \t\r\n") ?: '');
                if (!$relative) {
                    continue;
                }
                $id = vdc_media_file_id($relative);
                $visible[$id] ??= $id && vdc_media_public($id);
                if (!$visible[$id]) {
                    // Strip a link target but leave its text and enclosing element intact.
                    if ($name === 'src' && in_array($tag->get_tag(), ['IMG', 'SOURCE'], true)) {
                        $token = '';
                        continue 3;
                    }
                    $tag->remove_attribute($name);
                    break;
                }
            }
        }
        $token = $tag->get_updated_html();
    }
    return implode('', $tokens);
}
add_filter('the_content', 'vdc_media_filter_html', 99);

/** Support a single byte range for native video players and PDF viewers. */
function vdc_media_stream(string $path, string $mime): never {
    $length = filesize($path);
    $start = 0;
    $end = $length - 1;
    header('Content-Type: ' . $mime);
    header('Accept-Ranges: bytes');
    if (isset($_SERVER['HTTP_RANGE'])) {
        $range = $_SERVER['HTTP_RANGE'];
        $valid = preg_match('/^bytes=(\d*)-(\d*)$/D', $range, $parts) && ($parts[1] !== '' || $parts[2] !== '');
        if ($valid) {
            if ($parts[1] === '') {
                $start = max(0, $length - (int) $parts[2]);
            } else {
                $start = (int) $parts[1];
                $end = $parts[2] === '' ? $end : min($end, (int) $parts[2]);
            }
        }
        if (!$valid || $start > $end) {
            status_header(416);
            header('Content-Range: bytes */' . $length);
            exit;
        }
        status_header(206);
        header("Content-Range: bytes $start-$end/$length");
    } else {
        status_header(200);
    }
    $remaining = $end - $start + 1;
    header('Content-Length: ' . $remaining);
    if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') {
        $stream = fopen($path, 'rb');
        if ($stream) {
            fseek($stream, $start);
            while ($remaining > 0 && !connection_aborted()) {
                $part = fread($stream, min(65536, $remaining));
                if ($part === false || $part === '') {
                    break;
                }
                echo $part;
                $remaining -= strlen($part);
            }
            fclose($stream);
        }
    }
    exit;
}

add_action('init', static function () {
    $uri = $_SERVER['REQUEST_URI'] ?? '';
    if (!str_contains($uri, '/vdc-file/')) {
        return;
    }
    $file = vdc_media_relative($uri);
    if (!$file) {
        return;
    }
    header('Cache-Control: private, no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex');
    if (!in_array($_SERVER['REQUEST_METHOD'], ['HEAD', 'GET'], true)) {
        status_header(405);
        header('Allow: GET, HEAD');
        exit;
    }
    $root = vdc_media_root();
    $id = $root ? vdc_media_file_id($file) : 0;
    if ($id && (vdc_media_can_preview() || vdc_media_public($id))) {
        $path = realpath($root . '/' . $file);
        $mime = wp_check_filetype($file, [
            'jpg|jpeg|jpe' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
            'mp4' => 'video/mp4', 'pdf' => 'application/pdf',
            'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ])['type'];
        if ($mime && $path && str_starts_with(wp_normalize_path($path), $root . '/library/')
            && is_file($path) && is_readable($path)) {
            vdc_media_stream($path, $mime);
        }
    }
    status_header(404);
    exit;
}, 99);

// Keep the full media catalogue, drafts and private file metadata out of the public API.
add_filter('rest_pre_dispatch', static function ($response, $server, $request) {
    if (!vdc_media_can_preview() && preg_match('~^/wp/v2/media(?:/([0-9]+))?(?:/|$)~i', $request->get_route(), $match)
        && (empty($match[1]) || !vdc_media_public((int) $match[1]))) {
        return new WP_Error('rest_not_found', 'Материал не найден.', ['status' => 404]);
    }
    return $response;
}, 10, 3);

add_action('template_redirect', static function () {
    if (is_attachment() && !vdc_media_can_preview() && !vdc_media_public(get_queried_object_id())) {
        status_header(404);
        nocache_headers();
        exit;
    }
}, 0);
