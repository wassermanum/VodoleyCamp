<?php
/** Local fixture, no option writes or plugin activation. */
require '/opt/vodoley/bootstrap.php';
function seo_check(bool $ok, string $label): void {
    if (!$ok) throw new RuntimeException($label);
}
seo_check(get_option('vdc_demo') && !get_option('blog_public'), 'Requires a closed demo site');

function seo_guest(string $path): string {
    $r = wp_remote_get('http://127.0.0.1'.$path, [
        'headers' => ['Host' => $_SERVER['HTTP_HOST']], 'redirection' => 0, 'timeout' => 20,
    ]);
    seo_check(!is_wp_error($r) && wp_remote_retrieve_response_code($r) === 200, 'GET '.$path);
    seo_check(str_contains(wp_remote_retrieve_header($r, 'x-robots-tag'), 'noindex'), 'Robots header '.$path);
    return wp_remote_retrieve_body($r);
}
foreach (['/sitemap.xml', '/sitemap_index.xml', '/post-sitemap.xml', '/vodoley-sitemap.xml', '/wp-sitemap-posts-post-1.xml'] as $path) {
    $xml = seo_guest($path);
    seo_check(simplexml_load_string($xml) !== false && !str_contains($xml, '<loc>'), 'Closed map '.$path);
}
$course = get_page_by_path('fotostudiya', OBJECT, ['vdc_course']);
seo_check(apply_filters('wpseo_enable_editor_features_vdc_session', null) === true
    && apply_filters('wpseo_enable_editor_features_vdc_session', false) === false, 'Yoast editor defaults');
foreach (['wpseo_accessible_post_types', 'rank_math/excluded_post_types'] as $hook) {
    $types = apply_filters($hook, ['post' => 'post']);
    seo_check(!array_diff(VDC_SEO_TYPES, $types) && !isset($types['vdc_review']), 'SEO editor types '.$hook);
}
$guide = get_page_by_path('sobrat-ryukzak', OBJECT, ['page']);
$meta = vdc_seo_meta(['kind' => 'guide', 'id' => $guide->ID, 'path' => 'parents/sobrat-ryukzak']);
seo_check(str_contains($meta['description'], 'вместе Пусть'), 'Heading and paragraph should be separated');
foreach (['/sessions' => 'Наши проекты', '/courses/fotostudiya' => 'Городская фотостудия'] as $path => $name) {
    $html = seo_guest($path.'?utm_source=demo');
    $head = explode('</head>', $html)[0];
    seo_check(substr_count($head, '<title>') === 1 && substr_count($head, 'name="description"') === 1, 'Metadata '.$path);
    if (vdc_own_seo()) {
        seo_check(str_contains($head, '<title>'.$name.' · Водолей</title>'), 'Title '.$path);
        seo_check(substr_count($head, 'rel="canonical"') === 1 && str_contains($head, 'rel="canonical" href="'.home_url($path).'"'), 'Canonical '.$path);
    }
}
// Exercise the real query vars received by third-party integrations.
$wp = new WP();
$wp->request = 'courses/fotostudiya';
do_action_ref_array('parse_request', [&$wp]);
$query = new WP_Query($wp->query_vars);
seo_check($query->is_singular('vdc_course') && $query->get_queried_object_id() === $course->ID, 'Wrong queried object');

// Test public-mode generation in this CLI process only.
add_filter('pre_option_blog_public', static fn() => '1');
seo_check(apply_filters('wp_robots', ['index' => true])['index'] ?? false, 'Public robots preserved');
$xml = vdc_sitemap_xml(true);
seo_check(simplexml_load_string($xml) && str_contains($xml, '/courses/fotostudiya')
    && str_contains($xml, '/sessions/') && str_contains($xml, '/seasons/') && str_contains($xml, '/photos/lesnye-tropy')
    && !str_contains($xml, '/vdc-file/') && !str_contains($xml, '/news/fotoprogulka'), 'Supplemental sitemap');
$album = get_page_by_path('lesnye-tropy', OBJECT, ['vdc_album']);
$photo = (int) vdc_get($album->ID)['photos'][0]['file'];
$photo_url = wp_get_attachment_url($photo);
seo_check(vdc_seo_image_allowed($photo_url), 'Published photo');
// Simulate withdrawal without touching the actual demo metadata.
$hidden = static fn($value, $id, $key) => $key === '_vdc_hidden' ? '1' : $value;
add_filter('get_post_metadata', $hidden, 10, 3);
seo_check(!str_contains(vdc_sitemap_xml(true), '/photos/lesnye-tropy'), 'Hidden album in sitemap');
foreach (['/yoast/v1/get_head', '/rankmath/v1/getHead'] as $route) {
    $lookup = new WP_REST_Request('GET', $route);
    $lookup->set_param('url', home_url('/photos/lesnye-tropy'));
    seo_check(is_wp_error(apply_filters('rest_pre_dispatch', null, rest_get_server(), $lookup)), 'Hidden album lookup '.$route);
    $lookup->set_param('url', home_url('/courses/fotostudiya'));
    seo_check(!apply_filters('rest_pre_dispatch', null, rest_get_server(), $lookup), 'Public course lookup '.$route);
}
$images = [['url' => $photo_url], ['url' => home_url('/logo.png')]];
$presentation = apply_filters('wpseo_frontend_presentation', (object) ['open_graph_images' => $images]);
seo_check($presentation->open_graph_images === [$images[1]]
    && !apply_filters('wpseo_twitter_image', $photo_url)
    && !apply_filters('rank_math/opengraph/facebook/image_array', $images[0]), 'Private social image');
foreach (['wpseo_schema_graph', 'rank_math/json_ld'] as $hook) {
    seo_check(apply_filters($hook, $images) === [$images[1]], 'Private schema image '.$hook);
}
foreach (['wpseo_sitemap_urlimages', 'rank_math/sitemap/urlimages'] as $hook) {
    seo_check(!apply_filters($hook, [['src' => $photo_url]]), 'Private image in sitemap '.$hook);
}
remove_filter('get_post_metadata', $hidden);
$url = home_url('/vodoley-sitemap.xml');
seo_check(in_array($url, array_column(apply_filters('wpseo_sitemap_index_links', []), 'loc'), true), 'Yoast sitemap index');
seo_check(str_contains(apply_filters('rank_math/sitemap/index', ''), '<loc>'.$url.'</loc>'), 'Rank Math sitemap index');
foreach (['wpseo_sitemap_entry', 'rank_math/sitemap/entry'] as $hook) {
    foreach (['post' => 'news/fotoprogulka', 'page' => 'about/o-lagere'] as $type => $path) {
        $post = get_page_by_path(basename($path), OBJECT, [$type]);
        $entry = apply_filters($hook, ['loc' => get_permalink($post)], 'post', $post);
        seo_check($entry['loc'] === home_url('/'.$path), 'Native sitemap URL '.$hook.' '.$type);
    }
}
echo "SEO routes, metadata, closed maps and provider sitemap hooks OK.\n";
