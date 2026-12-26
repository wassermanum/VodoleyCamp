<?php
/** Run on the isolated demo, optionally with one page cache enabled. */
require '/opt/vodoley/bootstrap.php';

function cache_verify(bool $ok, string $test): void {
    if (!$ok) throw new RuntimeException("Cache test failed: $test");
}
cache_verify(get_option('vdc_demo') && !get_option('blog_public'), 'Requires a local demo');
cache_verify(!vdc_cache_dynamic_path('news/karta') && !vdc_cache_dynamic_path('about'), 'Static pages allowed');
foreach (['', '/sessions', 'seasons/2027/summer', 'courses/slug', 'programs/x',
          'photos/x/frames', 'vdc-file/library/a.jpg', 'wp-sitemap-posts-page-1.xml', 'sitemap_index.xml'] as $path) {
    cache_verify(vdc_cache_dynamic_path($path), "Excluded $path");
}
cache_verify(vdc_guard_machine_response('/photos/x/frames?pg=2', []), 'Frame buffer bypass');
cache_verify(vdc_guard_machine_response('/', ['vdc_frames' => '1']), 'Preview buffer bypass');
cache_verify(!vdc_guard_machine_response('/news', []), 'Allow HTML');

function cache_probe(string $path, int $status = 200, string $cookie = ''): string {
    $headers = ['Host' => $_SERVER['HTTP_HOST'], 'User-Agent' => 'Mozilla/5.0 (Vodoley HTTP test)'];
    if ($cookie !== '') $headers['Cookie'] = $cookie;
    $r = wp_remote_get('http://127.0.0.1'.$path, ['headers' => $headers, 'timeout' => 20, 'redirection' => 0]);
    cache_verify(!is_wp_error($r) && wp_remote_retrieve_response_code($r) === $status, "Status $status on $path");
    $cache = wp_remote_retrieve_header($r, 'cache-control');
    cache_verify(str_contains($cache, 'no-store') && str_contains($cache, 'private'), "Cache-Control $path");
    cache_verify(!wp_remote_retrieve_header($r, 'x-wp-super-cache'), "Unexpected cache hit on $path");
    return wp_remote_retrieve_body($r);
}
foreach (['/', '/sessions', '/sessions?age=8', '/photos', '/courses/fotostudiya'] as $path) {
    cache_probe($path);
    cache_probe($path);
}
cache_probe('/vdc-file/library/no-such-photo.jpg', 404);
cache_probe('/?vdc_preview=0', 404);
cache_probe('/wp-json/wp/v2/media', 404);
$frames = json_decode(cache_probe('/photos/lesnye-tropy/frames'), true, 512, JSON_THROW_ON_ERROR);
cache_verify(count($frames['frames']) === 24, 'Intact gallery JSON');
if (vdc_own_seo()) cache_verify(simplexml_load_string(cache_probe('/sitemap.xml')) !== false, 'Intact XML');

$session = get_page_by_path('lesnaya-smena', OBJECT, ['vdc_session']);
$uid = (int) get_users(['role' => 'administrator', 'number' => 1, 'fields' => 'ID'])[0];
$sessions = WP_Session_Tokens::get_instance($uid);
$expires = time() + 180;
$token = $sessions->create($expires);
$cookie = LOGGED_IN_COOKIE.'='.wp_generate_auth_cookie($uid, $expires, 'logged_in', $token);
$id = 0;
try {
    wp_set_current_user($uid);
    $marker = 'vdc-cache-'.wp_generate_uuid4();
    $data = ['edition' => $marker, 'price' => 18291, 'enrollment' => 'open',
        'remainingPlaces' => 8, 'bookingURL' => 'https://example.invalid/'.$marker] + vdc_fields($session->ID);
    $id = wp_insert_post(['post_type' => 'vdc_session', 'post_status' => 'draft',
        'post_title' => $marker, 'post_name' => $marker, 'meta_input' => ['_vdc' => $data]]);
    cache_verify($id > 0, 'Draft created');
    $preview = '/?vdc_preview='.$id.'&preview=true';
    cache_verify(str_contains(cache_probe($preview, 200, $cookie), $marker), 'Draft visible to admin');
    cache_verify(!str_contains(cache_probe($preview, 404), $marker), 'Draft hidden from guests');
    wp_publish_post($id);
    $path = '/sessions/'.$id;
    $before = vdc_session(vdc_get($id));
    foreach ([$path, '/sessions'] as $url) {
        cache_verify(str_contains(cache_probe($url), $before['priceText']), "Initial price $url");
    }
    // Isolate the invalidation caused by a quick edit without waiting for shutdown.
    remove_action('shutdown', 'vdc_purge_page_cache', 1);
    vdc_save_terms($id, ['mode' => 'update', 'version' => vdc_terms_version($id),
        'draft_version' => vdc_terms_draft_version($id), 'places' => '0', 'cost' => '19372']);
    cache_verify(has_action('shutdown', 'vdc_purge_page_cache') === 1, 'Quick edit purge');
    $after = vdc_session(vdc_get($id));
    foreach ([$path, '/sessions'] as $url) {
        $html = cache_probe($url);
        cache_verify(str_contains($html, $after['priceText']) && !str_contains($html, $before['priceText'])
            && !str_contains($html, $data['bookingURL']), "Price and booking changed $url");
    }
    wp_update_post(['ID' => $id, 'post_status' => 'draft']);
    cache_verify(!str_contains(cache_probe($path, 404), $marker), 'Withdrawn session stays hidden');
} finally {
    if ($id) wp_delete_post($id, true);
    $sessions->destroy($token);
    wp_set_current_user(0);
}
echo "Cache policy, preview isolation, quick edits, withdrawal, gallery and API OK.\n";
