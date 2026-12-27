<?php
defined('ABSPATH') || exit;

require_once __DIR__ . '/schema.php';
require_once __DIR__ . '/rich.php';
require_once __DIR__ . '/save.php';
require_once __DIR__ . '/terms.php';
require_once __DIR__ . '/media.php';

add_filter('enter_title_here', static function ($placeholder, $post) {
    return match ($post->post_type) {
        'vdc_session'=>'Название смены в админке',
        'vdc_home'=>'Заголовок на главной странице',
        'vdc_settings'=>'Название набора настроек',
        'vdc_person'=>'Имя и фамилия на сайте',
        default=>$placeholder,
    };
}, 10, 2);

add_action('add_meta_boxes', static function ($type, $post) {
    if (!$post instanceof WP_Post || !vdc_admin_schema($type)) {
        return;
    }
    remove_meta_box('postcustom', $type, 'normal');
    add_meta_box('vdc_details', 'Водолей · Содержание и условия', 'vdc_admin_box', $type, 'normal', 'high');
}, 10, 2);

add_action('admin_enqueue_scripts', static function ($screen) {
    $editing = in_array($screen, ['post.php', 'post-new.php'], true)
        && vdc_admin_schema((string)get_current_screen()->post_type);
    if (!$editing && !in_array($screen, ['index.php', 'toplevel_page_vdc-projects', 'upload.php'], true)) {
        return;
    }
    wp_enqueue_style('vdc-admin', plugins_url('admin.css', __FILE__), [], (string)filemtime(__DIR__.'/admin.css'));
    if ($editing) {
        wp_enqueue_media();
        wp_enqueue_script('vdc-admin', plugins_url('admin.js', __FILE__),
            ['media-editor', 'jquery-ui-sortable'], (string)filemtime(__DIR__.'/admin.js'), true);
    }
});

function vdc_admin_box(WP_Post $post): void {
    $fields = vdc_fields($post->ID);
    wp_nonce_field('vdc_edit_'.$post->ID, 'vdc_nonce', false);
    echo '<input type="hidden" name="vdc_version" value="'.esc_attr(vdc_terms_version($post->ID)).'">';
    echo '<div class="vdc-editor">';
    if ($post->post_type === 'vdc_session') {
        echo '<p>На сайте появится название программы или особое название этой смены. Для стандартного оформления достаточно заполнить условия. ';
        echo 'Готовый шаблон выбирается в блоке «Свойства записи» → «Шаблон». ';
        if (vdc_can_layout($post->ID)) {
            echo 'Чтобы написать код для одной смены, выберите <a href="#vdc-layout">«Своя вёрстка»</a> под заголовком. Этот режим заменяет готовый шаблон.';
        }
        echo '</p>';
        echo '<p>Вставки для текста смены — <code>[vodoley field="price"]</code>, ';
        echo '<code>[vodoley field="dates"]</code>, <code>[vodoley field="places"]</code>, ';
        echo '<code>[vodoley field="booking"]</code>. Цена и даты всегда берутся из полей смены.</p>';
    }
    if ($post->post_type === 'vdc_review' && !current_user_can('manage_options')) {
        echo '<p>После сохранения отзыва администратор должен повторно разрешить показ.</p>';
    }
    if (get_post_meta($post->ID, '_vdc_terms_draft', true)) {
        echo '<p class="notice notice-warning inline">Есть отдельный <a href="'.
            esc_url(admin_url('admin.php?page=vdc-projects&project='.$post->ID)).
            '">черновик цены и мест</a>. После сохранения этой страницы потребуется сверить его с новыми данными.</p>';
    }
    $hint = match ($post->post_type) {
        'vdc_session'=>'Для анонса без дат укажите год и выберите «Анонсирован» или «Отменён». Если даты известны, укажите обе даты, место и возраст детей. Для открытой записи нужна ссылка.',
        'vdc_program'=>'Описание, сюжет, занятия и фото общие для всех смен этой программы. Стоимость и даты указываются отдельно в каждой смене.',
        'vdc_album'=>'Для альбома смены выберите опубликованную программу. Для общих фотографий поставьте отметку «Общий альбом» и оставьте программу и смену пустыми.',
        'vdc_course'=>'Стоимость укажите вместе с периодом оплаты. Для каждой группы добавьте отдельную строку с возрастом, расписанием и адресом.',
        default=>'',
    };
    if ($hint) echo '<p>'.esc_html($hint).'</p>';
    if ($post->post_type === 'vdc_settings' && isset(get_registered_nav_menus()['primary'])) {
        echo '<p>Пункты навигации и вложенные ссылки изменяются в разделе <a href="'.
            esc_url(admin_url('nav-menus.php')).'">Внешний вид → Меню</a>. Назначьте меню отдельно для шапки и подвала.</p>';
    }
    echo '<p class="description">Звёздочка означает, что поле нужно для публикации. В черновике его можно оставить пустым.</p>';
    $groups = vdc_admin_schema($post->post_type);
    if (in_array('rich', array_column(array_merge(...array_values($groups)), 0), true)) {
        echo '<p class="description">В полях с отметкой <strong>HTML</strong> можно использовать обычный текст, заголовки, списки, ссылки и выделение. Для фотографий используйте медиатеку.</p>';
    }
    $first = true;
    foreach ($groups as $group => $schema) {
        echo '<details class="vdc-group"'.($first ? ' open' : '').'><summary>'.esc_html($group).'</summary>';
        echo '<div class="vdc-grid">';
        foreach ($schema as $key => $field) {
            if (!empty($field['admin']) && !current_user_can('manage_options')) {
                continue;
            }
            vdc_admin_field("vdc[$key]", $field, $fields[$key] ?? $field['default'] ?? null);
        }
        echo '</div></details>';
        $first = false;
    }
    echo '<input type="hidden" name="vdc_complete" value="1">';
    echo '<div role="alert" hidden class="vdc-message"></div></div>';
}

