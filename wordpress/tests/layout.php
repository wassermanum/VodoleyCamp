<?php
/** Local demo only. Exercise the same save hooks and public routes as the editor. */
require '/opt/vodoley/bootstrap.php';

function layout_check(bool $ok, string $test): void {
    if (!$ok) throw new RuntimeException("Layout test failed: $test");
}

function layout_request(int $id, array $code): array {
    return wp_slash([
        'post_ID'=>$id, 'vdc_layout_nonce'=>wp_create_nonce('vdc_layout_'.$id),
        'vdc_layout_version'=>vdc_layout_state($id)['version'], 'vdc_layout_complete'=>'1',
        'vdc_layout'=>$code,
    ]);
}

function layout_reject(int $id, array $post, int $status): void {
    $_POST = $post;
    try {
        vdc_layout_read($id);
        throw new RuntimeException("Layout read should have failed with $status");
    } catch (InvalidArgumentException $error) {
        layout_check($error->getCode() === $status, $error->getMessage());
    } finally {
        $_POST = [];
    }
}

function layout_save(int $id, array $code, bool $draft = false): void {
    $_POST = layout_request($id, $code);
    try {
        if ($draft) {
            vdc_layout_store($id, vdc_layout_read($id), true);
            return;
        }
        $_POST += ['vdc_nonce'=>wp_create_nonce('vdc_edit_'.$id), 'vdc_complete'=>1,
            'vdc_version'=>vdc_terms_version($id), 'vdc'=>wp_slash(vdc_fields($id))];
        $result = wp_update_post(['ID'=>$id], true);
        if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
    } finally {
        $_POST = [];
    }
}

function layout_guest(int $id): string {
    $url = 'http://127.0.0.1'.wp_parse_url(vdc_url($id), PHP_URL_PATH);
    $res = wp_remote_get($url, ['headers'=>['Host'=>$_SERVER['HTTP_HOST']], 'redirection'=>0, 'timeout'=>20]);
    layout_check(!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200, "Guest page $id");
    return wp_remote_retrieve_body($res);
}

