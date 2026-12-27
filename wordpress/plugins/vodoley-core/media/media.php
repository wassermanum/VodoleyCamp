<?php
/** Private media storage and the public WordPress attachment URLs. */
defined('ABSPATH') || exit;

require_once __DIR__ . '/references.php';
require_once __DIR__ . '/delivery.php';

// On link-only installations, disallow video files in the media library too.
if (defined('VDC_EXTERNAL_VIDEO_ONLY') && VDC_EXTERNAL_VIDEO_ONLY) {
    add_filter('upload_mimes', static function ($types) {
        return array_filter($types, static fn($type) => !str_starts_with($type, 'video/'));
    }, 100);
    foreach (['wp_handle_upload_prefilter', 'wp_handle_sideload_prefilter'] as $hook) {
        add_filter($hook, static function ($file) {
            $type = wp_check_filetype($file['name'] ?? '', wp_get_mime_types())['type'] ?: '';
            if (str_starts_with($type, 'video/') || str_starts_with($file['type'] ?? '', 'video/')) {
                $file['error'] = 'На этом сервере видео публикуются по ссылке. Добавьте адрес ролика в разделе «Видео».';
            }
            return $file;
        });
    }
}

add_action('init', static function () {
    foreach (['thumb' => 360, 'card' => 800, 'large' => 1600] as $name => $width) {
        add_image_size('vdc-' . $name, $width, 0, false);
    }
});

// Archive imports only generate the three public variants. Reuse them in the
// standard editor and media grid instead of downloading full-size photos there.
add_filter('image_downsize', static function ($result, $id, $size) {
    $sizes = ['thumbnail' => 'vdc-thumb', 'medium' => 'vdc-card', 'medium_large' => 'vdc-card', 'large' => 'vdc-large'];
    if (!$result && is_string($size) && isset($sizes[$size])) {
        $meta = wp_get_attachment_metadata($id);
        if (empty($meta['sizes'][$size]) && !empty($meta['sizes'][$sizes[$size]])) {
            return image_downsize($id, $sizes[$size]);
        }
    }
    return $result;
}, 10, 3);

// Keep one server-side image pipeline for the media library, REST and imports.
add_filter('wp_client_side_media_processing_enabled', '__return_false');

/** The private volume must be independent of both WordPress and the web root. */
function vdc_media_root(): string {
    static $root;
    if (isset($root)) {
        return $root;
    }
    $dir = defined('VDC_PRIVATE_DIR') ? VDC_PRIVATE_DIR : getenv('VDC_PRIVATE_DIR');
    if (!$dir || !preg_match('~^(?:[A-Za-z]:)?/~', wp_normalize_path($dir)) || !is_dir($dir) || !realpath($dir)) {
        return $root = '';
    }
    $path = untrailingslashit(wp_normalize_path(realpath($dir)));
    $public = [ABSPATH, WP_CONTENT_DIR, $_SERVER['DOCUMENT_ROOT'] ?? ''];
    foreach (array_filter($public) as $web) {
        $web = trailingslashit(wp_normalize_path(realpath($web) ?: $web));
        if (str_starts_with(strtolower($path . '/'), strtolower($web))) {
            return $root = '';
        }
    }
    return $root = $path;
}

add_filter('upload_dir', static function ($uploads) {
    $root = vdc_media_root();
    if (!$root) {
        $uploads['error'] = 'Проверьте VDC_PRIVATE_DIR. Нужен отдельный каталог вне сайта.';
        return $uploads;
    }
    // Keep an explicit namespace in _wp_attached_file to distinguish old installations.
    $uploads['subdir'] = '/library' . $uploads['subdir'];
    $uploads['basedir'] = $root;
    $uploads['baseurl'] = home_url('/vdc-file');
    $uploads['path'] = $root . $uploads['subdir'];
    $uploads['url'] = $uploads['baseurl'] . $uploads['subdir'];
    return $uploads;
}, 100);

// Installations which had legacy public uploads keep their original URLs and paths.
function vdc_legacy_upload(int $id): string {
    $file = (string) get_post_meta($id, '_wp_attached_file', true);
    return $file && !str_starts_with($file, 'library/')
        && !preg_match('~^(?:[A-Za-z]:)?/~', wp_normalize_path($file)) ? $file : '';
}

