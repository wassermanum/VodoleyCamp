<?php
defined('ABSPATH') || exit;

function vdc_can_manage_widgets(): bool {
    return current_user_can('manage_options') && current_user_can('unfiltered_html');
}

add_action('admin_menu', static function () {
    add_submenu_page('vdc-projects', 'Формы и виджеты', 'Формы и виджеты', 'manage_options',
        'vdc-integrations', 'vdc_integrations_page');
}, 20);

function vdc_integrations_page(): void {
    if (!current_user_can('manage_options')) wp_die('Нет доступа.');
    $forms = vdc_form_shortcodes();
    ?>
    <div class="wrap">
        <h1>Формы и виджеты</h1>
        <?php if (isset($_GET['saved'])): ?>
            <div class="notice notice-success is-dismissible"><p>Список форм сохранён.</p></div>
        <?php endif; ?>
        <h2>Формы в тексте</h2>
        <p>Скопируйте шорткод формы из её плагина и вставьте отдельным абзацем в текст смены, занятия, новости или памятки.</p>
        <p>Например, для Contact Form 7 подойдёт <code>[contact-form-7 id="abc123" title="Запись"]</code>. Подставьте код своей формы.</p>
        <?php if (vdc_can_manage_widgets()): ?>
            <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
                <input type="hidden" name="action" value="vdc_forms">
                <?php wp_nonce_field('vdc_forms'); ?>
                <p><label for="vdc_form_shortcodes"><strong>Разрешённые имена шорткодов</strong></label></p>
                <textarea class="regular-text code" id="vdc_form_shortcodes" name="tags" rows="4" spellcheck="false"
                    aria-describedby="vdc-form-help"><?php echo esc_textarea(implode("\n", $forms)); ?></textarea>
                <p id="vdc-form-help" class="description">По одному имени на строку, без скобок и параметров. Чтобы запретить все формы, оставьте поле пустым.</p>
                <p>Добавляйте только проверенные плагины форм. Редакторы смогут вставлять эти шорткоды с собственными параметрами.</p>
                <?php submit_button('Сохранить список'); ?>
            </form>
        <?php else: ?>
            <p>Для управления внешними вставками нужны права на изменение настроек сайта и публикацию HTML без фильтрации.</p>
        <?php endif; ?>
        <?php do_action('vdc_after_integrations_settings'); ?>
    </div>
    <?php
}

add_action('admin_post_vdc_forms', static function () {
    if (!vdc_can_manage_widgets()) vdc_admin_error('Нет доступа.', 403);
    check_admin_referer('vdc_forms');
    if (!is_string($_POST['tags'] ?? null)) vdc_admin_error('Не получен список шорткодов.');
    $tags = preg_split('/[\s,]+/', wp_unslash($_POST['tags']), -1, PREG_SPLIT_NO_EMPTY);
    $known = array_merge(['contact-form-7'], vdc_form_shortcodes());
    foreach ($tags as $tag) {
        if (!preg_match('/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/D', $tag)
            || in_array($tag, VDC_INLINE_SHORTCODES, true) || $tag === 'embed'
            || (!in_array($tag, $known, true) && !shortcode_exists($tag))) {
            vdc_admin_error('Проверьте имя «'.$tag.'». Активируйте плагин формы и укажите имя шорткода без параметров.');
        }
    }
    update_option('vdc_form_shortcodes', array_values(array_unique($tags)), false);
    wp_safe_redirect(admin_url('admin.php?page=vdc-integrations&saved=1'));
    exit;
});

add_action('init', static function () {
    foreach (['vdc_session', 'vdc_course'] as $type) {
        // Deliberately separate from revisioned editor data. Restoring text must
        // never reactivate a payment integration that an administrator disabled.
        register_post_meta($type, '_vdc_widgets', ['type'=>'object', 'single'=>true,
            'show_in_rest'=>false, 'revisions_enabled'=>false, 'auth_callback'=>'__return_false']);
        add_action('add_meta_boxes_'.$type, static function ($post) {
            if (!vdc_can_manage_widgets()) return;
            add_meta_box('vdc_widgets', 'Водолей · Формы и виджеты', 'vdc_widgets_box', $post->post_type, 'normal');
        });
    }
});

