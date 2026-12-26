<?php
defined('ABSPATH') || exit;

// Rank Math defines its version even before completing/skipping the wizard.
// Check the actual frontend registered on plugins_loaded (priority 15).
function vdc_rank_math_ready(): bool {
    if (!defined('RANK_MATH_VERSION')) return false;
    if (!is_admin()) return did_action('rank_math/frontend/loaded') > 0;
    return is_callable(['RankMath\Helper', 'is_invalid_registration']) && !RankMath\Helper::is_invalid_registration();
}

function vdc_seo_provider(): string {
    $rank = vdc_rank_math_ready();
    if (defined('WPSEO_VERSION')) return $rank ? 'conflict' : 'yoast';
    if ($rank) return 'rank-math';
    return apply_filters('vdc_use_builtin_seo', true) ? 'builtin' : 'external';
}

function vdc_own_seo(): bool {
    return vdc_seo_provider() === 'builtin';
}

// Only post types with their own public detail screen belong in the SEO editor.
// No changes to public, show_in_rest, rewrite or the WordPress capability map.
const VDC_SEO_TYPES = ['vdc_session', 'vdc_course', 'vdc_album', 'vdc_person'];
// Yoast only seeds its editor defaults for public post types. Supply the
// missing default without overriding a deliberate opt-out for that type.
foreach (VDC_SEO_TYPES as $type) {
    add_filter('wpseo_enable_editor_features_'.$type, static fn($enabled) => $enabled ?? true);
}
foreach (['wpseo_accessible_post_types', 'wpseo_indexable_forced_included_post_types',
          'rank_math/excluded_post_types'] as $hook) {
    add_filter($hook, static function ($types) {
        foreach (VDC_SEO_TYPES as $type) {
            if (post_type_exists($type)) $types[$type] = $type;
        }
        return $types;
    });
}

function vdc_seo_public(): bool {
    return wp_get_environment_type() !== 'staging' && (bool) get_option('blog_public');
}

function vdc_seo_noindex(): bool {
    return !vdc_seo_public() || !empty($GLOBALS['vdc_preview_id']) || vdc_site_preview();
}

add_filter('wp_headers', static function ($headers) {
    if (vdc_seo_noindex()) $headers['X-Robots-Tag'] = 'noindex, nofollow';
    return $headers;
});
add_filter('wp_robots', static function ($robots) {
    if (!vdc_seo_noindex()) return $robots;
    unset($robots['index'], $robots['follow']);
    return ['noindex' => true, 'nofollow' => true] + $robots;
}, PHP_INT_MAX);
foreach (['wpseo_robots_array', 'rank_math/frontend/robots'] as $hook) {
    add_filter($hook, static fn($robots) => vdc_seo_noindex()
        ? ['index' => 'noindex', 'follow' => 'nofollow'] : $robots, PHP_INT_MAX);
}

