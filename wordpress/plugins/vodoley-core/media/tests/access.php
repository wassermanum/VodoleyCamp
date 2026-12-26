<?php
/** Run inside the WordPress container on the isolated local site. */
if (PHP_SAPI !== 'cli') {
    exit(1);
}
require '/opt/vodoley/bootstrap.php';

(static function () {
    $check = static function ($condition, string $test) {
        if (!$condition) {
            throw new RuntimeException('Photo test failed: ' . $test);
        }
    };
    $probe = static function (string $url, int $status, string $method = 'GET', array $headers = []) use ($check) {
        // The published host port maps to port 80 from within the Apache container.
        $response = wp_remote_request('http://127.0.0.1' . wp_parse_url($url, PHP_URL_PATH), [
            'method' => $method, 'redirection' => 0, 'timeout' => 15,
            'headers' => $headers + ['Host' => $_SERVER['HTTP_HOST']],
        ]);
        if (is_wp_error($response)) {
            throw new RuntimeException($response->get_error_message());
        }
        $actual = wp_remote_retrieve_response_code($response);
        $check($actual === $status, "$method returned $actual, expected $status");
        $check(str_contains(wp_remote_retrieve_header($response, 'cache-control'), 'no-store'), 'cache');
        return wp_remote_retrieve_body($response);
    };
    $tmp = wp_tempnam('vdc-photo.jpg');
    $owner = $gallery = $id = $album = $frame = 0;
    $user = get_current_user_id();
    try {
        // A portrait rotated by camera orientation. EXIF must disappear after upload.
        imagejpeg(imagecreatetruecolor(850, 1680), $tmp);
        $exif = "Exif\0\0II" . pack('vVvvvVvxxV', 42, 8, 1, 274, 3, 1, 6, 0);
        $bytes = substr_replace(file_get_contents($tmp), "\xff\xe1" . pack('n', strlen($exif) + 2) . $exif, 2, 0);
        file_put_contents($tmp, $bytes);
        $check(exif_read_data($tmp)['Orientation'] === 6, 'fixture');
        $result = media_handle_sideload([
            'name' => 'vdc-' . wp_generate_uuid4() . '.jpg',
            'tmp_name' => $tmp, 'error' => 0, 'size' => strlen($bytes), 'type' => 'image/jpeg',
        ], 0);
        $check(!is_wp_error($result), is_wp_error($result) ? $result->get_error_message() : 'sideload');
        $id = (int) $result;
        $file = get_attached_file($id);
        $check(str_starts_with($file, vdc_media_root() . '/library/'), 'private directory');
        $check(getimagesize($file)[0] === 1680, 'rotation');
        $check(!str_contains(file_get_contents($file), "Exif\0\0"), 'full-size metadata stripped');
        foreach (['vdc-thumb' => 360, 'vdc-card' => 800, 'vdc-large' => 1600] as $name => $width) {
            [$url, $actual] = wp_get_attachment_image_src($id, $name);
            $check($actual === $width, 'dimensions ' . $name);
            $check(vdc_media_file_id(vdc_media_relative($url)) === $id, 'owner ' . $name);
        }
        $original = wp_get_attachment_url($id);
        $check(vdc_media_file_id(vdc_media_relative($original)) === $id, 'original');
        $check(!vdc_media_public($id), 'not yet published');
        $probe($original, 404);
        $probe($url, 404);
        $owner = wp_insert_post(['post_type' => 'page', 'post_status' => 'draft', 'post_title' => 'Media check',
            'post_content' => '<img src="' . esc_url($url) . '">']);
        $check(!vdc_media_public($id), 'draft with inline image');
        wp_publish_post($owner);
        $check(vdc_media_public($id), 'published inline URL');
        $inline = '<p>Photo <a href="' . $original . '"><img src="' . $url . '"></a></p>';
        $check(vdc_media_filter_html($inline) === $inline, 'preserve public inline photo');
        $check($probe($original, 200) === file_get_contents($file), 'original bytes');
        $check(getimagesizefromstring($probe($url, 200))[0] === 1600, 'variant bytes');
        $probe($url, 200, 'HEAD');
        $check($probe($url, 206, 'GET', ['Range' => 'bytes=0-1']) === "\xff\xd8", 'range');
        $gallery = wp_insert_post(['post_type' => 'post', 'post_status' => 'publish', 'post_title' => 'Test',
            'post_content' => '[gallery ids="' . $id . '"]']);
        wp_update_post(['ID' => $owner, 'post_status' => 'draft']);
        $check(vdc_media_public($id), 'shared gallery still published');
        $probe($url, 200);
        update_post_meta($id, '_vdc_hidden', 1);
        $check(!vdc_media_public($id), 'admin override');
        $hidden = vdc_media_filter_html($inline);
        $check(str_contains($hidden, 'Photo') && !str_contains($hidden, '/vdc-file/')
            && !str_contains($hidden, '<img'), 'suppress hidden inline photo and link');
        $probe($original, 404);
        delete_post_meta($id, '_vdc_hidden');
        $check(vdc_media_public($id), 'override removed');
        wp_update_post(['ID' => $gallery, 'post_content' => '']);
        $check(!vdc_media_public($id), 'last visible reference removed');
        $probe($original, 404);
        $probe($url, 404);
        wp_update_post(['ID' => $gallery, 'post_content' => '<!-- wp:image {"id":' . $id . '} /-->']);
        $check(vdc_media_public($id), 'image block');
        wp_update_post(['ID' => $gallery, 'post_password' => 'example']);
        $check(!vdc_media_public($id), 'password protected');
        $data = wp_upload_bits(wp_generate_uuid4() . '.jpg', null, file_get_contents($file));
        $check(empty($data['error']), 'upload second attachment');
        $frame = wp_insert_attachment(['post_mime_type' => 'image/jpeg', 'post_status' => 'inherit'], $data['file']);
        $album = wp_insert_post(['post_type' => 'vdc_album', 'post_status' => 'publish',
            'post_title' => 'Media cover test', 'meta_input' => ['_vdc' => [
                'general' => true, 'cover' => $id, 'photos' => [['file' => $frame]],
            ]]]);
        $check(vdc_media_public($id) && vdc_media_public($frame), 'published independent cover');
        update_post_meta($frame, '_vdc_hidden', 1);
        $check(!vdc_media_public($id), 'no cover grant for album with no visible frames');
        $probe($original, 404);
        delete_post_meta($frame, '_vdc_hidden');
        $check(vdc_media_public($id), 'cover returns with frames');
        wp_update_post(['ID' => $album, 'post_status' => 'draft']);
        $check(!vdc_media_public($id), 'withdrawn album cover');
        $check(!wp_delete_attachment($id, true), 'protect referenced attachment');
        wp_set_current_user(0);
        $check(rest_do_request('/wp/v2/media/' . $id)->get_status() === 404, 'private REST attachment');
        $check(rest_do_request('/wp/v2/media')->get_status() === 404, 'private REST collection');
    } finally {
        wp_set_current_user($user);
        if ($owner) {
            wp_delete_post($owner, true);
        }
        if ($gallery) {
            wp_delete_post($gallery, true);
        }
        if ($album) {
            wp_delete_post($album, true);
        }
        if ($frame) {
            $check(wp_delete_attachment($frame, true), 'delete album frame');
        }
        if ($id) {
            $check(wp_delete_attachment($id, true), 'delete unreferenced attachment');
        }
        if (is_file($tmp)) {
            wp_delete_file($tmp);
        }
    }
    echo "VDC photo upload, orientation, variants and publication checks passed.\n";
})();
