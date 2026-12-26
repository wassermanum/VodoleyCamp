<?php
/**
 * One-time preparation of the unpublished vodoley-content snapshot.
 * --apply reads a new random hex password from stdin, before exposing the service.
 * --check is a read-only audit once the private media transfer has finished.
 */
if (PHP_SAPI !== 'cli') exit;
if ($argc !== 2 || !in_array($argv[1], ['--apply', '--check'], true)) {
    fwrite(STDERR, "Choose --apply or --check.\n");
    exit(2);
}
const VDC_LOCAL_ORIGIN = 'http://127.0.0.1:9081';

function stage_require(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}

function stage_boot(): string {
    global $wpdb;
    $target = (string) getenv('VDC_URL');
    $url = parse_url($target);
    stage_require(!empty($url['host']) && filter_var($target, FILTER_VALIDATE_URL)
        && $target === 'https://' . $url['host'] . (isset($url['port']) ? ':' . $url['port'] : ''),
        'VDC_URL must be an HTTPS origin without a trailing slash.');
    $_SERVER['HTTP_HOST'] = substr($target, 8);
    $_SERVER['SERVER_NAME'] = $url['host'];
    $_SERVER['SERVER_PORT'] = $url['port'] ?? 443;
    $_SERVER['HTTPS'] = 'on';
    $_SERVER['REQUEST_METHOD'] = 'GET';
    $_SERVER['REQUEST_URI'] = '/';
    $_SERVER['DOCUMENT_ROOT'] = '/var/www/html';
    return $target;
}

/** Read the stored values directly because WP_HOME and WP_SITEURL override get_option(). */
function stage_origin(string $origin): void {
    global $wpdb;
    $stored = $wpdb->get_col("SELECT option_value FROM $wpdb->options WHERE option_name IN ('home','siteurl')");
    stage_require($stored === [$origin, $origin], 'Unexpected origin in restored database.');
}

/** Refuse an unfamiliar export rather than replacing bytes in serialized data. */
function stage_check_links(): void {
    global $wpdb;
    $pattern = '%' . $wpdb->esc_like(VDC_LOCAL_ORIGIN) . '%';
    foreach ([
        $wpdb->posts => ['post_content', 'post_excerpt', 'guid'],
        $wpdb->users => ['user_url'],
        $wpdb->options => ['option_value'],
        $wpdb->postmeta => ['meta_value'],
        $wpdb->usermeta => ['meta_value'],
        $wpdb->termmeta => ['meta_value'],
        $wpdb->commentmeta => ['meta_value'],
    ] as $table => $fields) {
        foreach ($fields as $column) {
            $count = $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM $table WHERE $column LIKE %s", $pattern));
            stage_require((string) $count === '0', "Unexpected local links in $table.$column. Review the export.");
        }
    }
}

function stage_initialize(int $admin, string $target): void {
    global $wpdb;
    $password = rtrim(stream_get_contents(STDIN, 131), "\r\n");
    stage_require((bool) preg_match('/^[a-fA-F0-9]{32,128}$/D', $password), 'Pass a fresh random hex password on stdin.');
    stage_require(!wp_check_password($password, get_userdata($admin)->user_pass), 'Choose a new password.');
    // The local snapshot was never syndicated. Its only origin references are
    // two options, the administrator website field and unpublished GUIDs.
    stage_origin(VDC_LOCAL_ORIGIN);
    stage_require($wpdb->query($wpdb->prepare(
        "UPDATE $wpdb->options SET option_value=%s WHERE option_name IN ('home','siteurl') AND option_value=%s",
        $target, VDC_LOCAL_ORIGIN
    )) === 2, 'Failed to initialize site URLs.');
    wp_cache_delete('alloptions', 'options');
    stage_require($wpdb->update($wpdb->users, ['user_url'=>$target],
        ['ID'=>$admin,'user_url'=>VDC_LOCAL_ORIGIN]) === 1, 'Unexpected restored administrator URL.');
    $changed = $wpdb->query($wpdb->prepare(
        "UPDATE $wpdb->posts SET guid=CONCAT(%s, SUBSTRING(guid, %d)) WHERE guid LIKE %s",
        $target, strlen(VDC_LOCAL_ORIGIN) + 1, $wpdb->esc_like(VDC_LOCAL_ORIGIN . '/') . '%'
    ));
    stage_require($changed !== false && $changed > 0, 'Failed to initialize draft GUIDs.');
    wp_set_password($password, $admin);
    WP_Session_Tokens::get_instance($admin)->destroy_all();
    delete_user_meta($admin, '_application_passwords');
    delete_user_meta($admin, '_vdc_public_view');
    clean_user_cache($admin);
    $user = get_userdata($admin);
    stage_require($user && wp_check_password($password, $user->user_pass) && !$user->user_activation_key
        && !get_user_meta($admin, 'session_tokens', true) && !get_user_meta($admin, '_application_passwords', true),
        'Credential rotation failed.');
    stage_require(add_option('vdc_stage_initialized', 1, '', false), 'Cannot mark this snapshot as initialized.');
}

