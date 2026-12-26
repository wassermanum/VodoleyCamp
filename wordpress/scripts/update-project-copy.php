<?php
/** One-time editorial update for existing installations, including imported drafts. */
if (PHP_SAPI !== 'cli') exit;
if ($argc !== 2 || !in_array($argv[1], ['--plan', '--apply'], true)) {
    throw new InvalidArgumentException('Use --plan or --apply.');
}
$apply = $argv[1] === '--apply';
$url = parse_url(getenv('VDC_URL') ?: '');
if (empty($url['host'])) throw new RuntimeException('Set VDC_URL.');
$_SERVER['HTTP_HOST'] = $url['host'].(isset($url['port']) ? ':'.$url['port'] : '');
$_SERVER['SERVER_NAME'] = $url['host'];
$_SERVER['SERVER_PORT'] = $url['port'] ?? ($url['scheme'] === 'https' ? 443 : 80);
$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['REQUEST_URI'] = '/';
if ($url['scheme'] === 'https') $_SERVER['HTTPS'] = 'on';
require '/var/www/html/wp-load.php';
if (!in_array(wp_get_environment_type(), ['local', 'staging'], true) || !function_exists('vdc_fields')) {
    throw new RuntimeException('Expected a local or staging Vodoley installation.');
}

$demo = (bool) get_option('vdc_demo');
$oldTitle = $demo ? 'Каникулы вместе' : 'Детские проекты';
$oldIntro = $demo
    ? 'Лесные экспедиции, кино и вечера у костра. Загородные смены и городские мастерские для ребят от 9 до 16 лет.'
    : 'Городские лагеря, занятия и выездные смены на каникулах для детей и подростков.';
$newIntro = 'Городские проекты, занятия и выездные смены на каникулах для детей и подростков.';
$count = 0;
global $wpdb;
if ($apply && $wpdb->query('START TRANSACTION') === false) throw new RuntimeException('Cannot start transaction.');
try {
    $posts = get_posts(['post_type' => ['vdc_home', 'vdc_course'], 'post_status' => ['publish', 'draft', 'pending'],
        'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC']);
    foreach ($posts as $post) {
        $id = $post->ID;
        $title = $post->post_title;
        $body = $post->post_content;
        $fields = vdc_fields($id);
        $changes = [];
        if ($post->post_type === 'vdc_home') {
            if ($title === $oldTitle) $title = 'Детский отдых';
            if (($fields['intro'] ?? '') === $oldIntro) {
                $fields['intro'] = $newIntro;
                $changes['meta_input'] = ['_vdc' => $fields];
            }
        } else {
            $title = str_replace('Городской лагерь', 'Городской проект', $title);
            $body = str_replace('городского лагеря', 'городского проекта', $body);
        }
        if ($title !== $post->post_title) $changes['post_title'] = $title;
        if ($body !== $post->post_content) $changes['post_content'] = $body;
        if (!$changes) continue;
        ++$count;
        echo $post->post_name.' ('.$post->post_status.'): '.implode(', ', array_keys($changes))."\n";
        if (!$apply) continue;
        $result = wp_update_post(wp_slash(['ID' => $id] + $changes), true);
        if (is_wp_error($result)) throw new RuntimeException($result->get_error_message());
        $saved = get_post($id);
        if ($saved->post_title !== $title || $saved->post_content !== $body || vdc_fields($id) !== $fields
            || $saved->post_status !== $post->post_status || $saved->post_name !== $post->post_name) {
            throw new RuntimeException('Unexpected change to '.$post->post_name);
        }
    }
    if ($apply && $wpdb->query('COMMIT') === false) throw new RuntimeException('Commit failed.');
    echo ($apply ? 'Updated' : 'Planned').": $count\n";
} catch (Throwable $e) {
    if ($apply) $wpdb->query('ROLLBACK');
    throw $e;
}
