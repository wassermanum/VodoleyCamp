<?php
/** Rebuild the private WordPress library from a read-only Payload volume. */
if (PHP_SAPI !== 'cli') exit;
if (count($argv) !== 2 || !in_array($argv[1], ['--apply','--check'], true)) {
    throw new InvalidArgumentException('Choose --apply or --check.');
}
$apply = $argv[1] === '--apply';
$url = parse_url(getenv('VDC_URL') ?: '');
if (empty($url['host'])) throw new RuntimeException('Set VDC_URL.');
$_SERVER['HTTP_HOST'] = $url['host'].(isset($url['port']) ? ':'.$url['port'] : '');
$_SERVER['SERVER_NAME'] = $url['host'];
$_SERVER['SERVER_PORT'] = $url['port'] ?? ($url['scheme'] === 'https' ? 443 : 80);
$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['REQUEST_URI'] = '/';
$_SERVER['DOCUMENT_ROOT'] = '/var/www/html';
if ($url['scheme'] === 'https') $_SERVER['HTTPS'] = 'on';
require '/var/www/html/wp-load.php';
if (wp_get_environment_type() !== 'staging' || !function_exists('vdc_media_root')
    || !($root = vdc_media_root()) || ($apply && !is_writable($root))) {
    throw new RuntimeException('Requires staging, the active plugin and a private media volume.');
}
require_once ABSPATH.'wp-admin/includes/image.php';
require_once ABSPATH.'wp-admin/includes/file.php';
require_once ABSPATH.'wp-admin/includes/media.php';
global $wpdb;
if ($wpdb->query('SET SESSION TRANSACTION READ ONLY') === false) {
    throw new RuntimeException('Database must support read-only sessions.');
}
add_filter('wp_image_editors', static fn() => ['WP_Image_Editor_GD'], 99);
umask(0077);
set_time_limit(0);
$manifest = json_decode(file_get_contents('/opt/media.json'), true, 512, JSON_THROW_ON_ERROR);
if (!$manifest || !is_array($manifest)) throw new RuntimeException('Expected a non-empty image manifest.');
foreach ($manifest as $path => $digest) {
    if (!preg_match('~^library/import/(media|documents|clips)/[0-9]+-[a-f0-9]{20}(-[0-9]+x[0-9]+)?\.[a-z0-9]+$~D', $path)
        || !is_string($digest) || !preg_match('/^[a-f0-9]{64}$/D', $digest)) {
        throw new RuntimeException('Invalid imported path or digest.');
    }
}
$stats = ['mode'=>$argv[1], 'attachments'=>0, 'paths'=>count($manifest), 'unchanged'=>0,
    'sources_found'=>0, 'copied'=>0, 'sanitized'=>0, 'resized'=>0];
$missing = $manifest;
$expected = [];
$tasks = [];
$sourceHashes = [];
$ids = get_posts(['post_type'=>'attachment','post_status'=>'inherit','numberposts'=>-1,
    'fields'=>'ids','meta_key'=>'_vdc_import_digest','update_post_term_cache'=>false]);
update_meta_cache('post', $ids);
foreach ($ids as $id) {
    $files = vdc_media_files($id);
    $digest = get_post_meta($id,'_vdc_import_digest',true);
    if (!$files || !preg_match('/^[a-f0-9]{64}$/D',$digest)) throw new RuntimeException('Invalid attachment.');
    $original = $files[0];
    ++$stats['attachments'];
    foreach ($files as $relative) {
        if (!isset($manifest[$relative]) || isset($expected[$relative])) {
            throw new RuntimeException('Database and media manifest disagree.');
        }
        $expected[$relative] = true;
        $dest = "$root/$relative";
        if (is_file($dest) && realpath($dest) === $dest && hash_file('sha256',$dest) === $manifest[$relative]) {
            unset($missing[$relative]);
            ++$stats['unchanged'];
        } elseif ($apply) {
            $tasks[$id] = [$original, $digest, $files];
            if (isset($missing[$original])) $sourceHashes[$digest] = true;
        }
    }
}
if (count($expected) !== count($manifest)) throw new RuntimeException('Incomplete attachment metadata.');
unset($expected);
fwrite(STDERR, 'Verified '.$stats['unchanged'].' of '.$stats['paths']." paths.\n");

