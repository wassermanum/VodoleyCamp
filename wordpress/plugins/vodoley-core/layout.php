<?php
/** Per-project code has its own lifecycle, independent of post autosaves and revisions. */
defined('ABSPATH') || exit;

const VDC_LAYOUT_EMPTY = ['enabled'=>false, 'html'=>'', 'css'=>'', 'js'=>''];

function vdc_can_layout(int $id): bool {
    return $id > 0 && in_array(get_post_type($id), ['vdc_session', 'vdc_course'], true)
        && current_user_can('edit_post', $id) && current_user_can('manage_options')
        && current_user_can('unfiltered_html');
}

function vdc_layout_state(int $id): array {
    $value = get_post_meta($id, '_vdc_layout', true);
    $state = is_array($value) ? $value : [];
    $state['version'] = hash('sha256', serialize($value));
    return $state + ['live'=>VDC_LAYOUT_EMPTY, 'draft'=>null, 'history'=>[]];
}

/** Only the administrator can supply executable code. Project fields are always data. */
function vdc_layout_read(int $id): array {
    if (!vdc_can_layout($id) || (int)($_POST['post_ID'] ?? 0) !== $id
        || !is_string($_POST['vdc_layout_nonce'] ?? null)
        || !wp_verify_nonce(wp_unslash($_POST['vdc_layout_nonce']), 'vdc_layout_'.$id)) {
        throw new InvalidArgumentException('Нет доступа к вёрстке. Проверьте права и обновите страницу.', 403);
    }
    if (empty($_POST['vdc_layout_complete']) || !is_array($_POST['vdc_layout'] ?? null)) {
        throw new InvalidArgumentException('Получены не все поля вёрстки. Проверьте лимиты PHP.', 422);
    }
    if (!is_string($_POST['vdc_layout_version'] ?? null)
        || !hash_equals(vdc_layout_state($id)['version'], $_POST['vdc_layout_version'])) {
        throw new InvalidArgumentException('Вёрстка уже изменилась. Скопируйте свой код и откройте свежую версию записи.', 409);
    }
    $fields = wp_unslash($_POST['vdc_layout']);
    if (!in_array($fields['enabled'] ?? null, ['0','1',0,1], true)) {
        throw new InvalidArgumentException('Выберите режим вёрстки страницы.', 422);
    }
    $code = ['enabled'=>(bool)$fields['enabled']];
    foreach (['html','css','js'] as $name) {
        $text = $fields[$name] ?? null;
        if (!is_string($text) || strlen($text) > 262144 || str_contains($text, "\0") || !preg_match('//u', $text)) {
            throw new InvalidArgumentException('Проверьте поле '.strtoupper($name).'. Лимит каждой вкладки — 256 КБ в UTF-8.', 422);
        }
        $code[$name] = str_replace(["\r\n", "\r"], "\n", $text);
    }
    if ($code['enabled'] && trim($code['html']) === '') {
        throw new InvalidArgumentException('Для своей вёрстки добавьте HTML или выберите обычное оформление.', 422);
    }
    if (preg_match('~<\?(?:php\b|=)|<\s*/?\s*(?:script|style|html|head|body|base|meta)\b~i', $code['html'])) {
        throw new InvalidArgumentException('Оставьте в HTML только содержимое страницы без PHP, шапки документа и тегов script и style. Для CSS и JavaScript есть отдельные вкладки.', 422);
    }
    if (preg_match('~</?style\b~i', $code['css']) || preg_match('~</?script\b~i', $code['js'])) {
        throw new InvalidArgumentException('Вставьте CSS и JavaScript без тегов style и script.', 422);
    }
    return $code;
}

function vdc_layout_store(int $id, array $code, bool $draft): void {
    $state = vdc_layout_state($id);
    if (!vdc_can_layout($id)) throw new InvalidArgumentException('Нет доступа к вёрстке.', 403);
    if (!hash_equals($state['version'], (string)($_POST['vdc_layout_version'] ?? ''))) {
        throw new InvalidArgumentException('Вёрстка уже изменилась. Обновите страницу.', 409);
    }
    $previous = get_post_meta($id, '_vdc_layout', true);
    unset($state['version']);
    if ($draft) {
        if ($state['draft'] === $code) return;
        $state['draft'] = $code;
    } else {
        if ($state['live'] === $code) return;
        if ($state['live'] !== VDC_LAYOUT_EMPTY) {
            array_unshift($state['history'], $state['live'] + ['date'=>wp_date('d.m.Y H:i:s')]);
            $state['history'] = array_slice($state['history'], 0, 5);
        }
        $state['live'] = $code;
        if ($state['draft'] === $code) $state['draft'] = null;
    }
    // Keep code out of _vdc and the native revision stream. A content editor
    // restoring an old text must not be able to activate a script.
    $saved = $previous === ''
        ? add_post_meta($id, '_vdc_layout', wp_slash($state), true)
        : update_post_meta($id, '_vdc_layout', wp_slash($state), $previous);
    if (!$saved) throw new InvalidArgumentException('Не удалось сохранить вёрстку. Проверьте свежую версию записи.', 409);
    if (!$draft && get_post_status($id) === 'publish') vdc_queue_cache_purge();
}

add_action('wp_ajax_vdc_layout_draft', static function () {
    $id = absint($_POST['post_ID'] ?? 0);
    try {
        $code = vdc_layout_read($id);
        if (in_array(get_post_status($id), ['auto-draft', 'trash'], true)) {
            throw new InvalidArgumentException('Сначала сохраните саму запись как черновик.', 422);
        }
        vdc_layout_store($id, $code, true);
        wp_send_json_success(['version'=>vdc_layout_state($id)['version']]);
    } catch (InvalidArgumentException $e) {
        wp_send_json_error(['message'=>$e->getMessage()], $e->getCode() ?: 422);
    }
});