add_filter('get_attached_file', static function ($path, $id) {
    $old = vdc_legacy_upload($id);
    return $old ? _wp_upload_dir()['basedir'] . '/' . $old : $path;
}, 10, 2);

add_filter('wp_get_attachment_url', static function ($url, $id) {
    $old = vdc_legacy_upload($id);
    return $old ? _wp_upload_dir()['baseurl'] . '/' . $old : $url;
}, 10, 2);

add_filter('wp_calculate_image_srcset', static function ($sources, $size, $src, $meta, $id) {
    if ($id && vdc_legacy_upload($id)) {
        $base = _wp_upload_dir()['baseurl'];
        foreach ($sources as &$entry) {
            $entry['url'] = str_replace(home_url('/vdc-file'), $base, $entry['url']);
        }
    }
    return $sources;
}, 10, 5);

/** Re-encode the working copy before generating thumbnails, including the full size. */
function vdc_media_sanitize(string $file): true|WP_Error {
    $type = wp_get_image_mime($file);
    if (!in_array($type, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        return new WP_Error('vdc_format', 'Для фотографий выберите JPEG, PNG или WebP.');
    }
    // GD writes the decoded pixels without copying camera, GPS or XMP metadata.
    $gd = static fn() => ['WP_Image_Editor_GD'];
    add_filter('wp_image_editors', $gd, 99);
    try {
        $image = wp_get_image_editor($file);
    } finally {
        remove_filter('wp_image_editors', $gd, 99);
    }
    if (is_wp_error($image)) {
        return $image;
    }
    $rotate = $image->maybe_exif_rotate();
    if (is_wp_error($rotate)) {
        return $rotate;
    }
    $image->set_quality(94);
    $saved = $image->save($file, $type);
    if (is_wp_error($saved)) {
        return $saved;
    }
    clearstatcache(true, $file);
    if (realpath($saved['path']) !== realpath($file) || !filesize($file) || wp_get_image_mime($file) !== $type) {
        return new WP_Error('vdc_encode', 'Не удалось подготовить фотографию.');
    }
    return true;
}

add_filter('wp_handle_upload', static function ($upload) {
    if (empty($upload['file']) || !str_starts_with($upload['type'] ?? '', 'image/')) {
        return $upload;
    }
    $result = vdc_media_sanitize($upload['file']);
    if (is_wp_error($result)) {
        wp_delete_file($upload['file']);
        return ['error' => $result->get_error_message()];
    }
    return $upload;
});

function vdc_media_document(int $id): bool {
    return in_array(get_post_mime_type($id), [
        'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ], true);
}

add_action('add_attachment', static function ($id) {
    if (vdc_media_document($id)) {
        update_post_meta($id, '_vdc_document', 1);
    }
});

function vdc_media_controls(int $id): array {
    $options = ['_vdc_hidden' => 'Закрыть доступ по ссылке и во всех материалах'];
    if (vdc_media_document($id) || get_post_mime_type($id) === 'video/mp4') {
        $options['_vdc_approved'] = 'Разрешить публикацию файла';
    }
    return $options;
}

add_filter('attachment_fields_to_edit', static function ($fields, $post) {
    $id = $post->ID;
    if (!current_user_can('manage_options') || vdc_legacy_upload($id)) {
        return $fields;
    }
    foreach (vdc_media_controls($id) as $key => $label) {
        $name = 'attachments[' . $id . '][' . $key . ']';
        // The WordPress media modal skips field IDs starting with an underscore.
        $fields[ltrim($key, '_')] = [
            'label' => $label,
            'input' => 'html',
            'html' => '<input type="hidden" name="' . $name . '" value="0">'
                . '<input type="checkbox" name="' . $name . '" value="1" aria-label="' . esc_attr($label)
                . '"' . checked('1', get_post_meta($id, $key, true), false) . '>',
        ];
    }
    return $fields;
}, 10, 2);

add_filter('attachment_fields_to_save', static function ($post, $input) {
    $id = (int) $post['ID'];
    if (current_user_can('manage_options') && current_user_can('edit_post', $id)) {
        foreach (vdc_media_controls($id) as $key => $label) {
            if (isset($input[$key])) {
                update_post_meta($id, $key, $input[$key] === '1' ? 1 : 0);
            }
        }
    }
    return $post;
}, 10, 2);
