<?php
defined('ABSPATH') || exit;

/** Search classification is independent of the upload date and parent post. */
function vdc_photo_labels(): array {
    return [
        'photoYear'=>['Год съёмки', null],
        'photoSeason'=>['Сезон', ['winter'=>'Зима','spring'=>'Весна','summer'=>'Лето','autumn'=>'Осень']],
        'photoProgram'=>['Программа', vdc_admin_choices('vdc_program')],
        'photoCourse'=>['Занятия', vdc_admin_choices('vdc_course')],
    ];
}

function vdc_photo_control(string $key, string $label, ?array $options, $value, string $name = ''): string {
    $attr = ' aria-label="'.esc_attr($label).'" data-photo-filter="'.esc_attr($key).'"';
    if ($name) {
        $attr .= ' name="'.esc_attr($name).'"';
    }
    if ($options === null) {
        return '<input type="number" min="1900" max="9999" class="small-text" placeholder="Год"'.
            $attr.' value="'.esc_attr($value).'">';
    }
    return '<select'.$attr.'>'.vdc_admin_options($options, $value, $label).'</select>';
}

function vdc_photo_filters(bool $for_list): void {
    echo '<div class="vdc-filters">';
    foreach (vdc_photo_labels() as $key => [$label, $options]) {
        $name = $for_list ? 'vdc_photo['.$key.']' : '';
        $raw = $for_list ? ($_GET['vdc_photo'][$key] ?? '') : '';
        echo vdc_photo_control($key, $label, $options, is_scalar($raw) ? $raw : '', $name);
    }
    echo '</div>';
}

function vdc_photo_tags(array $input): array {
    $valid = [];
    foreach (vdc_photo_labels() as $key => [, $options]) {
        $value = $input[$key] ?? null;
        if (!is_scalar($value)) {
            continue;
        }
        if ($value === '') {
            $valid[$key] = '';
        } elseif ($options === null) {
            if (preg_match('/^[0-9]{4}$/D', $value) && (int)$value >= 1900) {
                $valid[$key] = (string)(int)$value;
            }
        } elseif (isset($options[$value])) {
            $valid[$key] = (string)$value;
        }
    }
    return $valid;
}

function vdc_photo_save(int $id, array $tags): void {
    if (!current_user_can('edit_post', $id) || !wp_attachment_is_image($id)) {
        return;
    }
    foreach ($tags as $key => $value) {
        if ($value === '') {
            delete_post_meta($id, '_vdc_'.$key);
        } else {
            update_post_meta($id, '_vdc_'.$key, $value);
        }
    }
}

add_filter('attachment_fields_to_edit', static function ($fields, $post) {
    if (wp_attachment_is_image($post->ID) && current_user_can('edit_post', $post->ID)) {
        foreach (vdc_photo_labels() as $key => [$label, $choices]) {
            $value = get_post_meta($post->ID, '_vdc_'.$key, true);
            $name = 'attachments['.$post->ID.']['.$key.']';
            $fields[$key] = ['label'=>$label, 'input'=>'html',
                'html'=>vdc_photo_control($key, $label, $choices, $value, $name)];
        }
    }
    return $fields;
}, 10, 2);

add_filter('attachment_fields_to_save', static function ($post, $input) {
    vdc_photo_save((int)$post['ID'], vdc_photo_tags($input));
    return $post;
}, 10, 2);

add_filter('wp_prepare_attachment_for_js', static function ($response, $attachment) {
    if (is_array($response) && function_exists('vdc_media_public') && current_user_can('upload_files')) {
        $response['vdcPrivate'] = !vdc_media_public($attachment->ID);
    }
    return $response;
}, 10, 2);

function vdc_photo_query(array $input, array $filters = []): array {
    foreach (array_filter(vdc_photo_tags($input)) as $key => $value) {
        $filters[] = ['key'=>'_vdc_'.$key, 'value'=>$value];
    }
    return $filters;
}

add_filter('ajax_query_attachments_args', static function ($query) {
    $input = $_REQUEST['query']['vdc_photo'] ?? [];
    if (is_array($input) && $input) {
        $query['meta_query'] = vdc_photo_query($input, $query['meta_query'] ?? []);
    }
    return $query;
});

add_action('restrict_manage_posts', static function ($type, $which) {
    if ($type === 'attachment' && in_array($which, ['top','bar'], true)) {
        vdc_photo_filters(true);
    }
}, 10, 2);

add_action('pre_get_posts', static function (WP_Query $query) {
    if (is_admin() && $query->is_main_query() && $query->get('post_type') === 'attachment' && !empty($_GET['vdc_photo'])) {
        $query->set('meta_query', vdc_photo_query((array)$_GET['vdc_photo'], (array)$query->get('meta_query', [])));
    }
});

add_filter('bulk_actions-upload', static function ($actions) {
    $actions['vdc_label_photos'] = 'Назначить выбранные фильтры как метки';
    return $actions;
});

// WordPress verifies the bulk-media nonce before invoking this action.
add_filter('handle_bulk_actions-upload', static function ($location, $action, $ids) {
    if ($action !== 'vdc_label_photos') {
        return $location;
    }
    $tags = array_filter(vdc_photo_tags((array)($_REQUEST['vdc_photo'] ?? [])));
    if (!$tags) {
        vdc_admin_error('Выберите год съёмки, сезон, программу или занятия перед назначением меток.');
    }
    $count = 0;
    foreach ($ids as $id) {
        if (wp_attachment_is_image($id) && current_user_can('edit_post', $id)) {
            vdc_photo_save((int)$id, $tags);
            ++$count;
        }
    }
    return add_query_arg('vdc_tagged', $count, $location);
}, 10, 3);

add_action('admin_notices', static function () {
    if (get_current_screen()?->id === 'upload' && isset($_GET['vdc_tagged'])) {
        echo '<div class="notice notice-success is-dismissible"><p>Фотографий с назначенными метками — '.
            absint($_GET['vdc_tagged']).'.</p></div>';
    }
});