add_filter('wp_insert_post_data', static function ($data, $postarr) {
    $id = (int)($postarr['ID'] ?? 0);
    if (!$id || !in_array($data['post_type'], ['vdc_session','vdc_course'], true)
        || $id !== (int)($_POST['post_ID'] ?? 0) || !isset($_POST['vdc_layout_nonce'])
        || !empty($_POST['vdc_layout_keep_live'])
        || (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE)) return $data;
    try {
        $code = vdc_layout_read($id);
        if ($code !== vdc_layout_state($id)['live']) $GLOBALS['vdc_pending_layout'][$id] = $code;
    } catch (InvalidArgumentException $e) {
        vdc_admin_error($e->getMessage(), $e->getCode());
    }
    return $data;
}, 17, 2);

add_action('save_post', static function ($id) {
    if (!isset($GLOBALS['vdc_pending_layout'][$id])) return;
    $code = $GLOBALS['vdc_pending_layout'][$id];
    unset($GLOBALS['vdc_pending_layout'][$id]);
    try {
        vdc_layout_store($id, $code, false);
    } catch (InvalidArgumentException $e) {
        vdc_admin_error($e->getMessage(), $e->getCode());
    }
}, 12);

/** A POST preview never writes a draft, publishes code or loads another user's autosave. */
function vdc_layout_prepare_preview(int $id): void {
    if (!$id || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || ($GLOBALS['vdc_preview_id'] ?? 0) !== $id) {
        vdc_admin_error('Откройте предпросмотр из редактора проекта.', 403);
    }
    try {
        $code = vdc_layout_read($id);
        $post = get_post($id);
        $fields = vdc_fields($id);
        if (!empty($_POST['vdc_complete']) && is_array($_POST['vdc'] ?? null)) {
            $schema = array_merge(...array_values(vdc_admin_schema($post->post_type)));
            $fields = vdc_admin_parse($schema, wp_unslash($_POST['vdc']), $fields, false);
        }
        $GLOBALS['vdc_layout_preview'] = [
            'id'=>$id, 'layout'=>$code,
            'template'=>is_string($_POST['page_template'] ?? null) ? wp_unslash($_POST['page_template']) : null,
            'fields'=>$fields,
            'title'=>is_string($_POST['post_title'] ?? null) ? sanitize_text_field(wp_unslash($_POST['post_title'])) : $post->post_title,
            'body'=>is_string($_POST['content'] ?? null) ? wp_unslash($_POST['content']) : $post->post_content,
        ];
    } catch (InvalidArgumentException $e) {
        vdc_admin_error($e->getMessage(), $e->getCode() ?: 422);
    }
    vdc_no_page_cache();
    show_admin_bar(false);
    header('X-Robots-Tag: noindex, nofollow');
    header('Referrer-Policy: no-referrer');
}

function vdc_active_layout(int $id): ?array {
    $preview = $GLOBALS['vdc_layout_preview'] ?? null;
    $layout = $preview && $preview['id'] === $id ? $preview['layout'] : vdc_layout_state($id)['live'];
    return !empty($layout['enabled']) && trim($layout['html']) !== '' ? $layout : null;
}

/** Resolve only the documented project fields, and only in HTML text nodes. */
function vdc_layout_html(string $html, array $item): string {
    if ($item['collection'] === 'sessions') {
        $session = vdc_session($item);
        $data = ['title'=>$session['title'], 'dates'=>$session['period'], 'age'=>$session['age'],
            'price'=>$session['priceText'], 'places'=>$session['status'], 'status'=>$session['status']];
        $booking = $session['booking'];
    } elseif ($item['collection'] === 'courses') {
        $places = vdc_places($item['remainingPlaces'] ?? null);
        $data = [
            'title'=>function_exists('vdt_course_title') ? vdt_course_title($item) : $item['title'],
            'age'=>(function_exists('vdt_course_ages') ? vdt_course_ages($item) : '') ?: 'Возраст уточняется',
            'dates'=>trim($item['period'] ?? '') ?: 'Период уточняется',
            'price'=>trim($item['fee'] ?? '') ?: 'Стоимость уточняется',
            'places'=>$places, 'status'=>$places,
        ];
        $url = $item['url'] ?? '';
        $booking = ($item['remainingPlaces'] ?? null) !== 0 && wp_parse_url($url, PHP_URL_SCHEME) === 'https' ? $url : null;
    } else {
        return '';
    }
    $values = array_map('esc_html', $data);
    $values['booking'] = $booking ? '<a class="action" href="'.esc_url($booking).'">Записаться</a>' : '';
    $replace = static function ($match) use (&$values, $item) {
        $key = $match[2];
        if ($key === 'body' && !isset($values['body'])) {
            $body = $item['body'] ?? '';
            $values['body'] = $body === '' ? '' : '<div class="entry-content">'.vdc_render_body($body).'</div>';
        }
        return $values[$key] ?? $match[0];
    };
    $parts = wp_html_split($html);
    foreach ($parts as &$part) {
        if (str_starts_with($part, '<') || !str_contains($part, '[vodoley')) continue;
        $part = preg_replace_callback('~\[vodoley\s+field\s*=\s*(["\']?)([a-z]+)\1\s*/?\]~', $replace, $part);
    }
    return vdc_media_filter_html(implode('', $parts));
}
