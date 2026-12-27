<?php
defined('ABSPATH') || exit;

function vdc_admin_integer($raw, string $label, int $min = PHP_INT_MIN, int $max = PHP_INT_MAX): ?int {
    if ($raw === '' || $raw === null) {
        return null;
    }
    if (filter_var($raw, FILTER_VALIDATE_INT) === false || (int)$raw < $min || (int)$raw > $max) {
        throw new InvalidArgumentException('Проверьте поле «'.$label.'». Требуется целое число в допустимых пределах.');
    }
    return (int)$raw;
}

function vdc_admin_url(string $raw, string $label, bool $https = true): string {
    $parts = wp_parse_url($raw);
    if (empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])
        || !in_array(strtolower($parts['scheme'] ?? ''), $https ? ['https'] : ['https','http'], true)
        || strpbrk($raw, " \t\r\n\\") !== false || !esc_url_raw($raw)) {
        throw new InvalidArgumentException('Проверьте адрес в поле «'.$label.'». Укажите полную ссылку, например https://example.org/.');
    }
    return esc_url_raw($raw);
}

function vdc_admin_media_id($raw, string $kind, string $label): int {
    $id = vdc_admin_integer($raw, $label, 1);
    $mime = $id ? get_post_mime_type($id) : '';
    $allowed = match ($kind) {
        'documents'=>['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        'clip'=>['video/mp4'],
        default=>['image/jpeg','image/webp','image/png'],
    };
    if (!$id || get_post_type($id) !== 'attachment' || get_post_status($id) === 'trash' || !in_array($mime, $allowed, true)) {
        throw new InvalidArgumentException('В поле «'.$label.'» выбран неподходящий или удалённый файл.');
    }
    return $id;
}

/** Repeated media data is a JSON field, so a large album cannot exhaust max_input_vars. */
function vdc_admin_files($raw, string $kind, string $label): array {
    $items = is_string($raw) ? json_decode($raw, true) : $raw;
    if (!is_array($items) || !array_is_list($items)) {
        throw new InvalidArgumentException('Не удалось прочитать список «'.$label.'». Обновите страницу и повторите выбор.');
    }
    $result = [];
    foreach ($items as $item) {
        $id = vdc_admin_media_id($kind === 'photos' ? ($item['file'] ?? null) : $item, $kind, $label);
        if (isset($result[$id])) {
            throw new InvalidArgumentException('В списке «'.$label.'» один файл добавлен дважды.');
        }
        $result[$id] = $kind === 'photos'
            ? ['file'=>$id, 'caption'=>sanitize_text_field($item['caption'] ?? '')]
            : $id;
    }
    return array_values($result);
}

function vdc_admin_parse(array $schema, array $input, array $previous, bool $publishing): array {
    $fields = $previous;
    foreach ($schema as $key => $field) {
        if (!empty($field['admin']) && !current_user_can('manage_options')) {
            if (!array_key_exists($key, $fields) && isset($field['default'])) {
                $fields[$key] = $field['default'];
            }
            continue;
        }
        [$type, $label] = $field;
        $raw = $input[$key] ?? null;
        if ($type === 'check') {
            $fields[$key] = $raw === '1' || $raw === 1;
            continue;
        }
        if ($type === 'rows') {
            $fields[$key] = [];
            foreach ((array)$raw as $row) {
                if (!is_array($row)) {
                    throw new InvalidArgumentException('Проверьте список «'.$label.'».');
                }
                if (array_filter($row)) {
                    $fields[$key][] = vdc_admin_parse($field[2], $row, [], $publishing);
                }
            }
            continue;
        }
        if (!array_key_exists($key, $input)) {
            // Partial requests never clear a whole tab of fields by accident.
            if (array_key_exists($key, $fields)) {
                $raw = $fields[$key];
            } else {
                $raw = $field['default'] ?? null;
            }
        }
        if (in_array($type, ['images','photos','documents'], true)) {
            $fields[$key] = vdc_admin_files($raw ?? [], $type, $label);
            continue;
        }
        if ($raw !== null && !is_scalar($raw)) {
            throw new InvalidArgumentException('Проверьте поле «'.$label.'».');
        }
        $text = trim((string)$raw);
        if ($text === '' || ($text === '0' && in_array($type, ['relation','image','clip'], true))) {
            if ($publishing && !empty($field['required'])) {
                throw new InvalidArgumentException('Для публикации заполните поле «'.$label.'».');
            }
            $fields[$key] = null;
            continue;
        }
        $invalid = new InvalidArgumentException('Проверьте значение поля «'.$label.'».');
        switch ($type) {
            case 'integer':
                $value = vdc_admin_integer($text, $label, $field['min'] ?? PHP_INT_MIN, $field['max'] ?? PHP_INT_MAX);
                break;
            case 'select':
                if (!isset($field[2][$text])) {
                    throw $invalid;
                }
                $value = $text;
                break;
            case 'relation':
                $value = vdc_admin_integer($text, $label, 1);
                if (get_post_type($value) !== $field[2] || in_array(get_post_status($value), ['trash','auto-draft'], true)) {
                    throw $invalid;
                }
                break;
            case 'image':
            case 'clip':
                $value = vdc_admin_media_id($text, $type, $label);
                break;
            case 'date':
                $date = DateTimeImmutable::createFromFormat('!Y-m-d', $text);
                if (!$date || $date->format('Y-m-d') !== $text) {
                    throw $invalid;
                }
                $value = $text;
                break;
            case 'timezone':
                if (!in_array($text, timezone_identifiers_list(), true)) {
                    throw $invalid;
                }
                $value = $text;
                break;
            case 'area':
                $value = sanitize_textarea_field($text);
                break;
            case 'rich':
                $value = vdc_rich_clean($text);
                if (!preg_match('/\S/u', vdc_rich_text($value))) $value = '';
                break;
            case 'url':
            case 'website':
                $value = vdc_admin_url($text, $label, $type === 'url');
                break;
            case 'email':
                if (!is_email($text)) {
                    throw $invalid;
                }
                $value = sanitize_email($text);
                break;
            case 'path':
                if (!preg_match('~^/(?!/)[\p{L}\d/?&=#._%-]*$~uD', $text)) {
                    throw new InvalidArgumentException('Укажите внутренний путь от корня сайта, например /sessions.');
                }
                $value = $text;
                break;
            default:
                $value = sanitize_text_field($text);
        }
        if ($publishing && !empty($field['required']) && $value === '') {
            throw $invalid;
        }
        $fields[$key] = $value;
    }
    return $fields;
}

function vdc_admin_session(int $id, array $fields, array $previous, bool $publishing): array {
    $start = $fields['startDay'] ?? null;
    $end = $fields['endDay'] ?? null;
    $dated = $start || $end;
    $venue = $fields['venue'] ?? null;
    $status = $fields['enrollment'] ?? null;
    $min = $fields['minAge'] ?? null;
    $max = $fields['maxAge'] ?? null;
    if ($start && $end) {
        if ($end < $start) {
            throw new InvalidArgumentException('Окончание смены не может быть раньше начала.');
        }
        $fields['plannedYear'] = null;
    }
    if ($min !== null && $max !== null && $max < $min) {
        throw new InvalidArgumentException('Максимальный возраст меньше минимального.');
    }
    if ($publishing) {
        if (empty($fields['program']) || get_post_status($fields['program']) !== 'publish') {
            throw new InvalidArgumentException('Сначала опубликуйте выбранную программу.');
        }
        if ($dated && (!$start || !$end || !$venue)) {
            throw new InvalidArgumentException('Для смены с датами нужны начало, окончание и место проведения.');
        }
        if (!$dated && (empty($fields['plannedYear']) || !in_array($status, ['announced','cancelled'], true))) {
            throw new InvalidArgumentException('Для смены без дат нужны год анонса и статус «Анонсирован» или «Отменён».');
        }
        if (($dated || $min !== null || $max !== null) && ($min === null || $max === null)) {
            throw new InvalidArgumentException('Укажите обе границы возраста участников.');
        }
        if ($status === 'open' && empty($fields['bookingURL'])) {
            throw new InvalidArgumentException('Для открытой записи укажите HTTPS-ссылку на форму или консультацию.');
        }
    }
    $fields['timeZone'] = ($fields['timeZone'] ?? '') ?: 'Europe/Moscow';
    if ($venue && ($venue !== ($previous['venue'] ?? 0) || empty($previous['venueTitle']))) {
        $fields['venueTitle'] = get_post_field('post_title', $venue, 'raw');
        $fields['venueLocality'] = vdc_fields($venue)['locality'] ?? '';
    } elseif (!$venue) {
        unset($fields['venueTitle'], $fields['venueLocality']);
    }
    if (!empty($previous['program']) && $previous['program'] !== $fields['program']) {
        foreach (array_keys(vdc_admin_choices('vdc_album')) as $album) {
            if ((int)(vdc_fields($album)['session'] ?? 0) === $id) {
                throw new InvalidArgumentException('Сначала отвяжите фотоальбомы от этой смены, затем смените программу.');
            }
        }
    }
    return $fields;
}

function vdc_admin_album(array $fields, bool $publishing): array {
    $program = $fields['program'] ?? null;
    $session = $fields['session'] ?? null;
    if ($fields['general'] && ($program || $session)) {
        throw new InvalidArgumentException('У общего альбома уберите ссылки на программу и смену.');
    }
    if ($session && (!$program || (int)(vdc_fields($session)['program'] ?? 0) !== $program)) {
        throw new InvalidArgumentException('Выберите смену указанной программы.');
    }
    if ($publishing && !$fields['general'] && (!$program || get_post_status($program) !== 'publish')) {
        throw new InvalidArgumentException('Выберите опубликованную программу или отметьте «Общий альбом».');
    }
    if (empty($fields['cover']) && !empty($fields['photos'])) {
        $fields['cover'] = $fields['photos'][0]['file'];
    }
    return $fields;
}

function vdc_admin_error(string $message, int $status = 422): never {
    wp_die(esc_html($message), 'Изменения не сохранены', ['response'=>$status, 'back_link'=>true]);
    exit;
}

/** Keep published URL components stable, including after a return to draft. */
add_filter('wp_insert_post_data', static function ($data, $postarr) {
    $id = (int)($postarr['ID'] ?? 0);
    $type = $data['post_type'];
    if (!$id || !in_array($type, ['vdc_person','vdc_program','vdc_album','vdc_course','post','page'], true)
        || in_array($data['post_status'], ['trash','auto-draft'], true)) {
        return $data;
    }
    $slug = get_post_meta($id, '_vdc_fixed_slug', true);
    if (!$slug && get_post_status($id) === 'publish') {
        $slug = get_post_field('post_name', $id, 'raw');
    }
    if ($slug) {
        if (wp_unique_post_slug($slug, $id, $data['post_status'], $type, (int)$data['post_parent']) !== $slug) {
            vdc_admin_error('Прежний адрес уже занят. Проверьте адреса и перенаправления перед восстановлением.', 409);
        }
        $data['post_name'] = $slug;
    } elseif (isset($_POST['vdc_nonce'])) {
        $name = rawurldecode($data['post_name'] ?: $data['post_title']);
        if (preg_match('/[а-яё]/iu', $name)) {
            $chars = preg_split('//u', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя', -1, PREG_SPLIT_NO_EMPTY);
            $codes = explode(' ', 'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch  y  e yu ya');
            $table = array_combine($chars, $codes);
            $capitals = preg_split('//u', 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ', -1, PREG_SPLIT_NO_EMPTY);
            $latin = strtolower(strtr($name, $table + array_combine($capitals, $codes)));
            $base = trim(substr(preg_replace('/[^a-z0-9]+/', '-', $latin), 0, 84), '-');
            $data['post_name'] = wp_unique_post_slug($base ?: 'page-'.$id, $id, $data['post_status'], $type, (int)$data['post_parent']);
        }
    }
    return $data;
}, 12, 2);

/** Validate before WordPress writes a public post, save meta before revision creation. */
add_filter('wp_insert_post_data', static function ($data, $postarr) {
    $id = (int)($postarr['ID'] ?? 0);
    $type = $data['post_type'];
    if (!$id || (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) || !($groups = vdc_admin_schema($type))) {
        return $data;
    }
    if (!isset($_POST['vdc_nonce']) || $id !== (int)($_POST['post_ID'] ?? 0)) {
        if (is_admin() && str_starts_with($type, 'vdc_')
            && in_array($data['post_status'], ['publish','future'], true)
            && !in_array(get_post_status($id), ['publish','future','trash'], true)) {
            vdc_admin_error('Откройте полную форму проекта, чтобы проверить условия и опубликовать его.');
        }
        return $data;
    }
    if (!wp_verify_nonce(wp_unslash($_POST['vdc_nonce']), 'vdc_edit_'.$id) || !current_user_can('edit_post', $id)
        || ($type === 'vdc_settings' && !current_user_can('manage_options'))) {
        vdc_admin_error('Обновите страницу и проверьте свои права на редактирование.', 403);
    }
    if (empty($_POST['vdc_complete']) || !is_array($_POST['vdc'] ?? null)) {
        vdc_admin_error('Получены не все поля. Проверьте лимиты PHP max_input_vars и post_max_size.');
    }
    // Classic autosave writes a draft author's title/body and previews save the draft in-place.
    // For a live post we must prevent an older edit overwriting a concurrent price update.
    if (!in_array(get_post_status($id), ['auto-draft','draft'], true)
        && !hash_equals(vdc_terms_version($id), (string)($_POST['vdc_version'] ?? ''))) {
        vdc_admin_error('Запись уже изменилась. Откройте свежую версию и сверьте свои изменения.', 409);
    }
    $publish = in_array($data['post_status'], ['publish','future','private'], true);
    $previous = vdc_fields($id);
    try {
        $fields = vdc_admin_parse(array_merge(...array_values($groups)), wp_unslash($_POST['vdc']), $previous, $publish);
        if ($type === 'page' && (get_post_status($id) === 'publish' || get_post_meta($id, '_vdc_fixed_slug', true))
            && isset($previous['section']) && $fields['section'] !== $previous['section']) {
            throw new InvalidArgumentException('Раздел опубликованной страницы закреплён. Для переноса нужен новый адрес и перенаправление.');
        }
        if ($type === 'vdc_session') {
            $fields = vdc_admin_session($id, $fields, $previous, $publish);
            if (trim($data['post_title']) === '' && !empty($fields['program'])) {
                $data['post_title'] = wp_slash($fields['edition'] ?: get_post_field('post_title', $fields['program'], 'raw'));
            }
        } elseif ($type === 'vdc_album') {
            $fields = vdc_admin_album($fields, $publish);
        }
        if ($publish && trim($data['post_title']) === '' && $type !== 'vdc_settings') {
            throw new InvalidArgumentException('Для публикации укажите заголовок.');
        }
        if ($type === 'post') {
            $fields['publishedAt'] = mysql2date('c', $data['post_date'], false);
        }
    } catch (InvalidArgumentException $error) {
        vdc_admin_error($error->getMessage());
    }
    $GLOBALS['vdc_validated'][$id] = $fields;
    return $data;
}, 15, 2);

// Classic preview stores the author's private revision. Do not copy arbitrary
// protected meta from a raw request into a revision that may later be restored.
add_action('wp_creating_autosave', static function ($autosave) {
    $id = (int)$autosave['post_parent'];
    $type = get_post_type($id);
    if (!$type || !($groups = vdc_admin_schema($type))) {
        return;
    }
    unset($_POST['_vdc'], $_POST['data']['wp_autosave']['_vdc']);
    if (empty($_POST['vdc_nonce']) || empty($_POST['vdc_complete']) || !is_array($_POST['vdc'] ?? null)
        || !wp_verify_nonce(wp_unslash($_POST['vdc_nonce']), 'vdc_edit_'.$id) || !current_user_can('edit_post', $id)) {
        return;
    }
    try {
        $fields = vdc_admin_parse(array_merge(...array_values($groups)), wp_unslash($_POST['vdc']), vdc_fields($id), false);
        if ($type === 'vdc_review' && !current_user_can('manage_options')) {
            $fields['approved'] = false;
        }
        update_metadata('post', (int)$autosave['ID'], '_vdc', wp_slash($fields));
    } catch (InvalidArgumentException $error) {
        vdc_admin_error($error->getMessage());
    }
}, 5);

add_action('save_post', static function ($id, $post) {
    if ($post->post_type === 'revision' || (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE)) {
        return;
    }
    if ($post->post_status === 'publish' && $post->post_name
        && in_array($post->post_type, ['vdc_person','vdc_program','vdc_album','vdc_course','post','page'], true)) {
        add_post_meta($id, '_vdc_fixed_slug', $post->post_name, true);
    }
    $fields = $GLOBALS['vdc_validated'][$id] ?? null;
    unset($GLOBALS['vdc_validated'][$id]);
    // Include quick edits made outside the full form.
    if ($post->post_type === 'vdc_review' && is_user_logged_in() && !current_user_can('manage_options')) {
        $fields ??= vdc_fields($id);
        $fields['approved'] = false;
    }
    if (is_array($fields)) {
        update_post_meta($id, '_vdc', wp_slash($fields));
    }
}, 10, 2);

// Core restores revisioned metadata after save_post. Keep administrative fields
// and the page's registered section outside an editor's rollback.
add_action('wp_restore_post_revision', static function ($id) {
    $type = get_post_type($id);
    if (!$type || !($groups = vdc_admin_schema($type))) {
        return;
    }
    $protected = $type === 'page' ? ['section'] : [];
    if (!current_user_can('manage_options')) {
        foreach (array_merge(...array_values($groups)) as $key => $field) {
            if (!empty($field['admin'])) {
                $protected[] = $key;
            }
        }
    }
    if ($protected) {
        $before = vdc_fields($id);
        add_action('wp_restore_post_revision', static function ($restored_id) use ($id, $protected, $before) {
            if ($restored_id !== $id) {
                return;
            }
            $fields = vdc_fields($id);
            foreach ($protected as $key) {
                if (array_key_exists($key, $before)) {
                    $fields[$key] = $before[$key];
                } else {
                    unset($fields[$key]);
                }
            }
            update_post_meta($id, '_vdc', wp_slash($fields));
        }, 15);
    }
}, 5);