// A provider may keep a social image after an album is withdrawn or the file
// is hidden. Consult the live media policy, even for an authenticated preview.
function vdc_seo_image_allowed($url): bool {
    if (!is_string($url) || !str_contains($url, '/vdc-file/')) return true;
    $file = vdc_media_relative($url);
    return $file && vdc_media_public(vdc_media_file_id($file));
}
add_filter('wpseo_frontend_presentation', static function ($presentation) {
    // An empty wpseo_opengraph_image result would restore the original URL.
    $presentation->open_graph_images = array_values(array_filter(
        (array) $presentation->open_graph_images, static fn($image) => vdc_seo_image_allowed($image['url'] ?? '')
    ));
    return $presentation;
}, 99);
add_filter('wpseo_twitter_image', static fn($url) => vdc_seo_image_allowed($url) ? $url : '', 99);
foreach (['facebook', 'twitter'] as $network) {
    add_filter('rank_math/opengraph/'.$network.'/image_array',
        static fn($image) => vdc_seo_image_allowed($image['url'] ?? '') ? $image : [], 99);
}
function vdc_seo_filter_images(array $data): array {
    $list = array_is_list($data);
    foreach ($data as $key => $value) {
        if (is_array($value)) {
            $data[$key] = vdc_seo_filter_images($value);
            if (!$data[$key]) unset($data[$key]);
        } elseif (!vdc_seo_image_allowed($value)) {
            if (in_array($key, ['url', 'contentUrl', '@id'], true)) return [];
            unset($data[$key]);
        }
    }
    return $list ? array_values($data) : $data;
}
foreach (['wpseo_schema_graph', 'rank_math/json_ld'] as $hook) {
    add_filter($hook, 'vdc_seo_filter_images', PHP_INT_MAX);
}
// All managed files send X-Robots-Tag: noindex. Exclude them even when
// currently accessible, as native image sitemaps may be cached separately.
foreach (['wpseo_sitemap_urlimages', 'wpseo_sitemap_urlimages_front_page',
          'wpseo_sitemap_urlimages_term', 'rank_math/sitemap/urlimages'] as $hook) {
    add_filter($hook, static fn($images) => array_values(array_filter($images,
        static fn($image) => !str_contains($image['src'] ?? '', '/vdc-file/'))), 99);
}
// Headless lookups bypass our normal route resolution. A published album can
// cease to be public without changing its own post_status.
add_filter('rest_pre_dispatch', static function ($response, $server, $request) {
    if (!preg_match('~^/(?:yoast/v1/get_head|rankmath/v1/getHead)/?$~iD', $request->get_route())
        || vdc_media_can_preview()) return $response;
    $url = $request->get_param('url');
    $base = home_url('/');
    if (is_string($url) && str_starts_with($url, $base) && !wp_parse_url($url, PHP_URL_QUERY)) {
        $path = trim(rawurldecode((string) wp_parse_url(substr($url, strlen($base)), PHP_URL_PATH)), '/');
        if ($path === '' || isset(VDC_SECTIONS[$path])) return $response;
        $parts = explode('/', $path);
        if (count($parts) === 2 && vdc_lookup(...$parts)) return $response;
        if (str_starts_with($path, 'seasons/') && (vdc_route_path($path)['kind'] ?? '') === 'season') return $response;
    }
    return new WP_Error('rest_not_found', 'Материал не найден.', ['status' => 404]);
}, 10, 3);

/** Custom records stay out of plugin-generated maps. Only our own map checks
 * the publication status of the entire program, session and album chain. */
foreach (['wpseo_sitemap_exclude_post_type', 'rank_math/sitemap/exclude_post_type'] as $hook) {
    add_filter($hook, static fn($skip, $type) => $skip || str_starts_with($type, 'vdc_')
        || $type === 'attachment', 20, 2);
}
foreach (['wpseo_sitemap_entry', 'rank_math/sitemap/entry'] as $hook) {
    add_filter($hook, static function ($entry, $kind, $post) {
        if (!$entry || $kind !== 'post' || !in_array($post->post_type ?? '', ['post', 'page'], true)) return $entry;
        if (!vdc_visible($post->ID)) return false;
        $entry['loc'] = vdc_url((int) $post->ID);
        return $entry;
    }, 20, 3);
}

/** Keep per-record exclusions and canonical overrides, even on our own XML endpoint. */
function vdc_seo_include(int $id): bool {
    if (!vdc_visible($id)) return false;
    $provider = vdc_seo_provider();
    if ($provider === 'yoast') {
        $noindex = (int) get_post_meta($id, '_yoast_wpseo_meta-robots-noindex', true);
        if ($noindex === 1 || (!$noindex && class_exists('WPSEO_Options')
            && WPSEO_Options::get('noindex-'.get_post_type($id), false))) return false;
        $canonical = get_post_meta($id, '_yoast_wpseo_canonical', true);
    } elseif ($provider === 'rank-math') {
        if (class_exists('RankMath\Helper') && !RankMath\Helper::is_post_indexable($id)) return false;
        $canonical = get_post_meta($id, 'rank_math_canonical_url', true);
    }
    return empty($canonical) || untrailingslashit($canonical) === untrailingslashit(vdc_url($id));
}

