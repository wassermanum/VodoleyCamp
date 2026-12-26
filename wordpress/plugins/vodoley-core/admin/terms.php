<?php
defined('ABSPATH') || exit;

/** Include the actual fields, since two edits can share post_modified_gmt down to the second. */
function vdc_terms_version(int $id): string {
    $post = get_post($id);
    return hash('sha256', serialize([$post?->post_title, $post?->post_content, $post?->post_status,
        $post?->post_modified_gmt, $post?->post_name, vdc_fields($id)]));
}

function vdc_terms_draft_version(int $id): string {
    return hash('sha256', serialize(get_post_meta($id, '_vdc_terms_draft', true)));
}

function vdc_terms_publishable(WP_Post $post): bool {
    return $post->post_status === 'publish' && current_user_can(get_post_type_object($post->post_type)->cap->publish_posts);
}

/** A proposal contains only these two values. Applying it never publishes body revisions. */
function vdc_save_terms(int $id, array $input): string {
    $post = $id ? get_post($id) : null;
    $mode = $input['mode'] ?? '';
    if (!$post || !in_array($post->post_type, ['vdc_session','vdc_course'], true)
        || !current_user_can('edit_post', $id) || in_array($post->post_status, ['trash','auto-draft'], true)) {
        throw new InvalidArgumentException('Нет доступа к проекту.');
    }
    if (!in_array($mode, ['stage','publish','discard','update'], true)) {
        throw new InvalidArgumentException('Неизвестное действие.');
    }
    if (in_array($mode, ['publish','update'], true) && !vdc_terms_publishable($post)) {
        throw new InvalidArgumentException('Сначала опубликуйте проект через полную форму.');
    }
    $fields = vdc_fields($id);
    $draft = get_post_meta($id, '_vdc_terms_draft', true);
    $version = vdc_terms_version($id);
    if (!hash_equals($version, (string)($input['version'] ?? ''))
        || !hash_equals(vdc_terms_draft_version($id), (string)($input['draft_version'] ?? ''))) {
        throw new RuntimeException('Проект или черновик уже изменён. Обновите список и проверьте значения.');
    }
    if ($mode === 'discard') {
        if (!$draft || !delete_post_meta($id, '_vdc_terms_draft', $draft)) {
            throw new RuntimeException('Черновик уже изменён.');
        }
        return 'discard';
    }
    $shift = $post->post_type === 'vdc_session';
    $key = $shift ? 'price' : 'fee';
    if ($mode === 'publish') {
        if (!$draft || $draft['base'] !== $version) {
            throw new RuntimeException('Проект изменился после создания черновика. Сверьте данные и сохраните черновик заново.');
        }
        $cost = $draft[$key];
        $places = $draft['remainingPlaces'];
    } else {
        if (!isset($input['cost'], $input['places']) || !is_scalar($input['cost']) || !is_scalar($input['places'])) {
            throw new InvalidArgumentException('Не получены поля цены и мест.');
        }
        $cost = trim((string)$input['cost']);
        $places = vdc_admin_integer(trim((string)$input['places']), 'Свободных мест', 0);
    }
    $cost = $shift ? vdc_admin_integer($cost, 'Цена', 0)
        : (trim((string)$cost) === '' ? null : sanitize_text_field($cost));
    if ($shift && ($fields['enrollment'] ?? '') === 'full' && $places > 0) {
        throw new InvalidArgumentException('Сначала измените статус «Мест нет» в карточке смены.');
    }
    $change = [$key=>$cost, 'remainingPlaces'=>$places];
    if ($mode === 'stage' && $post->post_status === 'publish') {
        $proposal = $change + ['base'=>$version, 'author'=>get_current_user_id(), 'at'=>current_time('mysql')];
        if (!$draft) {
            $saved = add_post_meta($id, '_vdc_terms_draft', wp_slash($proposal), true);
        } else {
            $saved = $draft === $proposal || update_post_meta($id, '_vdc_terms_draft', wp_slash($proposal), $draft);
        }
        if (!$saved) {
            throw new RuntimeException('Черновик изменился. Обновите список.');
        }
        return 'stage';
    }
    $updated = array_replace($fields, $change);
    if ($updated !== $fields) {
        if (!update_post_meta($id, '_vdc', wp_slash($updated), $fields)) {
            throw new RuntimeException('Не удалось сохранить данные. Обновите список.');
        }
        clean_post_cache($id);
        wp_save_post_revision($id);
        do_action('vdc_terms_updated', $id, $change);
    }
    // Direct publication preserves any independent proposal; it will be marked stale.
    if ($mode === 'publish') {
        delete_post_meta($id, '_vdc_terms_draft', $draft);
    }
    return $mode === 'stage' ? 'unpublished' : $mode;
}

