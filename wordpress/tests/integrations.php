<?php
/** Local end-to-end WordPress hooks. No requests to external form or payment services. */
require '/opt/vodoley/bootstrap.php';

function widget_check(bool $ok, string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}

$admin = get_users(['role'=>'administrator', 'number'=>1])[0] ?? null;
if (!$admin || !get_option('vdc_demo')) throw new RuntimeException('Run on the local demo.');
wp_set_current_user($admin->ID);
$prefix = 'integration-'.wp_generate_uuid4();
$ids = [];
$editor = 0;
$called = 0;
$blocked = 0;
add_filter('pre_option_vdc_form_shortcodes', static fn() => ['contact-form-7', 'vdc-test-form']);
add_shortcode('vdc-test-form', static function () use (&$called) {
    ++$called;
    return '<form method="post"><input type="text" name="name"><button>Test</button></form>';
});
add_shortcode('vdc-test-blocked', static function () use (&$blocked) {
    ++$blocked;
    return 'unexpected';
});
$render = static function (int $id): string {
    ob_start();
    vdc_project_widgets($id);
    return ob_get_clean();
};
$save = static function (int $id, array $fields, bool $valid = true): void {
    $_POST = [
        'post_ID'=>$id, 'vdc_widgets_nonce'=>$valid ? wp_create_nonce('vdc_widgets_'.$id) : 'invalid',
        'vdc_widgets_version'=>hash('sha256', serialize(get_post_meta($id, '_vdc_widgets', true))),
        'vdc_widgets_complete'=>'1', 'vdc_widgets'=>wp_slash($fields),
    ];
    try {
        $result = wp_update_post(['ID'=>$id], true);
        if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
    } finally {
        $_POST = [];
    }
};
try {
    $form = '[vdc-test-form id="5"]';
    $html = vdc_render_body('<form><input name="editor"></form><script>alert()</script>'."\n\n".$form."\n\n[vdc-test-blocked]");
    widget_check($called === 1 && $blocked === 0 && substr_count($html, '<form') === 1
        && str_contains($html, '<input type="text"') && !str_contains($html, '<script'), 'Shortcode filtering');
    vdc_render_body('<span title="[vdc-test-form]">Text</span>');
    register_block_type('vdc-test/attribute', [
        'render_callback'=>static fn($attrs) => '<span title="'.esc_attr(do_shortcode($attrs['value'])).'">Text</span>',
    ]);
    $attr = vdc_render_body('<!-- wp:vdc-test/attribute {"value":"[vdc-test-form][vdc-test-blocked]"} /-->');
    widget_check(!str_contains($attr, '<form') && $called === 1 && $blocked === 0, 'Unsafe block attribute');
    $literal = vdc_render_body('<!-- wp:html --><span title="[vdc-test-form]">Text</span><!-- /wp:html -->');
    widget_check(!str_contains($literal, '<form') && $called === 1, 'Literal attribute ran a form');
    $good = vdc_render_body('<!-- wp:shortcode -->'.$form.'<!-- /wp:shortcode -->');
    widget_check(str_contains($good, '<form') && $called === 2, 'Shortcode block failed');
    widget_check(do_shortcode('[vdc-test-blocked]') === 'unexpected', 'Shortcode hook leaked into the next call');
    ob_start();
    vdt_body($form.'<img src="'.esc_url(home_url('/vdc-file/library/not-available.jpg')).'">');
    $body = ob_get_clean();
    widget_check(str_contains($body, '<form') && !str_contains($body, 'not-available.jpg'), 'Media protection with a form');
    $invalid = [
        ['frame'=>'http://example.org/pay'], ['frame'=>'https://name:pass@example.org/pay'],
        ['script'=>'javascript:alert(1)'], ['script'=>'https://example.org/form.js', 'data'=>'onload=invalid'],
        ['height'=>'1', 'form'=>$form], ['form'=>$form.'[vdc-test-blocked]'], ['form'=>'[vdc-test-blocked]'],
    ];
    foreach ($invalid as $input) {
        try {
            vdc_parse_widgets($input);
            throw new RuntimeException('Invalid widget accepted');
        } catch (InvalidArgumentException $expected) {
        }
    }
    foreach (['vdc_program','vdc_session','vdc_course'] as $type) {
        $id = wp_insert_post(['post_type'=>$type, 'post_title'=>$prefix.'-'.$type, 'post_status'=>'publish',
            'meta_input'=>['_vdc'=>$type === 'vdc_session' ? ['program'=>$ids['vdc_program']] : []]], true);
        if (is_wp_error($id)) throw new RuntimeException($id->get_error_message());
        $ids[$type] = $id;
    }
    $project = $ids['vdc_course'];
    $config = ['enabled'=>'1', 'form'=>$form, 'title'=>'Заявка', 'frame'=>'https://example.org/pay',
        'script'=>'https://example.org/form.js', 'data'=>"data-name=one\ndata-code=a=b", 'height'=>'630'];
    $save($project, $config);
    $saved = get_post_meta($project, '_vdc_widgets', true);
    widget_check(is_array($saved) && !empty($saved['enabled']), 'Admin save');
    $GLOBALS['vdc_route'] = ['kind'=>'course', 'id'=>$project];
    wp_set_current_user(0);
    $html = $render($project);
    widget_check(str_contains($html, '<form') && str_contains($html, 'src="https://example.org/pay"')
        && str_contains($html, 'height="630"') && str_contains($html, 'src="https://example.org/form.js"')
        && str_contains($html, 'data-code="a=b"'), 'Public widgets missing');
    $GLOBALS['vdc_route'] = ['kind'=>'session', 'id'=>$ids['vdc_session']];
    widget_check(!$render($project) && !$render($ids['vdc_session']), 'Widget leaked to another project');
    wp_set_current_user($admin->ID);
    $save($ids['vdc_session'], $config);
    widget_check(str_contains($render($ids['vdc_session']), 'example.org/form.js'), 'Session script missing');
    $GLOBALS['vdc_preview_id'] = $ids['vdc_session'];
    $before = $called;
    widget_check(!str_contains($render($ids['vdc_session']), 'example.org')
        && !str_contains(vdc_render_body($form), '<form') && $called === $before, 'Preview executed widget');
    unset($GLOBALS['vdc_preview_id']);
    $save($ids['vdc_session'], ['bookingOnly'=>'1'] + $config);
    $details = ['program'=>$ids['vdc_program'], 'season'=>'summer', 'startDay'=>'2001-06-01', 'endDay'=>'2001-06-12',
        'enrollment'=>'open', 'remainingPlaces'=>2, 'bookingURL'=>'https://example.org/book'];
    update_post_meta($ids['vdc_session'], '_vdc', $details);
    widget_check(!$render($ids['vdc_session']) && !str_contains(vdc_render_body('[vodoley field="booking"]'), 'example.org'),
        'Registration link or payment widget on archived session');
    update_post_meta($ids['vdc_session'], '_vdc', ['startDay'=>'2099-06-01', 'endDay'=>'2099-06-12'] + $details);
    widget_check(str_contains($render($ids['vdc_session']), 'example.org/form.js')
        && str_contains(vdc_render_body('[vodoley field="booking"]'), 'example.org/book'), 'Open booking unavailable');
    $save($project, ['bookingOnly'=>'1'] + $config);
    update_post_meta($project, '_vdc', ['remainingPlaces'=>0]);
    $GLOBALS['vdc_route'] = ['kind'=>'course', 'id'=>$project];
    widget_check(!$render($project), 'Closed project accepted registration');
    $save($project, ['enabled'=>''] + $config);
    update_post_meta($project, '_vdc', ['remainingPlaces'=>12]);
    widget_check(!$render($project), 'Disabled widget appeared');
    $user = wp_insert_user(['user_login'=>$prefix, 'user_pass'=>wp_generate_password(40), 'role'=>'editor']);
    if (is_wp_error($user)) throw new RuntimeException($user->get_error_message());
    $editor = $user;
    add_filter('wp_die_handler', static fn() => static function ($msg, $title, $args) {
        throw new RuntimeException((string)$msg, (int)($args['response'] ?? 0));
    });
    foreach ([$admin->ID, $editor] as $actor) {
        wp_set_current_user($actor);
        try {
            $save($project, $config, $actor === $editor);
            throw new RuntimeException('Unauthorized save succeeded');
        } catch (RuntimeException $error) {
            if ($error->getCode() !== 403) throw $error;
        }
    }
    widget_check(!current_user_can('edit_post_meta', $project, '_vdc_widgets')
        && !get_post_meta($project, '_vdc_widgets', true)['enabled'], 'Editor changed settings');
    echo "Forms, shortcode isolation, per-project widgets, previews and permissions OK.\n";
} finally {
    wp_set_current_user($admin->ID);
    foreach (array_reverse($ids) as $id) wp_delete_post($id, true);
    if ($editor) {
        require_once ABSPATH.'wp-admin/includes/user.php';
        wp_delete_user($editor, $admin->ID);
    }
}
