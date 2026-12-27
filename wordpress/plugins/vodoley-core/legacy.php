<?php
defined('ABSPATH') || exit;

/** null: not an old address. false: known, but with no published replacement.
 * A signed-in editor must never be able to create a permanent redirect to a draft.
 */
function vdc_legacy_target(string $path): string|false|null {
    if ($path === '' || strlen($path) > 1024 || preg_match('~%(?:2f|5c|00)~i', $path)) return null;
    $path = trim(rawurldecode($path), '/');
    $directory = [
        'about-us/locations'=>'venues', 'coaches'=>'team', 'foto'=>'photos', 'video'=>'videos',
        'blog'=>'news', 'otzivi'=>'reviews',
    ][$path] ?? null;
    if ($directory) return home_url('/'.$directory);
    if (in_array($path, ['category/news','category/announce','category/лагерь'], true)) {
        return home_url('/news?category='.rawurlencode(substr($path, 9)));
    }

    static $index;
    $index ??= require __DIR__.'/legacy-map.php';
    $rule = $index[hash('sha256', $path)] ?? null;
    if ($rule === null) return null;
    if (is_string($rule)) {
        $type = vdc_types()[explode(':', $rule, 2)[0]];
        $ids = get_posts(['post_type'=>$type, 'post_status'=>'publish', 'numberposts'=>2, 'fields'=>'ids',
            'meta_key'=>'_vdc_source', 'meta_value'=>$rule]);
        if (count($ids) !== 1 || !vdc_visible($ids[0])) return false;
        if ($type === 'vdc_album' && !vdc_media_album_has_frame($ids[0])) return false;
        return vdc_url($ids[0]);
    }

    // Old pages held ten items. Locate a matching item in today's public order
    // and direct to its page of twelve, even after new entries were published.
    [$collection, $category, $ids] = $rule;
    $sources = array_fill_keys(array_map(static fn($id) => $collection.':'.$id, $ids), true);
    $position = 0;
    foreach (vdc_all($collection) as $row) {
        if (!vdc_visible($row['id']) || ($category && ($row['category'] ?? '') !== $category)) continue;
        if (isset($sources[get_post_meta($row['id'], '_vdc_source', true)])) {
            $args = $category ? ['category'=>rawurlencode($category)] : [];
            if ($position >= 12) $args['pg'] = intdiv($position, 12) + 1;
            return add_query_arg($args, home_url('/'.$collection));
        }
        ++$position;
    }
    return false;
}

function vdc_legacy_route(string $path): ?array {
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)
        || isset($_GET['preview']) || isset($_GET['vdc_preview']) || isset($_GET['vdc_frames'])) return null;
    $target = vdc_legacy_target($path);
    if ($target === null) return null;
    if (!$target) return ['kind'=>'404'];
    wp_safe_redirect($target, 301, 'Vodoley');
    exit;
}