/** Reuse labels in galleries, team rows, filters and select boxes. */
function vdc_admin_choices(string $type): array {
    static $cache = [];
    if (isset($cache[$type])) {
        return $cache[$type];
    }
    $choices = [];
    $posts = get_posts([
        'post_type'=>$type, 'post_status'=>['publish','draft','pending','future','private'],
        'numberposts'=>-1, 'orderby'=>'title', 'order'=>'ASC', 'update_post_term_cache'=>false,
    ]);
    foreach ($posts as $post) {
        if ($post->post_status !== 'publish' && !current_user_can('edit_post', $post->ID)) {
            continue;
        }
        $label = $post->post_title ?: '№ '.$post->ID;
        if ($type === 'vdc_session') {
            $fields = vdc_fields($post->ID);
            $label .= ' · '.($fields['startDay'] ?? $fields['plannedYear'] ?? 'даты уточняются');
        }
        $choices[$post->ID] = $label.($post->post_status !== 'publish' ? ' (не опубликовано)' : '');
    }
    return $cache[$type] = $choices;
}

function vdc_admin_options(array $options, $value, string $placeholder = 'Выберите…', bool $sessions = false): string {
    $html = '<option value="">'.esc_html($placeholder).'</option>';
    foreach ($options as $key => $label) {
        $relation = $sessions ? ' data-program="'.(int)(vdc_fields($key)['program'] ?? 0).'"' : '';
        $html .= '<option value="'.esc_attr($key).'"'.selected($value, $key, false).$relation.'>'.esc_html($label).'</option>';
    }
    return $html;
}