add_action('admin_post_vdc_terms', static function () {
    $id = absint($_POST['post_id'] ?? 0);
    check_admin_referer('vdc_terms_'.$id);
    try {
        $result = vdc_save_terms($id, wp_unslash($_POST));
    } catch (InvalidArgumentException $e) {
        vdc_admin_error($e->getMessage());
    } catch (RuntimeException $e) {
        vdc_admin_error($e->getMessage(), 409);
    }
    $fallback = admin_url('admin.php?page=vdc-projects');
    $back = wp_validate_redirect(wp_get_referer() ?: '', $fallback);
    wp_safe_redirect(add_query_arg('saved', $result, $back).'#project-'.$id);
    exit;
});

add_action('admin_menu', static function () {
    add_menu_page('Проекты «Водолея»', 'Водолей', 'edit_posts', 'vdc-projects', 'vdc_admin_projects', 'dashicons-calendar-alt', 3);
});

add_action('wp_dashboard_setup', static function () {
    if (current_user_can('edit_posts')) {
        wp_add_dashboard_widget('vdc_dashboard', 'Водолей · Рабочий стол', static function () {
            vdc_admin_links();
            vdc_admin_saved_message();
            $projects = get_posts([
                'post_type'=>['vdc_session','vdc_course'], 'post_status'=>['publish','draft'],
                'orderby'=>['modified'=>'DESC','ID'=>'DESC'], 'numberposts'=>2,
            ]);
            if ($projects) {
                echo '<h3>Последние изменения</h3>';
                foreach ($projects as $project) {
                    if (current_user_can('edit_post', $project->ID)) {
                        vdc_admin_project_row($project);
                    }
                }
            }
            echo '<p><a class="button" href="'.esc_url(admin_url('admin.php?page=vdc-projects')).'">Цена и места всех проектов</a></p>';
        });
    }
});

function vdc_admin_links(): void {
    echo '<div class="vdc-links">';
    $links = ['vdc_session'=>'Новая смена', 'vdc_program'=>'Программа', 'vdc_course'=>'Занятия',
        'vdc_album'=>'Фотоальбом', 'post'=>'Новость', 'vdc_home'=>'Главная', 'vdc_settings'=>'Контакты и меню'];
    foreach ($links as $type => $label) {
        $object = get_post_type_object($type);
        if (!$object || !current_user_can($object->cap->edit_posts) || ($type === 'vdc_settings' && !current_user_can('manage_options'))) {
            continue;
        }
        $edit = in_array($type, ['vdc_home','vdc_settings'], true);
        $path = $edit ? 'edit.php?post_type=' : 'post-new.php?post_type=';
        echo '<a href="'.esc_url(admin_url($path.$type)).'">'.esc_html($label).'</a>';
    }
    echo '</div>';
}

function vdc_admin_project_row(WP_Post $post): void {
    $id = $post->ID;
    $fields = vdc_fields($id);
    $draft = get_post_meta($id, '_vdc_terms_draft', true);
    $course = $post->post_type === 'vdc_course';
    $key = $course ? 'fee' : 'price';
    $can_publish = vdc_terms_publishable($post);
    $status = get_post_status_object($post->post_status);
    $period = $course ? ($fields['period'] ?? '') : ($fields['startDay'] ?? $fields['plannedYear'] ?? '');
    $version = vdc_terms_version($id);
    $edit = get_edit_post_link($id);
    echo '<form method="post" class="vdc-project" id="project-'.$id.'" action="'.esc_url(admin_url('admin-post.php')).'">';
    echo '<input type="hidden" name="_wpnonce" value="'.esc_attr(wp_create_nonce('vdc_terms_'.$id)).'">';
    echo '<input type="hidden" name="_wp_http_referer" value="'.esc_attr(wp_unslash($_SERVER['REQUEST_URI'] ?? '')).'">';
    echo '<input type="hidden" name="action" value="vdc_terms">';
    echo '<input type="hidden" name="post_id" value="'.$id.'">';
    echo '<input type="hidden" name="version" value="'.esc_attr($version).'">';
    echo '<input type="hidden" name="draft_version" value="'.esc_attr(vdc_terms_draft_version($id)).'">';
    echo '<div><strong><a href="'.esc_url($edit).'">'.esc_html($fields['edition'] ?? $post->post_title).'</a></strong>';
    echo '<p>'.esc_html(($period ? $period.' · ' : '').($status->label ?? $post->post_status)).'</p>';
    if ($post->post_status === 'publish') {
        echo '<a href="'.esc_url(vdc_url($id)).'" target="_blank" rel="noopener">На сайте ↗</a>';
    }
    echo '</div><div class="vdc-inputs">';
    echo '<label>'.($course ? 'Стоимость и период' : 'Цена, ₽').'<input name="cost" type="'.
        ($course ? 'text"' : 'number" min="0" step="1"').' value="'.esc_attr($fields[$key] ?? '').'"></label>';
    echo '<label>Свободных мест<input name="places" type="number" step="1" min="0" value="'.
        esc_attr($fields['remainingPlaces'] ?? '').'"></label></div>';
    echo '<div class="vdc-actions"><button class="button" type="submit" name="mode" value="stage">Сохранить черновик</button>';
    if ($can_publish) {
        echo '<button class="button button-primary" type="submit" name="mode" value="update">Обновить на сайте</button>';
    } elseif (current_user_can('edit_post', $id)) {
        echo '<a class="button" href="'.esc_url($edit).'">Открыть проект</a>';
    }
    echo '</div>';
    if ($draft) {
        $stale = $draft['base'] !== $version;
        $user = get_userdata((int)$draft['author']);
        $cost = isset($draft[$key]) ? $draft[$key].($course ? '' : ' ₽') : 'цена не указана';
        echo '<div class="vdc-draft"><div><strong>Черновик · '.esc_html($cost).' · мест '.
            esc_html($draft['remainingPlaces'] ?? 'не указано').'</strong><p>'.
            esc_html(($user ? $user->display_name.' · ' : '').$draft['at']).'</p></div>';
        if ($stale) {
            echo '<p>Данные изменились. Сверьте значения и сохраните предложение заново.</p>';
        } elseif ($can_publish) {
            echo '<button class="button" type="submit" name="mode" value="publish">Применить черновик</button>';
        }
        echo '<button class="button-link-delete" type="submit" name="mode" value="discard" formnovalidate>Удалить черновик</button></div>';
    }
    echo '</form>';
}