function vdc_widgets_box(WP_Post $post): void {
    if (!vdc_can_manage_widgets() || !current_user_can('edit_post', $post->ID)) return;
    $widgets = get_post_meta($post->ID, '_vdc_widgets', true);
    wp_nonce_field('vdc_widgets_'.$post->ID, 'vdc_widgets_nonce', false);
    echo '<input type="hidden" name="vdc_widgets_version" value="'.esc_attr(hash('sha256', serialize($widgets))).'">';
    $widgets = is_array($widgets) ? $widgets : [];
    $lines = [];
    foreach ($widgets['data'] ?? [] as $key => $value) $lines[] = $key.'='.$value;
    $widgets['data'] = implode("\n", $lines);
    $widgets['height'] ??= 540;
    $controls = [
        'Форма из плагина' => [
            'form'=>['text','Шорткод формы', 'help'=>'Вставьте один шорткод из разрешённого списка, например [contact-form-7 id="abc123"].'],
        ],
        'Встроенная страница (iframe)' => [
            'frame'=>['url','Адрес страницы HTTPS', 'help'=>'Вставьте адрес из src. Провайдер должен разрешать встраивание на вашем сайте.'],
            'height'=>['integer','Высота в пикселях', 'min'=>180, 'max'=>2400],
        ],
        'Скрипт для этой страницы' => [
            'script'=>['url','Адрес скрипта HTTPS', 'help'=>'Укажите src без тега script. Скрипт выполняется с правами страницы. Используйте только доверенный источник.'],
            'data'=>['area','Параметры скрипта', 'help'=>'По строке на параметр, например data-project=123. Не указывайте пароли и секретные ключи. Контейнер на сайте — #vdc-widget-'.$post->ID.'.'],
        ],
    ];
    ?>
    <p>Вставки появятся после описания только на странице этого проекта. В предпросмотре внешние сервисы отключены.</p>
    <div class="vdc-grid">
        <?php
        vdc_admin_field('vdc_widgets[enabled]', ['check','Показывать на сайте'], $widgets['enabled'] ?? false);
        $availability = $post->post_type === 'vdc_session' ? 'Только при активной кнопке записи' : 'Скрывать, если мест нет';
        vdc_admin_field('vdc_widgets[bookingOnly]', ['check', $availability,
            'help'=>'Включите это условие для оплаты и бронирования.'], $widgets['bookingOnly'] ?? false);
        vdc_admin_field('vdc_widgets[title]', ['text','Заголовок блока'], $widgets['title'] ?? '');
        ?>
    </div>
    <?php foreach ($controls as $label => $group): ?>
        <details class="vdc-group"<?php if (!empty($widgets[array_key_first($group)])) echo ' open'; ?>>
            <summary><?php echo esc_html($label); ?></summary>
            <div class="vdc-grid">
                <?php foreach ($group as $key => $field) vdc_admin_field("vdc_widgets[$key]", $field, $widgets[$key] ?? ''); ?>
            </div>
        </details>
    <?php endforeach; ?>
    <p class="description">Чтобы временно отключить все вставки, снимите галочку «Показывать на сайте» и сохраните проект.</p>
    <p class="description">Список разрешённых шорткодов доступен в разделе <a href="<?php echo esc_url(admin_url('admin.php?page=vdc-integrations')); ?>">«Формы и виджеты»</a>.</p>
    <input type="hidden" name="vdc_widgets_complete" value="1">
    <?php
}

/** Match one non-enclosing shortcode, with no HTML or additional tags. */
function vdc_form_tag(string $form): string {
    $tags = vdc_form_shortcodes();
    if (!$tags || strpbrk($form, '<>') !== false
        || !preg_match('/^'.get_shortcode_regex($tags).'$/D', $form, $m)
        || $m[1] !== '' || $m[6] !== '' || !empty($m[5]) || str_contains($m[3], '[')) return '';
    return shortcode_exists($m[2]) ? $m[2] : '';
}

