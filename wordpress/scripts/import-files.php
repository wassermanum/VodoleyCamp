<?php
/** Stage attachments independently of posts. Worker partitions are zero-based. */
require __DIR__ . '/bootstrap.php';
if (get_option('vdc_demo') || get_option('blog_public')) {
    throw new RuntimeException('Use a clean local WordPress installation with indexing disabled.');
}

// getopt() silently drops an empty --part= argument, which would start worker zero.
$options = [];
foreach (array_slice($argv, 1) as $argument) {
    if (!preg_match('/^--(?:(plan|apply)|(part|parts)=(0|[1-9]\d*))$/D', $argument, $match)) {
        throw new InvalidArgumentException('Use --plan or --apply, optionally --part=0 --parts=4.');
    }
    $name = $match[1] ?: $match[2];
    if (isset($options[$name])) {
        throw new InvalidArgumentException("Duplicate --$name option.");
    }
    $options[$name] = $match[3] ?? true;
}
$apply = isset($options['apply']);
$parts = filter_var($options['parts'] ?? 1, FILTER_VALIDATE_INT);
$part = filter_var($options['part'] ?? 0, FILTER_VALIDATE_INT);
if (($apply && isset($options['plan'])) || isset($options['part']) !== isset($options['parts'])
    || !$parts || $parts < 1 || $part === false || $part < 0 || $part >= $parts) {
    throw new InvalidArgumentException('Use --plan or --apply, optionally --part=0 --parts=4.');
}

if (!vdc_media_root() || !is_writable(vdc_media_root())) {
    throw new RuntimeException('Check the writable private volume.');
}
if ($apply) {
    // Keep both handles open until exit, including during image processing. The
    // kernel releases the locks on worker termination, even after an interrupted run.
    $lock = vdc_media_root() . '/.vdc-file-import';
    $groupLock = fopen($lock, 'c+');
    if (!$groupLock) {
        throw new RuntimeException('Cannot open the attachment import lock.');
    }
    if (flock($groupLock, LOCK_EX | LOCK_NB)) {
        ftruncate($groupLock, 0);
        fwrite($groupLock, (string) $parts);
        fflush($groupLock);
    }
    if (!flock($groupLock, LOCK_SH) || !rewind($groupLock) || stream_get_contents($groupLock) !== (string) $parts) {
        throw new RuntimeException('Another import is already using a different partition count.');
    }
    $workerLock = fopen($lock . '-' . $part, 'c');
    if (!$workerLock || !flock($workerLock, LOCK_EX | LOCK_NB)) {
        throw new RuntimeException("Attachment worker $part of $parts is already running.");
    }
}

