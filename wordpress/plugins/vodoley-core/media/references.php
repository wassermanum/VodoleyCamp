<?php
defined('ABSPATH') || exit;

/** Match only attachment fields. A coincidentally equal price, year or team ID cannot publish a file. */
function vdc_media_fields(array $fields): array {
    $ids = [
        $fields['cover'] ?? 0, $fields['portrait'] ?? 0, $fields['clip'] ?? 0,
    ];
    foreach (['images', 'gallery', 'documents'] as $name) {
        $ids = array_merge($ids, (array) ($fields[$name] ?? []));
    }
    foreach ($fields['photos'] ?? [] as $row) {
        $ids[] = $row['file'] ?? 0;
    }
    foreach ($fields['activities'] ?? [] as $row) {
        $ids[] = $row['image'] ?? 0;
    }
    return $ids;
}

function vdc_media_blocks(array $blocks): array {
    $ids = [];
    foreach ($blocks as $block) {
        $attributes = $block['attrs'] ?? [];
        switch ($block['blockName']) {
            case 'core/gallery':
                $ids = array_merge($ids, (array) ($attributes['ids'] ?? []));
                break;
            case 'core/image':
            case 'core/file':
            case 'core/cover':
            case 'core/video':
                $ids[] = $attributes['id'] ?? 0;
                break;
            case 'core/media-text':
                $ids[] = $attributes['mediaId'] ?? 0;
                break;
        }
        if ($block['innerBlocks']) {
            $ids = array_merge($ids, vdc_media_blocks($block['innerBlocks']));
        }
    }
    return $ids;
}

/** Read persisted content only, never preview values or pending edits. */
function vdc_media_references(WP_Post $owner): array {
    $id = $owner->ID;
    $ids = vdc_media_fields(vdc_fields($id));
    $ids[] = get_post_meta($id, '_thumbnail_id', true);
    $html = $owner->post_content;
    if (has_blocks($html)) {
        $ids = array_merge($ids, vdc_media_blocks(parse_blocks($html)));
    }
    if (str_contains($html, '[gallery')) {
        preg_match_all('/' . get_shortcode_regex(['gallery']) . '/s', $html, $matches, PREG_SET_ORDER);
        foreach ($matches as $shortcode) {
            if ($shortcode[1] === '[' && $shortcode[6] === ']') {
                continue;
            }
            $args = shortcode_parse_atts($shortcode[3]);
            $explicit = $args['ids'] ?? $args['include'] ?? '';
            if ($explicit) {
                $ids = array_merge($ids, wp_parse_id_list($explicit));
            } elseif ((int) ($args['id'] ?? $id) === $id) {
                // A plain [gallery] explicitly displays this post's attached images.
                $ids = array_merge($ids, get_posts([
                    'post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image',
                    'post_parent' => $id, 'exclude' => wp_parse_id_list($args['exclude'] ?? ''),
                    'numberposts' => -1, 'fields' => 'ids',
                ]));
            }
        }
    }
    if (str_contains($html, '<')) {
        $tags = new WP_HTML_Tag_Processor($html);
        while ($tags->next_tag()) {
            // A leftover wp-image-N class after replacing the src is not a
            // reference. Classic and custom HTML must point at the actual file.
            foreach (['src', 'srcset', 'href', 'poster'] as $attr) {
                $url = $tags->get_attribute($attr);
                if (!is_string($url) || !str_contains($url, '/vdc-file/')) {
                    continue;
                }
                foreach ($attr === 'srcset' ? explode(',', $url) : [$url] as $entry) {
                    $relative = vdc_media_relative(strtok(trim($entry), " \t\r\n") ?: '');
                    if ($relative !== '') {
                        $ids[] = vdc_media_file_id($relative);
                    }
                }
            }
        }
    }
    $ids = array_filter($ids, static fn($value) => is_int($value) || (is_string($value) && ctype_digit($value)));
    return array_values(array_unique(array_filter(array_map('intval', $ids))));
}