function vdc_parse_widgets(array $input, array $previous = []): array {
    foreach ($input as $value) {
        if (!is_string($value)) throw new InvalidArgumentException('Проверьте поля виджета.');
    }
    $fields = array_map('trim', $input);
    $enabled = !empty($fields['enabled']);
    $form = $fields['form'] ?? '';
    if ($form !== '' && !vdc_form_tag($form) && $form !== ($previous['form'] ?? '')) {
        throw new InvalidArgumentException('Укажите один шорткод активной формы из списка «Водолей → Формы и виджеты».');
    }
    $frame = empty($fields['frame']) ? '' : vdc_admin_url($fields['frame'], 'Адрес страницы');
    $script = empty($fields['script']) ? '' : vdc_admin_url($fields['script'], 'Адрес скрипта');
    $data = [];
    foreach (preg_split('/\R/', $fields['data'] ?? '', -1, PREG_SPLIT_NO_EMPTY) as $line) {
        if (!preg_match('/^(data-[a-z0-9]+(?:-[a-z0-9]+)*)=(.*)$/D', trim($line), $match) || isset($data[$match[1]])) {
            throw new InvalidArgumentException('Каждый параметр скрипта задайте один раз в формате data-name=значение.');
        }
        $data[$match[1]] = $match[2];
    }
    if ($data && !$script) throw new InvalidArgumentException('Добавьте адрес скрипта или удалите его параметры.');
    if (!$form && !$frame && !$script) {
        if ($enabled) throw new InvalidArgumentException('Укажите форму, адрес страницы или скрипта для виджета.');
        return [];
    }
    return [
        'enabled'=>$enabled, 'bookingOnly'=>!empty($fields['bookingOnly']),
        'title'=>sanitize_text_field($fields['title'] ?? ''), 'form'=>$form, 'frame'=>$frame,
        'height'=>vdc_admin_integer($fields['height'] ?? '', 'Высота виджета', 180, 2400) ?? 540,
        'script'=>$script, 'data'=>$data,
    ];
}

/** Validate before the post is updated. Ignore quick edits, autosaves and editor rollbacks. */
add_filter('wp_insert_post_data', static function ($data, $postarr) {
    $id = (int)($postarr['ID'] ?? 0);
    if (!$id || !in_array($data['post_type'], ['vdc_session','vdc_course'], true)
        || !isset($_POST['vdc_widgets_nonce']) || $id !== (int)($_POST['post_ID'] ?? 0)
        || (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE)) return $data;
    if (!vdc_can_manage_widgets() || !current_user_can('edit_post', $id)
        || !is_string($_POST['vdc_widgets_nonce']) || !wp_verify_nonce(wp_unslash($_POST['vdc_widgets_nonce']), 'vdc_widgets_'.$id)) {
        vdc_admin_error('Нет доступа к настройкам виджетов. Обновите страницу.', 403);
    }
    if (empty($_POST['vdc_widgets_complete']) || !is_array($_POST['vdc_widgets'] ?? null)) {
        vdc_admin_error('Не получены все параметры виджетов. Проверьте лимит полей формы.');
    }
    $before = get_post_meta($id, '_vdc_widgets', true);
    if (!is_string($_POST['vdc_widgets_version'] ?? null)
        || !hash_equals(hash('sha256', serialize($before)), $_POST['vdc_widgets_version'])) {
        vdc_admin_error('Виджет изменён другим пользователем. Обновите страницу.', 409);
    }
    try {
        $next = vdc_parse_widgets(wp_unslash($_POST['vdc_widgets']), is_array($before) ? $before : []);
    } catch (InvalidArgumentException $error) {
        vdc_admin_error($error->getMessage());
    }
    if (($before ?: []) !== $next) $GLOBALS['vdc_widgets_pending'][$id] = $next;
    return $data;
}, 16, 2);

add_action('save_post', static function ($id) {
    if (!isset($GLOBALS['vdc_widgets_pending'][$id])) return;
    $next = $GLOBALS['vdc_widgets_pending'][$id];
    unset($GLOBALS['vdc_widgets_pending'][$id]);
    if ($next) update_post_meta($id, '_vdc_widgets', wp_slash($next));
    else delete_post_meta($id, '_vdc_widgets');
}, 11);