// Match by hash, ignoring old names and directory layout. Never follow symlinks.
$source = '/opt/payload-files';
$matches = [];
if ($sourceHashes && is_readable($source) && is_dir($source)) {
    $walk = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($source, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::LEAVES_ONLY, RecursiveIteratorIterator::CATCH_GET_CHILD
    );
    foreach ($walk as $entry) {
        if ($entry->isLink() || !$entry->isFile() || !$entry->isReadable()) continue;
        $hash = @hash_file('sha256',$entry->getPathname());
        if ($hash && isset($sourceHashes[$hash])) {
            $matches[$hash] = $entry->getPathname();
            unset($sourceHashes[$hash]);
            if (!$sourceHashes) break;
        }
    }
}
$stats['sources_found'] = count($matches);
if ($tasks) fwrite(STDERR, 'Matched '.count($matches)." unique sources.\n");

// Render beside the final library, but outside its URL namespace. A mismatch
// remains in the delta list. Only bytes matching the WP snapshot can be served.
$work = $root.'/.stage-'.wp_generate_uuid4();
if ($tasks && !mkdir($work,0700)) throw new RuntimeException('Cannot create workspace.');
$registered = array_intersect_key(wp_get_registered_image_subsizes(), array_flip(['vdc-thumb','vdc-card','vdc-large']));
$done = 0;
foreach ($tasks as $id => [$original, $digest, $files]) {
    if (++$done % 200 === 0) fwrite(STDERR, "Processed $done of ".count($tasks)." attachments.\n");
    $dir = dirname("$root/$original");
    if (!wp_mkdir_p($dir) || realpath($dir) !== $dir) throw new RuntimeException('Invalid target directory.');
    $image = str_starts_with($original,'library/import/media/');
    $temp = $work.'/'.basename($original);
    try {
        if (isset($missing[$original])) {
            if (!isset($matches[$digest]) || !@copy($matches[$digest],$temp)) continue;
            if ($image && is_wp_error(vdc_media_sanitize($temp))) continue;
            if (hash_file('sha256',$temp) !== $manifest[$original]) continue;
        } elseif (!copy("$root/$original",$temp)) {
            continue;
        }
        if ($image && count($files)>1) {
            $editor = wp_get_image_editor($temp);
            if (!is_wp_error($editor)) {
                $sizes = wp_get_attachment_metadata($id)['sizes'] ?? [];
                $editor->multi_resize(array_intersect_key($registered, $sizes));
            }
            unset($editor);
        }
        foreach ($files as $relative) {
            if (!isset($missing[$relative])) continue;
            $candidate = $work.'/'.basename($relative);
            if (!is_file($candidate) || hash_file('sha256',$candidate) !== $manifest[$relative]) continue;
            if (!rename($candidate,"$root/$relative")) throw new RuntimeException('Media install failed.');
            unset($missing[$relative]);
            ++$stats[$relative === $original ? ($image ? 'sanitized' : 'copied') : 'resized'];
        }
    } finally {
        foreach (glob($work.'/*') as $scratch) unlink($scratch);
    }
}
if ($tasks) rmdir($work);
$stats['missing'] = count($missing);
$report = tempnam('/tmp','vdc-delta-');
if (!$report || file_put_contents($report, json_encode(array_keys($missing),JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)) === false
    || !rename($report,'/tmp/vdc-missing.json')) throw new RuntimeException('Could not write delta report.');
echo wp_json_encode($stats)."\n";
exit($missing ? 2 : 0);