$input = '/tmp/vdc-input';
$project = json_decode(file_get_contents($input . '/project.json'), true, 512, JSON_THROW_ON_ERROR);
if (($project['format'] ?? '') !== 'vodoley-1') {
    throw new RuntimeException('Check project.json.');
}
$directories = ['media' => 'media', 'documents' => 'uploads/documents', 'clips' => 'uploads/clips'];
$types = [
    'media' => ['jpg|jpeg|jpe' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'],
    'documents' => ['pdf' => 'application/pdf', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    'clips' => ['mp4' => 'video/mp4'],
];
$sizes = ['vdc-thumb' => 360, 'vdc-card' => 800, 'vdc-large' => 1600];
add_filter('big_image_size_threshold', '__return_false');
add_filter('wp_image_editors', static fn() => ['WP_Image_Editor_GD'], 99);
add_filter('intermediate_image_sizes_advanced', static fn($registered) => array_intersect_key($registered, $sizes));

global $wpdb;
$known = [];
foreach ($wpdb->get_results("SELECT m.post_id, m.meta_value FROM $wpdb->postmeta m
    JOIN $wpdb->posts p ON p.ID=m.post_id WHERE m.meta_key='_vdc_source' AND p.post_type='attachment'") as $item) {
    if (isset($known[$item->meta_value])) {
        throw new RuntimeException('Duplicate attachment source ' . $item->meta_value);
    }
    $known[$item->meta_value] = (int) $item->post_id;
}

$queue = [];
$index = 0;
foreach ($directories as $kind => $dir) {
    $rows = $project['data'][$kind] ?? null;
    if (!is_array($rows)) {
        throw new RuntimeException("Missing list: $kind.");
    }
    foreach ($rows as $item) {
        if ($index++ % $parts !== $part) {
            continue;
        }
        $number = (int) $item['id'];
        $key = "$kind:$number";
        $name = $item['filename'] ?? '';
        $source = "$input/$dir/$name";
        $format = wp_check_filetype($name, $types[$kind]);
        if (!$number || isset($queue[$key]) || !$format['type'] || strpbrk($name, "/\\") !== false
            || !is_file($source) || is_link($source) || !filesize($source)
            || ($kind === 'media' && wp_get_image_mime($source) !== $format['type'])) {
            throw new RuntimeException("Invalid attachment or missing source: $key");
        }
        $queue[$key] = [$kind, $item, $source, $format['type'], strtolower($format['ext'])];
    }
}
unset($project);

$summary = ['mode' => $apply ? 'apply' : 'plan', 'part' => $part, 'parts' => $parts,
    'total' => count($queue), 'new' => 0, 'resume' => 0, 'unchanged' => 0];
foreach ($queue as $key => [$kind, $item, $source, $mime, $extension]) {
    $id = $known[$key] ?? 0;
    $digest = hash_file('sha256', $source);
    $base = vdc_media_root() . '/library/import/' . $kind;
    $file = $base . '/' . (int) $item['id'] . '-' . substr($digest, 0, 20) . '.' . $extension;
    if ($id) {
        $previous = get_post_meta($id, '_vdc_import_digest', true);
        if (($previous && $previous !== $digest) || get_attached_file($id) !== $file) {
            throw new RuntimeException("Changed source or destination: $key");
        }
        if ($previous && is_file($file)) {
            $files = vdc_media_files($id);
            if ($files && !array_filter($files, static fn($path) => !is_file(vdc_media_root() . '/' . $path))) {
                ++$summary['unchanged'];
                continue;
            }
        }
        ++$summary['resume'];
    } else {
        ++$summary['new'];
    }
    if (!$apply) {
        continue;
    }
    if (!wp_mkdir_p($base)) {
        throw new RuntimeException('Cannot create private import directory.');
    }
    // Prepare the bytes away from every routable filename. Interruption is retryable.
    if (!is_file($file)) {
        $tmp = "$base/.tmp-" . wp_generate_uuid4() . '.' . $extension;
        try {
            if (!copy($source, $tmp)) {
                throw new RuntimeException("Copy failed: $key");
            }
            if ($kind === 'media') {
                $result = vdc_media_sanitize($tmp);
                if (is_wp_error($result)) {
                    throw new RuntimeException($key . ' ' . $result->get_error_message());
                }
            }
            if (!rename($tmp, $file)) {
                throw new RuntimeException("Cannot stage file: $key");
            }
        } finally {
            if (is_file($tmp)) {
                wp_delete_file($tmp);
            }
        }
    }
    if (!$id) {
        $meta = ['_vdc_source' => $key];
        if ($kind === 'media') {
            $meta['_wp_attachment_image_alt'] = sanitize_text_field($item['alt'] ?? '');
            foreach (['photoYear', 'photoSeason'] as $tag) {
                if (!empty($item[$tag])) {
                    $meta['_vdc_' . $tag] = sanitize_text_field($item[$tag]);
                }
            }
        } else {
            $meta['_vdc_approved'] = (int) !empty($item['approved']);
        }
        $id = wp_insert_attachment(wp_slash([
            'post_title' => sanitize_text_field(($item['title'] ?? '') ?: (($item['alt'] ?? '') ?: $item['filename'])),
            'post_name' => 'vdc-file-' . $kind . '-' . (int) $item['id'],
            'post_mime_type' => $mime,
            'post_status' => 'inherit',
            'meta_input' => $meta,
        ]), $file, 0, true);
        if (is_wp_error($id)) {
            throw new RuntimeException($key . ' ' . $id->get_error_message());
        }
    }
    $metadata = $kind === 'media' ? wp_generate_attachment_metadata($id, $file) : ['filesize' => filesize($file)];
    if ($kind === 'media') {
        foreach ($sizes as $name => $width) {
            // WordPress deliberately skips near-identical resizes, e.g. 801×1200 to 800×1199.
            if (empty($metadata['width']) || (image_resize_dimensions($metadata['width'], $metadata['height'], $width, 0)
                    && empty($metadata['sizes'][$name]))) {
                throw new RuntimeException("Missing image variant $name for $key");
            }
        }
    }
    wp_update_attachment_metadata($id, $metadata);
    update_post_meta($id, '_vdc_import_digest', $digest);
    if (($summary['new'] + $summary['resume']) % 100 === 0) {
        fwrite(STDERR, 'Part ' . $part . ': ' . ($summary['new'] + $summary['resume']) . " files ready\n");
        wp_cache_flush_runtime();
    }
}
echo wp_json_encode($summary) . "\n";