$admin = get_users(['role'=>'administrator', 'number'=>1])[0] ?? null;
layout_check($admin && get_option('vdc_demo') && !get_option('blog_public'), 'Requires local demo');
// Fail the test instead of letting wp_die exit successfully and bypass cleanup.
add_filter('wp_die_handler', static fn() => static function ($message) {
    throw new RuntimeException(wp_strip_all_tags((string)$message));
});
wp_set_current_user($admin->ID);
$prefix = 'layout-'.wp_generate_uuid4();
$ids = [];
$editor = 0;
$create = static function (string $type, array $data) use (&$ids, $prefix): int {
    $id = wp_insert_post(['post_type'=>$type, 'post_status'=>'publish', 'post_title'=>$prefix.'-'.$type,
        'post_content'=>'Описание проекта', 'meta_input'=>['_vdc'=>$data]], true);
    if (is_wp_error($id)) throw new RuntimeException($id->get_error_message());
    $ids[] = $id;
    return $id;
};
try {
    $program = $create('vdc_program', ['summary'=>'Сюжет']);
    $venue = $create('vdc_venue', ['locality'=>'Полянка']);
    $session = $create('vdc_session', ['program'=>$program, 'venue'=>$venue, 'enrollment'=>'open',
        'season'=>'summer', 'startDay'=>'2099-06-07', 'endDay'=>'2099-06-17', 'minAge'=>8, 'maxAge'=>14,
        'price'=>1510, 'remainingPlaces'=>9, 'bookingURL'=>'https://example.invalid/book']);
    update_post_meta($session, '_wp_page_template', 'templates/expedition.php');
    $course = $create('vdc_course', ['period'=>'Осень', 'fee'=>'725 ₽ за урок', 'remainingPlaces'=>7,
        'url'=>'https://example.invalid/city', 'groups'=>[['ages'=>'7–11 лет', 'schedule'=>'Среда', 'location'=>'Полянка']]]);
    layout_check(vdc_can_layout($session) && vdc_can_layout($course) && !vdc_can_layout($program), 'Project types');
    $html = '<section class="layout-fixture"><h1>[vodoley field="title"]</h1>'
        .'[vodoley field="dates"] [vodoley field="age"] [vodoley field="price"] '
        .'[vodoley field="places"] [vodoley field="booking"] [vodoley field="body"]</section>';
    $code = ['enabled'=>'1', 'html'=>$html, 'css'=>'.layout-fixture { color: #315; }',
        'js'=>'const layoutMarker = `"Водолей" ☀`; const digits = /\d+/g;'];
    $post = layout_request($session, $code);
    layout_reject($session, ['vdc_layout_nonce'=>wp_create_nonce('vdc_layout_'.$course)] + $post, 403);
    layout_reject($session, ['vdc_layout_complete'=>''] + $post, 422);
    foreach ([['html'=>' '], ['html'=>'<?php echo 1; ?>'], ['html'=>'<script>1</script>'],
              ['css'=>'</StYle>'], ['js'=>'</ScRiPt>']] as $invalid) {
        layout_reject($session, layout_request($session, $invalid + $code), 422);
    }
    $user = wp_insert_user(['user_login'=>$prefix, 'user_pass'=>wp_generate_password(40), 'role'=>'editor']);
    if (is_wp_error($user)) throw new RuntimeException($user->get_error_message());
    $editor = $user;
    wp_set_current_user($editor);
    layout_check(!vdc_can_layout($session) && current_user_can('edit_post', $session), 'Editor has content access only');
    layout_reject($session, layout_request($session, $code), 403);
    wp_set_current_user($admin->ID);
    layout_save($session, $code, true);
    layout_reject($session, $post, 409);
    $state = vdc_layout_state($session);
    layout_check(!$state['live']['enabled'] && $state['draft']['js'] === $code['js'], 'Separate draft lost code');
    $page = layout_guest($session);
    layout_check(str_contains($page, 'expedition.css') && !str_contains($page, 'layout-fixture'), 'Draft leaked');
    layout_save($session, $code);
    $live = vdc_layout_state($session)['live'];
    layout_check($live['enabled'] && $live['html'] === $html && $live['css'] === $code['css']
        && $live['js'] === $code['js'], 'Save changed code');
    $page = layout_guest($session);
    layout_check(!str_contains($page, 'expedition.css') && str_contains($page, 'layout-fixture')
        && str_contains($page, 'layoutMarker') && str_contains($page, 'Описание проекта')
        && str_contains($page, 'example.invalid/book') && str_contains($page, '2099'), 'Live session page');
    layout_check(!str_contains(layout_guest($course), 'layout-fixture'), 'Code leaked to other project');
    $new = ['html'=>'<h1>Черновик макета</h1>'] + $code;
    layout_save($session, $new, true);
    layout_save($session, $code);
    layout_check(vdc_layout_state($session)['draft']['html'] === $new['html'], 'Unchanged update deleted draft');
    vdc_save_terms($session, ['mode'=>'update', 'version'=>vdc_terms_version($session),
        'draft_version'=>vdc_terms_draft_version($session), 'cost'=>'837', 'places'=>'0']);
    $page = layout_guest($session);
    layout_check(str_contains($page, '837 ₽') && !str_contains($page, 'example.invalid/book')
        && !str_contains($page, 'Черновик макета'), 'Quick edits and booking status');
    layout_save($course, $code);
    $row = vdc_get($course);
    $section = vdc_layout_html($html, $row);
    foreach (['Осень', '725 ₽ за урок', '7–11 лет', 'example.invalid/city', 'Описание проекта'] as $field) {
        layout_check(str_contains($section, $field), "Missing course field $field");
    }
    add_shortcode('layout-probe', static function () { throw new RuntimeException('Unexpected shortcode'); });
    $row['fee'] = '<i>Тест</i>';
    $row['remainingPlaces'] = 0;
    $section = vdc_layout_html($html.'[layout-probe]', $row);
    layout_check(str_contains($section, '&lt;i&gt;') && !str_contains($section, 'example.invalid/city'), 'Unsafe course fields');
    layout_save($session, ['enabled'=>'0'] + $code);
    $state = vdc_layout_state($session);
    layout_check(!$state['live']['enabled'] && $state['history'][0]['html'] === $html
        && $state['history'][0]['enabled'] && $state['history'][0]['date'], 'Missing previous live layout');
    $page = layout_guest($session);
    layout_check(str_contains($page, 'expedition.css') && !str_contains($page, 'layoutMarker'), 'Template not restored');
    layout_check(str_contains(layout_guest($course), 'layoutMarker'), 'Course did not keep its own code');
    $previous = array_intersect_key($state['history'][0], $code);
    $previous['enabled'] = '1';
    layout_save($session, $previous);
    layout_check(vdc_layout_state($session)['live'] === $live && vdc_fields($session)['price'] === 837,
        'Restoring the previous layout altered the code or project price');
    for ($i = 1; $i <= 6; $i++) {
        layout_save($course, ['html'=>"<h1>Version $i</h1>"] + $code);
    }
    $history = vdc_layout_state($course)['history'];
    layout_check(count($history) === 5 && $history[0]['html'] === '<h1>Version 5</h1>'
        && $history[4]['html'] === '<h1>Version 1</h1>', 'History size or order');
    echo "Layout drafts, permissions, history, shortcodes and public templates OK.\n";
} finally {
    wp_set_current_user($admin->ID);
    foreach (array_reverse($ids) as $id) wp_delete_post($id, true);
    if ($editor) {
        require_once ABSPATH.'wp-admin/includes/user.php';
        wp_delete_user($editor, $admin->ID);
    }
}
