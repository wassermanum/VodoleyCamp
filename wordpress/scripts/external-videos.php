<?php
/** Compare --plan locally and on the server. --apply requires the local plan's digest. */
if (PHP_SAPI !== 'cli') exit;
$url = parse_url(getenv('VDC_URL') ?: '');
if (empty($url['host'])) throw new RuntimeException('VDC_URL is required.');
$_SERVER['HTTP_HOST'] = $url['host'].(isset($url['port']) ? ':'.$url['port'] : '');
$_SERVER['SERVER_NAME'] = $url['host'];
$_SERVER['SERVER_PORT'] = $url['port'] ?? 443;
$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['REQUEST_URI'] = '/';
if ($url['scheme'] === 'https') $_SERVER['HTTPS'] = 'on';
require '/var/www/html/wp-load.php';

function vdc_video_check(bool $ok, string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}
function vdc_video_inventory(): array {
    $files = $links = [];
    $root = vdc_media_root();
    vdc_video_check($root !== '' && is_dir($root), 'Missing private volume');
    foreach (get_posts(['post_type'=>'vdc_video', 'post_status'=>['publish','draft','private','future','pending'],
        'numberposts'=>-1, 'orderby'=>'ID', 'order'=>'ASC']) as $entry) {
        $fields = vdc_fields($entry->ID);
        $link = $fields['url'] ?? '';
        vdc_video_check(filter_var($link, FILTER_VALIDATE_URL) && str_starts_with($link, 'https://')
            && wp_parse_url($link, PHP_URL_HOST) !== wp_parse_url(home_url(), PHP_URL_HOST),
            "Video $entry->ID requires an external HTTPS link");
        $links[$entry->ID] = $link;
        if (empty($fields['clip'])) continue;
        $id = (int)$fields['clip'];
        $relative = get_post_meta($id, '_wp_attached_file', true);
        $path = $root.'/'.$relative;
        vdc_video_check(get_post_type($id) === 'attachment' && get_post_mime_type($id) === 'video/mp4'
            && preg_match('~^library/import/clips/[0-9]+-[a-f0-9]{20}\.mp4$~D', $relative)
            && !is_link($path) && realpath($path) === $path && get_attached_file($id, true) === $path
            && is_file($path) && vdc_media_files($id) === [$relative]
            && array_map('intval', vdc_media_owners($id)) === [$entry->ID],
            "Unexpected file or additional references for attachment $id");
        $sha = hash_file('sha256', $path);
        vdc_video_check($sha && str_contains($relative, substr($sha, 0, 20)), "Unexpected bytes in attachment $id");
        $files[$entry->ID] = ['id'=>$id, 'relative'=>$relative, 'sha'=>$sha, 'bytes'=>filesize($path)];
    }
    return [$links, $files];
}

$mode = $argv[1] ?? '';
vdc_video_check(in_array($mode, ['--plan', '--apply'], true), 'Use --plan or --apply LOCAL_DIGEST.');
[$links, $files] = vdc_video_inventory();
$digest = hash('sha256', wp_json_encode([$links, $files]));
echo wp_json_encode(['links'=>count($links), 'clips'=>count($files), 'bytes'=>array_sum(array_column($files,'bytes')),
    'link_digest'=>hash('sha256', wp_json_encode($links)), 'digest'=>$digest])."\n";
if ($mode === '--plan' || !$files) exit;
vdc_video_check(wp_get_environment_type() === 'staging' && defined('VDC_EXTERNAL_VIDEO_ONLY')
    && VDC_EXTERNAL_VIDEO_ONLY && hash_equals($digest, $argv[2] ?? ''), 'Wrong host, media policy or local inventory.');
// Unlink only the attachment field. Leave the video post, title, external URL,
// programme, menu order, publication state and all unrelated media untouched.
foreach ($files as $owner => $file) {
    $fields = vdc_fields($owner);
    vdc_video_check((int)$fields['clip'] === $file['id'] && $fields['url'] === $links[$owner], 'Content changed.');
    $next = $fields;
    unset($next['clip']);
    vdc_video_check((bool)update_post_meta($owner, '_vdc', wp_slash($next), $fields), 'Could not detach clip.');
    if (vdc_media_owners($file['id']) || !wp_delete_attachment($file['id'], true)) {
        update_post_meta($owner, '_vdc', wp_slash($fields), $next);
        throw new RuntimeException('Attachment still in use.');
    }
    vdc_video_check(!is_file(vdc_media_root().'/'.$file['relative']), 'File was not removed.');
}
[$after, $remaining] = vdc_video_inventory();
vdc_video_check(!$remaining && $links === $after, 'Unexpected inventory after migration.');
echo "External URLs preserved.\n";