function vdc_sitemap_xml(bool $supplement = false): string {
    $links = [];
    if (vdc_seo_public()) {
        // The plugin's post/page maps already contain the front page and editorial pages.
        if (!$supplement) $links[home_url('/')] = true;
        foreach (array_keys(VDC_SECTIONS) as $path) $links[home_url('/'.$path)] = true;
        $collections = ['sessions', 'courses', 'people', 'albums'];
        if (!$supplement) array_push($collections, 'news', 'pages');
        $excluded = vdc_seo_provider() === 'yoast'
            ? array_fill_keys(wp_parse_id_list(apply_filters('wpseo_exclude_from_sitemap_by_post_ids', [])), true)
            : [];
        foreach ($collections as $key) {
            foreach (vdc_all($key) as $row) {
                if (isset($excluded[$row['id']]) || !vdc_seo_include($row['id'])) continue;
                $links[vdc_url($row)] = true;
                if ($key !== 'sessions' || ($row['enrollment'] ?? '') === 'cancelled') continue;
                $s = vdc_session($row);
                if ($s['year'] && isset(vdc_seasons()[$s['season']])
                    && ($s['past'] || empty(vdc_fields($s['program'])['archived']))) {
                    $links[home_url('/seasons/'.$s['year'].'/'.$s['season'])] = true;
                }
            }
        }
    }
    $xml = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    foreach (array_keys($links) as $url) $xml .= '<url><loc>'.esc_xml($url).'</loc></url>';
    return $xml.'</urlset>';
}

add_filter('wpseo_sitemap_index_links', static function ($links) {
    if (vdc_seo_public()) $links[] = ['loc' => home_url('/vodoley-sitemap.xml')];
    return $links;
});
add_filter('rank_math/sitemap/index', static function ($xml) {
    if (!vdc_seo_public()) return $xml;
    return $xml.'<sitemap><loc>'.esc_xml(home_url('/vodoley-sitemap.xml')).'</loc></sitemap>';
});
add_filter('wp_sitemaps_enabled', static fn($enabled) => $enabled && !vdc_own_seo() && vdc_seo_public());
add_filter('robots_txt', static function ($txt, $public) {
    if (!$public || !vdc_seo_public()) return "User-agent: *\nDisallow: /\n";
    return vdc_own_seo() ? $txt."\nSitemap: ".home_url('/sitemap.xml')."\n" : $txt;
}, PHP_INT_MAX, 2);

// Resolve before either provider interprets "vodoley" as a custom post type.
add_action('parse_request', static function ($wp) {
    if (is_admin() || isset($wp->query_vars['rest_route'])) return;
    $path = trim($wp->request, '/');
    $supplement = $path === 'vodoley-sitemap.xml' && in_array(vdc_seo_provider(), ['yoast', 'rank-math'], true);
    $closed = !vdc_seo_public() && (isset($wp->query_vars['sitemap'])
        || preg_match('~^(?:[\w-]+-)?sitemap(?:_index|[0-9]+|-[\w-]+)?\.xml$~iD', $path));
    if (!$closed && !$supplement && !($path === 'sitemap.xml' && vdc_own_seo())) return;
    header('Content-Type: application/xml; charset=UTF-8');
    header('X-Robots-Tag: noindex');
    nocache_headers();
    echo vdc_sitemap_xml($supplement);
    exit;
}, -10);

