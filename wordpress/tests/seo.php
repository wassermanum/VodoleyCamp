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
seo_check(trim(seo_guest('/robots.txt')) === "User-agent: *\nDisallow: /", 'Closed robots');
seo_check(vdc_seo_text('<p>Море &amp; лес</p><p>Лето<br>в лагере</p>') === 'Море & лес Лето в лагере', 'Rich text metadata');
seo_check(vdc_legacy_target('https://outside.invalid/') === null && vdc_legacy_target('docs/file.docx') === null,
    'No redirects for unknown files and URLs');
seo_check(vdc_legacy_target('autumn-2026-1smena') === false, 'No public counterpart, no redirect');
seo_check(vdc_legacy_target('category/news/page/9999') === null, 'Unknown legacy page');
foreach (['/blog/'=>'/news', '/foto'=>'/photos', '/coaches/'=>'/team'] as $path => $target) {
    $r = wp_remote_get('http://127.0.0.1'.$path, ['headers'=>['Host'=>$_SERVER['HTTP_HOST']], 'redirection'=>0, 'timeout'=>20]);
    $code = wp_remote_retrieve_response_code($r);
    seo_check($code === 301 && wp_remote_retrieve_header($r, 'location') === home_url($target), 'Legacy redirect '.$path);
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
        seo_check(substr_count($head, 'property="og:url"') === 1 && str_contains($head, 'property="og:url" content="'.home_url($path).'"'), 'Open Graph URL');
        seo_check(preg_match_all('~<script type="application/ld\+json">(.+?)</script>~s', $head, $found) === 1, 'Single schema graph');
        $graph = json_decode($found[1][0], true, 512, JSON_THROW_ON_ERROR);
        seo_check($graph['@context'] === 'https://schema.org' && $graph['@graph'][2]['url'] === home_url($path)
            && !str_contains($found[1][0], '/vdc-file/'), 'Public graph only');
    }
}
if (vdc_own_seo()) {
    $head = explode('</head>', seo_guest('/photos/lesnye-tropy?pg=2&age=9&utm_source=campaign'))[0];
    seo_check(str_contains($head, 'Страница 2') && str_contains($head, 'rel="canonical" href="'.home_url('/photos/lesnye-tropy?pg=2').'"'),
        'Each album page is canonical to itself');
    $head = explode('</head>', seo_guest('/news/fotoprogulka?pg=2'))[0];
    seo_check(str_contains($head, 'BlogPosting') && str_contains($head, 'rel="canonical" href="'.home_url('/news/fotoprogulka').'"'),
        'Blog post schema and canonical ignore extraneous parameters');
}
$_GET = ['utm_medium'=>'email','program'=>'summer','session'=>'13','age'=>'11','page'=>'2','year'=>'2028'];
seo_check(vdc_seo_query('photos') === ['program'=>'summer','session'=>'13','year'=>'2028','pg'=>'2'], 'Gallery filters');
seo_check(vdc_seo_query('sessions') === ['year'=>'2028','age'=>'11','pg'=>'2'] && vdc_seo_query('course') === [], 'Parameter allowlist');
$_GET = [];
// Exercise the real query vars received by third-party integrations.
$wp = new WP();
$wp->request = 'courses/fotostudiya';
do_action_ref_array('parse_request', [&$wp]);
$query = new WP_Query($wp->query_vars);
seo_check($query->is_singular('vdc_course') && $query->get_queried_object_id() === $course->ID, 'Wrong queried object');

// Test public-mode generation in this CLI process only.
add_filter('pre_option_blog_public', static fn() => '1');
seo_check(apply_filters('wp_robots', ['index' => true])['index'] ?? false, 'Public robots preserved');
if (vdc_own_seo()) {
    $robots = apply_filters('robots_txt', "User-agent: *\nDisallow: /wp-admin/\nSitemap: ".home_url('/wp-sitemap.xml')."\n", 1);
    seo_check(substr_count($robots, 'Sitemap:') === 1 && str_contains($robots, home_url('/sitemap.xml')), 'Canonical sitemap in robots');
}
$GLOBALS['vdc_route']['seo_query'] = ['age'=>'9'];
$directives = apply_filters('wp_robots', ['index'=>true]);
seo_check(isset($directives['noindex']) && empty($directives['index']) && empty($directives['nofollow']), 'Filtered routes allow crawling links');
$GLOBALS['vdc_route']['seo_query'] = [];
$xml = vdc_sitemap_xml(true);
seo_check(simplexml_load_string($xml) && str_contains($xml, '/courses/fotostudiya')
    && str_contains($xml, '/sessions/') && str_contains($xml, '/seasons/') && str_contains($xml, '/photos/lesnye-tropy')
    && !str_contains($xml, '/vdc-file/') && !str_contains($xml, '/news/fotoprogulka'), 'Supplemental sitemap');
$album = get_page_by_path('lesnye-tropy', OBJECT, ['vdc_album']);
$session = get_page_by_path('lesnaya-smena', OBJECT, ['vdc_session']);
$index = require WP_PLUGIN_DIR.'/vodoley-core/legacy-map.php';
seo_check(count($index) === 284 && $index[hash('sha256','autumn-2026-1smena')] === 'sessions:1', 'Migration index');
// Simulate the import identity on the demo fixture without modifying any records.
$import = static function ($rows, $q) use ($session) {
    return $q->get('meta_key') === '_vdc_source' && $q->get('meta_value') === 'sessions:1' ? [$session->ID] : $rows;
};
add_filter('posts_pre_query', $import, 10, 2);
seo_check(vdc_legacy_target('/autumn-2026-1smena/') === vdc_url($session->ID), 'Resolve actual destination');
$unlinked = static fn($value, $id, $key) => $key === '_vdc' && $id === $session->ID ? [['program'=>0]] : $value;
add_filter('get_post_metadata', $unlinked, 10, 3);
seo_check(vdc_legacy_target('autumn-2026-1smena') === false, 'No redirect if program is missing');
remove_filter('get_post_metadata', $unlinked);
remove_filter('posts_pre_query', $import);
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
