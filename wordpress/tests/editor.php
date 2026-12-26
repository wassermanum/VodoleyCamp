<?php
/** Local integration check. Creates independent records and removes only those IDs. */
require '/opt/vodoley/bootstrap.php';

function editor_check(bool $result, string $message): void {
    if (!$result) {
        throw new RuntimeException($message);
    }
}

$created = [];
$user = get_users(['role'=>'administrator','number'=>1])[0] ?? null;
if (!$user) throw new RuntimeException('Run setup first.');
wp_set_current_user($user->ID);
if (count(get_users(['role'=>'administrator','number'=>2])) === 1) {
    editor_check(!current_user_can('delete_user', $user->ID), 'Last administrator deletion');
    editor_check(!current_user_can('promote_user', $user->ID), 'Last administrator role removal');
}
$prefix = 'vdc-test-'.wp_generate_uuid4();
$create = static function (string $type, array $fields) use (&$created, $prefix): int {
    $result = wp_insert_post(['post_type'=>$type, 'post_status'=>'publish',
        'post_title'=>$prefix.'-'.$type, 'post_content'=>'Публичный текст',
        'meta_input'=>['_vdc'=>$fields]], true);
    if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
    $created[] = $result;
    return $result;
};
$save = static function ($id, $fields) {
    $_POST = [
        'post_ID'=>$id, 'vdc_nonce'=>wp_create_nonce('vdc_edit_'.$id),
        'vdc_complete'=>1, 'vdc_version'=>vdc_terms_version($id), 'vdc'=>wp_slash($fields),
    ];
    try {
        $result = wp_update_post(['ID'=>$id, 'post_name'=>'do-not-change-'.$id], true);
        if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
    } finally {
        $_POST = [];
    }
};
$proposal = static fn($id, $mode) => ['mode'=>$mode, 'version'=>vdc_terms_version($id),
    'draft_version'=>vdc_terms_draft_version($id)];
$user_id = 0;
try {
    $program = $create('vdc_program', ['summary'=>'Сюжет']);
    $slug = get_post($program)->post_name;
    $save($program, ['summary'=>'Новый сюжет', 'activities'=>[['title'=>'Театр','image'=>'0']]]);
    editor_check(get_post($program)->post_name === $slug, 'Published slug changed');
    editor_check(vdc_fields($program)['activities'][0]['title'] === 'Театр', 'Missing nested row');
    $venue = $create('vdc_venue', ['locality'=>'Полянка','listed'=>true]);
    $session = $create('vdc_session', ['program'=>$program,'season'=>'summer','plannedYear'=>2099,'enrollment'=>'announced']);
    $fields = ['program'=>$program, 'venue'=>$venue, 'enrollment'=>'open', 'season'=>'summer',
        'startDay'=>'2099-06-07','endDay'=>'2099-06-17','minAge'=>'8','maxAge'=>'14',
        'bookingURL'=>'https://example.org/apply','remainingPlaces'=>'12','price'=>'0'];
    $save($session, $fields);
    $stored = vdc_fields($session);
    editor_check($stored['price'] === 0 && $stored['remainingPlaces'] === 12 && $stored['plannedYear'] === null, 'Date conversion or price');
    editor_check($stored['venueLocality'] === 'Полянка', 'Venue snapshot');
    $invalid = 0;
    foreach ([['endDay'=>null],['bookingURL'=>null],['maxAge'=>7],['venue'=>null]] as $error) {
        try {
            vdc_admin_session($session, $error + $stored, $stored, true);
        } catch (InvalidArgumentException $expected) {
            ++$invalid;
        }
    }
    editor_check($invalid === 4, 'Incomplete published session accepted');
    $request = $proposal($session, 'stage') + ['cost'=>'18500','places'=>'0'];
    vdc_save_terms($session, $request);
    editor_check(vdc_fields($session)['price'] === 0, 'Draft leaked');
    $conflict = false;
    try {
        vdc_save_terms($session, $request);
    } catch (RuntimeException $expected) {
        $conflict = true;
    }
    editor_check($conflict, 'Stale request was accepted');
    vdc_save_terms($session, $proposal($session, 'publish'));
    $view = vdc_session(vdc_get($session));
    editor_check($view['price'] === 18500 && $view['booking'] === null, 'Published terms');
    $revisions = wp_get_post_revisions($session);
    editor_check((vdc_fields(reset($revisions)->ID)['price'] ?? null) === 18500, 'Metadata missing in revision');
    vdc_save_terms($session, $proposal($session, 'stage') + ['cost'=>'17500','places'=>'7']);
    vdc_save_terms($session, $proposal($session, 'update') + ['cost'=>'','places'=>'']);
    $view = vdc_session(vdc_get($session));
    editor_check($view['price'] === null && $view['remainingPlaces'] === null && !empty($view['booking']), 'Unknown price and places');
    editor_check(get_post($session)->post_content === 'Публичный текст', 'Terms overwrote the document');
    $conflict = false;
    try {
        vdc_save_terms($session, $proposal($session, 'publish'));
    } catch (RuntimeException $expected) {
        $conflict = true;
    }
    editor_check($conflict, 'Stale proposal was published');
    vdc_save_terms($session, $proposal($session, 'discard'));
    $course = $create('vdc_course', []);
    vdc_save_terms($course, $proposal($course, 'update') + ['cost'=>'1200 ₽ в месяц','places'=>'']);
    editor_check(vdc_fields($course)['fee'] === '1200 ₽ в месяц', 'Course fee');
    $review = $create('vdc_review', ['approved'=>true]);
    $save($review, ['signature'=>'Одобрено','approved'=>1]);
    $approved = wp_get_post_revisions($review);
    $revision = reset($approved)->ID;
    $editor = wp_insert_user(['user_login'=>$prefix, 'user_pass'=>wp_generate_password(50), 'role'=>'editor']);
    if (is_wp_error($editor)) throw new RuntimeException($editor->get_error_message());
    $user_id = $editor;
    wp_set_current_user($user_id);
    $save($review, ['signature'=>'Обновлено','approved'=>1]);
    editor_check(!vdc_visible($review), 'Editor could approve a review');
    wp_restore_post_revision($revision);
    editor_check(!vdc_visible($review), 'Restoring a revision bypassed approval');
    editor_check(!current_user_can('delete_post', $session), 'Editor could delete a session');
    $save($session, ['timeZone'=>'Asia/Omsk'] + $fields);
    editor_check(vdc_fields($session)['timeZone'] === 'Europe/Moscow', 'Editor could change protected fields');
    echo "Editor, publication checks, terms, conflicts, revisions and permissions OK.\n";
} finally {
    wp_set_current_user($user->ID);
    foreach (array_reverse($created) as $id) wp_delete_post($id, true);
    if ($user_id) {
        require_once ABSPATH.'wp-admin/includes/user.php';
        wp_delete_user($user_id, $user->ID);
    }
}