/**
 * An inverted index using WordPress's indexed meta_key column. Keys belong to the
 * referencing post, so deleting the post also removes its links. No cached grants.
 */
function vdc_media_sync_keys(int $post_id, string $prefix, array $keys): void {
    $old = array_filter(get_post_custom_keys($post_id) ?: [], static fn($key) => str_starts_with($key, $prefix));
    foreach (array_diff($old, $keys) as $key) {
        delete_post_meta($post_id, $key);
    }
    foreach (array_diff($keys, $old) as $key) {
        add_post_meta($post_id, $key, 1, true);
    }
}

function vdc_media_reindex(int $id): void {
    $post = get_post($id);
    if (!$post || !in_array($post->post_type, vdc_types(), true)) {
        return;
    }
    $keys = array_map(static fn($attachment) => '_vdc_use_' . $attachment, vdc_media_references($post));
    vdc_media_sync_keys($id, '_vdc_use_', $keys);
}

add_action('save_post', 'vdc_media_reindex', 100);
add_action('add_attachment', static function ($id) {
    $parent = wp_get_post_parent_id($id);
    if ($parent) {
        vdc_media_reindex($parent);
    }
});
add_action('attachment_updated', static function ($id, $current, $previous) {
    if ($current->post_parent !== $previous->post_parent) {
        foreach (array_filter([$previous->post_parent, $current->post_parent]) as $parent) {
            vdc_media_reindex($parent);
        }
    }
}, 10, 3);
foreach (['added_post_meta', 'updated_post_meta', 'deleted_post_meta'] as $hook) {
    add_action($hook, static function ($meta_id, $id, $key) {
        if ($key === '_vdc' || $key === '_thumbnail_id') {
            vdc_media_reindex($id);
        } elseif ($key === '_wp_attached_file' || $key === '_wp_attachment_metadata') {
            $keys = array_map('vdc_media_file_key', vdc_media_files($id));
            vdc_media_sync_keys($id, '_vdc_file_', $keys);
        }
    }, 10, 3);
}

function vdc_media_owners(int $id): array {
    global $wpdb;
    return $wpdb->get_col($wpdb->prepare(
        "SELECT post_id FROM $wpdb->postmeta WHERE meta_key = %s",
        '_vdc_use_' . $id
    ));
}

function vdc_media_album_has_frame(int $owner_id): bool {
    foreach (vdc_fields($owner_id)['photos'] ?? [] as $row) {
        $file = (int) ($row['file'] ?? 0);
        if ($file && !get_post_meta($file, '_vdc_hidden', true) && get_post_type($file) === 'attachment'
            && get_post($file)->post_status !== 'trash' && wp_attachment_is_image($file)) {
            return true;
        }
    }
    return false;
}

/** Always check current publication and parent visibility, including after bulk edits. */
function vdc_media_public(int $id): bool {
    $attachment = $id > 0 ? get_post($id) : null;
    if (!$attachment || $attachment->post_type !== 'attachment' || $attachment->post_status === 'trash'
        || get_post_meta($id, '_vdc_hidden', true)) {
        return false;
    }
    if (vdc_media_document($id)) {
        return get_post_meta($id, '_vdc_document', true) && get_post_meta($id, '_vdc_approved', true);
    }
    if (get_post_mime_type($id) === 'video/mp4' && !get_post_meta($id, '_vdc_approved', true)) {
        return false;
    }
    foreach (vdc_media_owners($id) as $owner_id) {
        $owner = get_post($owner_id);
        if ($owner && vdc_visible($owner->ID)
            && ($owner->post_type !== 'vdc_album' || vdc_media_album_has_frame($owner->ID))
            && in_array($id, vdc_media_references($owner), true)) {
            return true;
        }
    }
    return false;
}

// Drafts do not grant read access but still protect their files from deletion.
foreach (['pre_trash_post', 'pre_delete_attachment'] as $hook) {
    add_filter($hook, static function ($result, $post) {
        if ($post->post_type === 'attachment' && vdc_media_owners($post->ID)) {
            return false;
        }
        return $result;
    }, 10, 2);
}