function vdc_seo_meta(array $route): array {
    $kind = $route['kind'];
    $item = vdc_get((int) $route['id']);
    $name = $item['title'] ?? VDC_SECTIONS[$kind] ?? 'Страница не найдена';
    $description = $item['description'] ?? $item['bio'] ?? $item['body'] ?? '';
    if ($kind === 'season') $name = vdc_seasons()[$route['season']].' '.$route['year'];
    if ($item && $kind === 'session') {
        $s = vdc_session($item);
        $name = $s['title'].' · '.$s['period'];
        $description = vdc_get((int) $item['program'])['summary'] ?? $description;
    }
    $title = $kind === 'home' ? 'Водолей — детский лагерь' : $name.' · Водолей';
    $description = preg_replace('~</?(?:p|br|div|li|ul|ol|h[1-6]|blockquote|td|th)\b[^>]*>~i', ' ', strip_shortcodes($description));
    $description = wp_trim_words(wp_strip_all_tags($description, true), 26);
    if ($description === '') {
        $description = 'Городские и выездные проекты «Водолея» для детей и подростков. Программы, даты, фотографии и отзывы.';
        if ($kind !== 'home') $description = $name.'. '.$description;
    }
    $query = array_filter(array_intersect_key($_GET, array_flip(['pg', 'program', 'category', 'season', 'year', 'age', 'venue'])), 'is_scalar');
    if (isset($query['pg']) && (int) $query['pg'] <= 1) unset($query['pg']);
    $url = $item ? vdc_url($item) : home_url('/'.$route['path']);
    $canonical = esc_url_raw(add_query_arg(array_map('rawurlencode', wp_unslash($query)), $url));
    return compact('title', 'description', 'canonical');
}

/** The provider controls all real posts and the homepage. Directories and seasons
 * have no native post, so their title, metadata and social cards must be supplied. */
function vdc_seo_route(array $route): void {
    if ($route['kind'] === '404') return;
    $provider = vdc_seo_provider();
    if (in_array($provider, ['external', 'conflict'], true)) return;
    $meta = vdc_seo_meta($route);
    if ($provider === 'builtin') {
        add_filter('pre_get_document_title', static fn() => esc_html($meta['title']));
        add_action('wp_head', static function () use ($meta) {
            echo '<link rel="canonical" href="'.esc_url($meta['canonical']).'">'.PHP_EOL;
            echo '<meta name="description" content="'.esc_attr($meta['description']).'">'.PHP_EOL;
        }, 3);
        return;
    }
    $virtual = !$route['id'] && $route['kind'] !== 'home';
    $fields = [
        'title' => ['wpseo_title', 'wpseo_opengraph_title', 'wpseo_twitter_title',
            'rank_math/frontend/title', 'rank_math/opengraph/facebook/og_title', 'rank_math/opengraph/twitter/twitter_title'],
        'description' => ['wpseo_metadesc', 'wpseo_opengraph_desc', 'wpseo_twitter_description',
            'rank_math/frontend/description', 'rank_math/opengraph/facebook/og_description', 'rank_math/opengraph/twitter/twitter_description'],
        'canonical' => ['wpseo_canonical', 'wpseo_opengraph_url', 'rank_math/frontend/canonical', 'rank_math/opengraph/url'],
    ];
    foreach ($fields as $field => $hooks) {
        foreach ($hooks as $hook) {
            add_filter($hook, static fn($value) => $virtual || trim((string) $value) === '' ? $meta[$field] : $value, 20);
        }
    }
    if (!$virtual) return;
    foreach (['wpseo_schema_graph', 'rank_math/json_ld'] as $hook) {
        add_filter($hook, static function ($graph) use ($meta) {
            // Directory queries look like the blog front page to both providers.
            $graph = array_filter($graph, static fn($node) => !array_intersect(
                (array) ($node['@type'] ?? []), ['WebPage', 'CollectionPage', 'BreadcrumbList', 'Article', 'BlogPosting']
            ));
            $graph[] = ['@type' => 'CollectionPage', '@id' => $meta['canonical'].'#webpage',
                'url' => $meta['canonical'], 'name' => $meta['title'], 'description' => $meta['description']];
            return array_values($graph);
        }, 100);
    }
}