function vdc_admin_field(string $name, array $field, $value): void {
    [$type, $label] = $field;
    $attribute = ' name="'.esc_attr($name).'"';
    $title = esc_html($label).(!empty($field['required']) ? ' *' : '');
    if ($type === 'rich') $title .= ' <small class="vdc-html-mark">HTML</small>';
    if (!empty($field['required'])) {
        $attribute .= ' data-required="1"';
    }
    $wide = in_array($type, ['rows','area','rich','image','images','photos','documents','clip'], true);
    echo '<div class="vdc-field'.($wide ? ' vdc-wide' : '').'">';
    if ($type === 'rows') {
        echo '<div class="vdc-rows"><h4>'.$title.'</h4><div class="vdc-items">';
        foreach (array_values((array)$value) as $i => $row) {
            vdc_admin_row($name, $field[2], (array)$row, (string)$i);
        }
        echo '</div><template>';
        vdc_admin_row($name, $field[2], [], 'INDEX');
        echo '</template><button type="button" class="button vdc-add">Добавить строку</button></div>';
    } elseif (in_array($type, ['image','images','documents','clip','photos'], true)) {
        $single = in_array($type, ['image','clip'], true);
        $items = array_values(array_filter((array)$value));
        $files = [];
        foreach ($items as $item) {
            $id = (int)($type === 'photos' ? ($item['file'] ?? 0) : $item);
            $files[] = [
                'id'=>$id, 'title'=>get_the_title($id) ?: '№ '.$id,
                'thumb'=>wp_get_attachment_image_url($id, 'thumbnail') ?: '',
                'caption'=>$type === 'photos' ? ($item['caption'] ?? '') : '',
                'private'=>function_exists('vdc_media_public') && !vdc_media_public($id),
            ];
        }
        $stored = $single ? (int)$value : wp_json_encode($items);
        echo '<div class="vdc-picker" data-kind="'.esc_attr($type).'"><h4>'.$title.'</h4>';
        if (in_array($type, ['photos','images'], true)) {
            echo '<details><summary>Отобрать фото перед выбором</summary>';
            vdc_photo_filters(false);
            echo '<p class="description">Метки задаются в медиатеке. В режиме «Список» их можно назначить группе файлов.</p></details>';
        }
        echo '<input type="hidden"'.$attribute.' value="'.esc_attr($stored).'" data-items="'.esc_attr(wp_json_encode($files)).'">';
        echo '<div class="vdc-items"></div><button type="button" class="button vdc-select">'.
            ($single ? 'Выбрать файл' : 'Выбрать файлы').'</button> <span class="vdc-count" role="status"></span></div>';
    } else {
        echo '<label>';
        if ($type === 'check') {
            echo '<input type="checkbox"'.$attribute.' value="1"'.checked((bool)$value, true, false).'> '.$title;
        } else {
            echo '<span>'.$title.'</span>';
            if (in_array($type, ['select','relation','timezone'], true)) {
                $options = match ($type) {
                    'relation'=>vdc_admin_choices($field[2]),
                    'timezone'=>array_combine(timezone_identifiers_list(), timezone_identifiers_list()),
                    default=>$field[2],
                };
                echo '<select'.$attribute.'>'.vdc_admin_options($options, $value, 'Выберите…', ($field[2] ?? '') === 'vdc_session').'</select>';
            } elseif (in_array($type, ['area','rich'], true)) {
                echo '<textarea'.$attribute.' rows="'.(int)($field['rows'] ?? 3).'">'.esc_textarea((string)$value).'</textarea>';
            } else {
                $html = match ($type) {
                    'integer'=>'number', 'url','website'=>'url', 'email','date'=>$type, default=>'text',
                };
                foreach (['min','max'] as $limit) {
                    if (isset($field[$limit])) {
                        $attribute .= ' '.$limit.'="'.(int)$field[$limit].'"';
                    }
                }
                echo '<input type="'.$html.'"'.$attribute.' value="'.esc_attr((string)$value).'">';
            }
        }
        echo '</label>';
        if ($type === 'rich') {
            echo '<div class="vdc-format hide-if-no-js" role="group" aria-label="'.esc_attr('Форматирование поля «'.$label.'»').'">';
            foreach (['strong'=>'Жирный','em'=>'Курсив','h3'=>'Заголовок','ul'=>'Список','a'=>'Ссылка'] as $tag => $caption) {
                echo '<button type="button" class="button-link" data-vdc-tag="'.esc_attr($tag).'">'.esc_html($caption).'</button>';
            }
            echo '</div>';
        }
    }
    if (!empty($field['help'])) {
        echo '<p class="description">'.esc_html($field['help']).'</p>';
    }
    echo '</div>';
}

function vdc_admin_row(string $name, array $schema, array $row, string $index): void {
    echo '<div class="vdc-item"><div class="vdc-grid">';
    foreach ($schema as $key => $field) {
        vdc_admin_field($name.'['.$index.']['.$key.']', $field, $row[$key] ?? null);
    }
    echo '</div><div class="vdc-tools">';
    foreach (['up'=>'Выше','down'=>'Ниже','remove'=>'Убрать'] as $action => $label) {
        echo '<button type="button" class="button-link vdc-'.$action.'">'.$label.'</button>';
    }
    echo '</div></div>';
}