function vdc_admin_saved_message(): void {
    $messages = ['stage'=>'Черновик сохранён. Данные на сайте не изменились.',
        'unpublished'=>'Цена и места сохранены в самом проекте. Откройте полную форму для публикации.',
        'publish'=>'Черновик цены и мест опубликован.', 'update'=>'Цена и места обновлены на сайте.',
        'discard'=>'Черновик удалён. Данные на сайте не изменились.'];
    $result = $_GET['saved'] ?? '';
    if (is_string($result) && isset($messages[$result])) {
        echo '<div class="notice notice-success inline"><p>'.esc_html($messages[$result]).'</p></div>';
    }
}

function vdc_admin_projects(): void {
    $course = ($_GET['list'] ?? '') === 'course';
    $id = absint($_GET['project'] ?? 0);
    $page = max(1, absint($_GET['paged'] ?? 1));
    echo '<div class="wrap vdc-work"><h1>Водолей · Цена и места</h1>';
    vdc_admin_saved_message();
    vdc_admin_links();
    echo '<p>«Обновить на сайте» меняет только цену и места опубликованного проекта. ';
    echo '«Сохранить черновик» оставляет предложение для согласования без изменения публичной версии. ';
    echo 'Новый проект публикуйте через полную форму.</p>';
    echo '<p>Цена смены 0 ₽ означает бесплатную смену, пустое поле — цена уточняется. Ноль мест останавливает запись. ';
    echo 'Если остаток неизвестен, оставьте поле пустым.</p>';
    $base = admin_url('admin.php?page=vdc-projects');
    echo '<nav class="nav-tab-wrapper">';
    foreach (['session'=>'Смены и выезды','course'=>'Городские занятия'] as $name => $title) {
        echo '<a class="nav-tab'.(!$id && $course === ($name === 'course') ? ' nav-tab-active' : '').
            '" href="'.esc_url(add_query_arg('list', $name, $base)).'">'.$title.'</a>';
    }
    echo '</nav>';
    $query = new WP_Query([
        'post_type'=>$id ? ['vdc_session','vdc_course'] : ($course ? 'vdc_course' : 'vdc_session'),
        'post_status'=>['publish','draft','pending','future','private'],
        'posts_per_page'=>15, 'paged'=>$page, 'p'=>$id, 'orderby'=>['modified'=>'DESC','ID'=>'DESC'],
    ]);
    foreach ($query->posts as $post) {
        if (current_user_can('edit_post', $post->ID)) {
            vdc_admin_project_row($post);
        }
    }
    if (!$query->post_count) {
        echo '<p>Здесь пока нет проектов.</p>';
    }
    echo '<div class="tablenav"><div class="tablenav-pages">'.wp_kses_post(paginate_links([
        'base'=>add_query_arg(['list'=>$course ? 'course' : 'session','paged'=>'%#%'], $base),
        'current'=>$page, 'total'=>$query->max_num_pages,
    ]) ?? '').'</div></div></div>';
}