function stage_audit(int $admin, bool $disk): array {
    global $wpdb;
    $stats = ['records'=>0, 'attachments'=>0, 'paths'=>0, 'positions'=>0];
    wp_set_current_user(0);
    stage_require(!vdc_site_preview() && !vdc_media_can_preview(), 'Guest preview must remain closed.');
    stage_require($wpdb->get_var("SELECT COUNT(*) FROM $wpdb->posts WHERE post_status IN ('publish','future')") === '0',
        'A public or scheduled record was found.');
    $items = get_posts(['post_type'=>array_merge(array_values(vdc_types()), ['attachment']),
        'post_status'=>['draft','inherit'], 'numberposts'=>-1, 'meta_key'=>'_vdc_source', 'update_post_term_cache'=>false]);
    $types = [];
    foreach ($items as $post) $types[$post->ID] = $post->post_type;
    $seen = [];
    foreach ($items as $post) {
        $id = $post->ID;
        $source = get_post_meta($id, '_vdc_source', true);
        stage_require($source && !isset($seen[$source]), 'Missing or duplicate import ID.');
        $seen[$source] = true;
        if ($post->post_type === 'attachment') {
            ++$stats['attachments'];
            $files = vdc_media_files($id);
            stage_require($files && !vdc_media_public($id), 'Attachment missing or publicly visible.');
            foreach ($files as $path) {
                ++$stats['paths'];
                if (!$disk) continue;
                $full = realpath(vdc_media_root() . '/' . $path);
                stage_require($full && str_starts_with($full, vdc_media_root() . '/library/')
                    && is_file($full) && is_readable($full) && filesize($full) && vdc_media_file_id($path) === $id,
                    'Private file missing or indexed incorrectly at attachment ID ' . $id);
            }
            continue;
        }
        ++$stats['records'];
        stage_require($post->post_status === 'draft' && !vdc_get($id), 'Draft visibility failed.');
        $fields = vdc_fields($id);
        foreach (['program'=>'vdc_program','venue'=>'vdc_venue','session'=>'vdc_session'] as $name=>$type) {
            if (!empty($fields[$name])) stage_require(($types[$fields[$name]] ?? '') === $type, 'Broken project link.');
        }
        foreach (vdc_media_references($post) as $file) {
            stage_require(($types[$file] ?? '') === 'attachment' && get_post_meta($id, '_vdc_use_' . $file, true),
                'Missing attachment reference.');
        }
        if ($post->post_type === 'vdc_album') {
            foreach ($fields['photos'] ?? [] as $frame) {
                ++$stats['positions'];
                stage_require(($types[$frame['file'] ?? 0] ?? '') === 'attachment', 'Missing album photo.');
            }
        }
    }
    stage_require($stats === ['records'=>417, 'attachments'=>3174, 'paths'=>9249, 'positions'=>2363],
        'Counts do not match the reviewed vodoley-content snapshot.');
    if ($disk) {
        wp_set_current_user($admin);
        stage_require(vdc_media_can_preview(), 'Editor media preview unavailable.');
        if (!get_user_meta($admin, '_vdc_public_view', true)) {
            stage_require(vdc_site_preview(), 'Editor preview unavailable.');
        }
    }
    return $stats;
}

try {
    $target = stage_boot();
    require '/var/www/html/wp-load.php';
    $wpdb->suppress_errors(true);
    stage_require(wp_get_environment_type() === 'staging' && defined('WP_HOME') && WP_HOME === $target
        && defined('WP_SITEURL') && WP_SITEURL === $target && !is_multisite(), 'Staging configuration required.');
    stage_require(function_exists('vdc_guard_ready') && vdc_guard_ready() && is_writable(vdc_media_root())
        && get_stylesheet() === 'vodoley' && get_option('vdc_import_preview') && !get_option('vdc_demo')
        && !get_option('blog_public'), 'Private import, guard and writable media directory required.');
    $apply = $argv[1] === '--apply';
    stage_require($wpdb->query($apply ? 'START TRANSACTION' : 'START TRANSACTION READ ONLY') !== false,
        'Unable to start a database transaction.');
    $admins = get_users(['role'=>'administrator','fields'=>'ID']);
    stage_require(count($admins) === 1 && $wpdb->get_var("SELECT COUNT(*) FROM $wpdb->users") === '1',
        'Expected only the imported administrator.');
    $admin = (int) $admins[0];
    if ($apply) {
        stage_require(!get_option('vdc_stage_initialized'), 'Already initialized. Use --check.');
        stage_initialize($admin, $target);
    }
    stage_require((bool) get_option('vdc_stage_initialized'), 'Initialization required.');
    stage_origin($target);
    stage_check_links();
    $stats = stage_audit($admin, !$apply);
    stage_require($wpdb->query('COMMIT') !== false, 'Commit failed.');
    echo wp_json_encode($stats + ['disk_checked'=>!$apply]), "\n";
} catch (Throwable $e) {
    if (isset($wpdb)) $wpdb->query('ROLLBACK');
    fwrite(STDERR, get_class($e) === RuntimeException::class ? $e->getMessage() . "\n" : "Staging verification failed.\n");
    exit(1);
}
