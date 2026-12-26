<?php
defined('ABSPATH') || exit;

const VDC_SECTIONS = [
    'sessions'=>'Наши проекты','photos'=>'Фото и видео','parents'=>'Подготовка к поездке',
    'about'=>'О нас','info'=>'Условия и документы','contact'=>'Контакты','team'=>'Наша команда',
    'reviews'=>'Отзывы','venues'=>'Базы отдыха','news'=>'Новости','videos'=>'Видео',
];
const VDC_DETAIL = [
    'sessions'=>['vdc_session','session'], 'courses'=>['vdc_course','course'],
    'news'=>['post','article'], 'photos'=>['vdc_album','album'], 'team'=>['vdc_person','person'],
    'about'=>['page','guide'], 'parents'=>['page','guide'], 'info'=>['page','guide'],
    'programs'=>['vdc_program','program'],
];

function vdc_url(array|int $item): string {
    $id=is_array($item)?(int)$item['id']:$item;
    $post=get_post($id);
    if (!$post) return home_url('/');
    $slug=$post->post_name;
    if ($post->post_type==='vdc_program') {
        $best=vdc_projects(['program'=>$id,'history'=>true,'limit'=>1]);
        return $best ? vdc_url($best[0]) : home_url('/sessions');
    }
    $path=match ($post->post_type) {
        'vdc_session'=>'sessions/'.(get_post_meta($id,'_vdc_path_id',true) ?: $id),
        'vdc_album'=>"photos/$slug", 'vdc_course'=>"courses/$slug", 'vdc_person'=>"team/$slug",
        'page'=>(vdc_fields($id)['section']??'parents').'/'.$slug, 'post'=>"news/$slug",
        'vdc_venue'=>'venues?venue='.$id, 'vdc_settings'=>'contact',
        'vdc_review'=>'reviews#review-'.$id, 'vdc_video'=>'videos#video-'.$id,
        default=>'',
    };
    return home_url('/'.$path);
}

function vdc_album_frames(int $id,int $page): array {
    $album=vdc_get($id);
    $photos=$album['photos']??[];
    $frames=[];
    $pageSize=24;
    $total=count($photos);
    foreach (array_slice($photos, ($page-1)*$pageSize, $pageSize) as $row) {
        $file=(int)$row['file'];
        if (!vdc_media_public($file) && !(vdc_previewing($id) && vdc_media_can_preview())) continue;
        $img=wp_get_attachment_image_src($file,'vdc-large');
        if (!$img) continue;
        $frames[]=['src'=>$img[0],'ratio'=>$img[1]/max(1,$img[2]),
            'alt'=>get_post_meta($file,'_wp_attachment_image_alt',true) ?: 'Фотография',
            'caption'=>$row['caption']??''];
    }
    return compact('frames','total','page','pageSize');
}

function vdc_preview_environment(): bool {
    if (wp_get_environment_type()==='local') return true;
    return wp_get_environment_type()==='staging' && defined('VDC_STAGING_PREVIEW') && VDC_STAGING_PREVIEW
        && is_ssl() && wp_parse_url(home_url(), PHP_URL_SCHEME)==='https'
        && strtolower($_SERVER['HTTP_HOST']??'')===strtolower(wp_parse_url(home_url(), PHP_URL_HOST));
}
function vdc_site_preview(): bool {
    return !is_admin() && vdc_preview_environment() && get_option('vdc_import_preview')
        && current_user_can('edit_others_posts') && !get_user_meta(get_current_user_id(),'_vdc_public_view',true);
}

function vdc_previewing(int $id): bool {
    return (($GLOBALS['vdc_preview_id']??0)===$id || vdc_site_preview()) && current_user_can('edit_post',$id);
}

add_action('admin_bar_menu', static function ($bar) {
    $item=(int)($GLOBALS['vdc_route']['id']??0);
    if ($item && current_user_can('edit_post',$item)) {
        $bar->add_node(['id'=>'vdc_edit','title'=>'Изменить материал','href'=>get_edit_post_link($item,'raw')]);
    }
    if (!vdc_preview_environment() || !get_option('vdc_import_preview') || !current_user_can('edit_others_posts')) return;
    $bar->add_node(['id'=>'vdc_view','title'=>get_user_meta(get_current_user_id(),'_vdc_public_view',true)
        ? 'Показать черновики' : 'Видны черновики · смотреть как гость',
        'href'=>wp_nonce_url(admin_url('admin-post.php?action=vdc_view'),'vdc_view')]);
},100);
add_action('admin_post_vdc_view', static function () {
    check_admin_referer('vdc_view');
    if (!vdc_preview_environment() || !current_user_can('edit_others_posts')) wp_die('Нет доступа.');
    $id=get_current_user_id();
    update_user_meta($id,'_vdc_public_view', (int)!get_user_meta($id,'_vdc_public_view',true));
    wp_safe_redirect(home_url('/'));
    exit;
});

foreach (['post_link','page_link','post_type_link'] as $hook) {
    add_filter($hook, static function ($link,$post) {
        $post=get_post($post);
        if (!$post || !in_array($post->post_type,array_column(VDC_DETAIL,0),true)) return $link;
        if ($post->post_type==='vdc_program') return home_url('/programs/'.$post->post_name);
        return vdc_url($post->ID);
    },10,2);
}
add_filter('preview_post_link', static function ($url,$post) {
    if (!in_array($post->post_type,array_column(VDC_DETAIL,0),true)) return $url;
    return add_query_arg(['vdc_preview'=>$post->ID,'preview'=>'true'],home_url('/'));
},10,2);

function vdc_lookup(string $prefix, string $slug): ?array {
    if (!isset(VDC_DETAIL[$prefix])) return null;
    [$type,$kind]=VDC_DETAIL[$prefix];
    if ($type==='vdc_session') {
        if (!ctype_digit($slug) || !(int)$slug) return null;
        $mapped=get_posts(['post_type'=>$type, 'post_status'=>['draft','publish','pending','private'],
            'fields'=>'ids','numberposts'=>1,'meta_key'=>'_vdc_path_id','meta_value'=>$slug]);
        $id=(int)($mapped[0]??$slug);
        if (get_post_type($id)!==$type || (get_post_meta($id,'_vdc_path_id',true) ?: (string)$id)!==$slug) return null;
    } else {
        $post=get_page_by_path($slug,OBJECT,[$type]);
        if (!$post || $post->post_type!==$type) return null;
        $id=$post->ID;
    }
    $row=vdc_get($id);
    if (!$row || ($kind==='guide' && $row['section']!==$prefix)) return null;
    return compact('kind','id');
}

function vdc_route_path(string $path): ?array {
    if ($path==='') {
        if (isset($_GET['vdc_preview'])) {
            $id=absint($_GET['vdc_preview']);
            if (!$id || !current_user_can('edit_post',$id)) return ['kind'=>'404'];
            foreach (VDC_DETAIL as [$type,$kind]) {
                if (get_post_type($id)===$type) {
                    $GLOBALS['vdc_preview_id']=$id;
                    if ($kind==='album' && isset($_GET['vdc_frames'])) {
                        vdc_send_album_frames($id);
                    }
                    return compact('kind','id');
                }
            }
            return ['kind'=>'404'];
        }
        foreach (['p','page_id','s','feed','rest_route','attachment_id','post_type','author','cat','preview'] as $param) {
            if (isset($_GET[$param])) return null;
        }
        return ['kind'=>'home'];
    }
    if (isset(VDC_SECTIONS[$path])) return ['kind'=>$path];
    if ($path==='programs') {
        $args=array_filter(array_intersect_key($_GET,array_flip(['age','season','year','pg','page'])),'is_scalar');
        wp_safe_redirect(add_query_arg($args,home_url('/sessions')),301);
        exit;
    }
    if ($path==='courses') {
        wp_safe_redirect(home_url('/sessions#city'),302);
        exit;
    }
    if (preg_match('~^seasons/([1-9][0-9]{3})/(spring|summer|autumn|winter)$~D',$path,$m)) {
        $filter=['year'=>(int)$m[1],'season'=>$m[2]];
        return vdc_projects($filter) ? ['kind'=>'season']+$filter : ['kind'=>'404'];
    }
    if (preg_match('~^photos/([^/]+)/frames$~D',$path,$m)) {
        $route=vdc_lookup('photos',$m[1]);
        vdc_send_album_frames((int)($route['id']??0));
    }
    $parts=explode('/',$path);
    if (count($parts)!==2 || !isset(VDC_DETAIL[$parts[0]])) return null;
    $route=vdc_lookup(...$parts);
    if (($route['kind']??'')==='program' && !vdc_previewing($route['id'])) {
        wp_safe_redirect(vdc_url($route['id']),302);
        exit;
    }
    return $route??['kind'=>'404'];
}

function vdc_send_album_frames(int $id): never {
    $page=filter_var($_GET['pg']??$_GET['page']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>100000]]);
    $data=$id && $page ? vdc_album_frames($id,$page) : [];
    nocache_headers();
    header('X-Robots-Tag: noindex');
    wp_send_json($data,!empty($data['frames']) ? 200 : 404);
}

function vdc_sitemap(): never {
    header('Content-Type: application/xml; charset=UTF-8');
    header('X-Robots-Tag: noindex');
    echo vdc_sitemap_xml();
    exit;
}
function vdc_sitemap_xml(): string {
    $links=[];
    if (get_option('blog_public')) {
        $links[home_url('/')]=true;
        foreach (VDC_SECTIONS as $path=>$title) $links[home_url('/'.$path)]=true;
        foreach (['sessions','pages','courses','people','news','albums'] as $key) {
            foreach (vdc_all($key) as $row) {
                if (!vdc_visible($row['id'])) continue;
                $links[vdc_url($row)]=true;
                if ($key==='sessions' && $row['enrollment']!=='cancelled') {
                    $s=vdc_session($row);
                    if ($s['year'] && isset(vdc_seasons()[$s['season']])) $links[home_url('/seasons/'.$s['year'].'/'.$s['season'])]=true;
                }
            }
        }
    }
    $xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    foreach (array_keys($links) as $url) $xml.='<url><loc>'.esc_xml($url).'</loc></url>';
    return $xml.'</urlset>';
}
function vdc_own_seo(): bool {
    return !defined('WPSEO_VERSION') && !defined('RANK_MATH_VERSION') && apply_filters('vdc_use_builtin_seo',true);
}
add_filter('wp_sitemaps_enabled', static fn($enabled)=>vdc_own_seo()?false:$enabled);
add_filter('robots_txt', static function ($txt, $public) {
    if (!vdc_own_seo()) return $txt;
    if (!$public) return "User-agent: *\nDisallow: /\n";
    return $txt."\nSitemap: ".home_url('/sitemap.xml')."\n";
},20,2);

// Resolve clean project URLs before WordPress interprets year, page or category as archive variables.
add_action('parse_request', static function ($wp) {
    if (is_admin() || isset($wp->query_vars['rest_route'])) return;
    $path=trim($wp->request,'/');
    if ($path==='sitemap.xml' && vdc_own_seo()) vdc_sitemap();
    $route=vdc_route_path($path);
    if (!$route) return;
    $GLOBALS['vdc_route']=$route+['id'=>0,'path'=>$path];
    if (!isset($_GET['pg']) && isset($_GET['page']) && is_scalar($_GET['page'])) $_GET['pg']=absint($_GET['page']);
    $wp->query_vars=['post_type'=>'post','posts_per_page'=>1,'no_found_rows'=>true];
    remove_action('template_redirect','redirect_canonical');
    remove_action('wp_head','rel_canonical');
    remove_action('wp_head','wp_shortlink_wp_head');
    remove_action('wp_head','adjacent_posts_rel_link_wp_head',10);
    add_filter('pre_handle_404','__return_true');
    add_filter('template_include',static fn($tpl)=>locate_template('index.php') ?: $tpl,99);
},1);

add_action('template_redirect',static function () {
    global $vdc_route, $wp_query;
    if (!$vdc_route) {
        if (is_singular() && in_array(get_post_type(),array_column(VDC_DETAIL,0),true)) {
            $id=get_queried_object_id();
            if (vdc_get($id)) {
                wp_safe_redirect(vdc_url($id),302);
                exit;
            }
            $wp_query->set_404();
            status_header(404);
        }
        return;
    }
    if ($vdc_route['kind']==='404') {
        $wp_query->set_404();
        status_header(404);
        return;
    }
    $wp_query->is_preview=!empty($GLOBALS['vdc_preview_id']) || vdc_site_preview();
    if ($wp_query->is_preview) nocache_headers();
    status_header(200);
},2);
add_filter('pre_get_document_title',static function ($title) {
    global $vdc_route;
    if (!$vdc_route || !vdc_own_seo()) return $title;
    $kind=$vdc_route['kind'];
    if ($kind==='home') return 'Водолей — детский лагерь';
    $item=vdc_get($vdc_route['id']);
    $name=$item['title']??VDC_SECTIONS[$kind]??'Страница не найдена';
    if ($kind==='season') $name=vdc_seasons()[$vdc_route['season']].' '.$vdc_route['year'];
    if ($item && $kind==='session') {
        $s=vdc_session($item);
        $name=$s['title'].' · '.$s['period'];
    }
    return $name.' · Водолей';
});
add_action('wp_head',static function () {
    global $vdc_route;
    if (!$vdc_route || $vdc_route['kind']==='404' || !vdc_own_seo()) return;
    $description='Городские и выездные проекты «Водолея» для детей и подростков. Программы, даты, фотографии и отзывы.';
    $item=vdc_get($vdc_route['id']);
    if ($item && $vdc_route['kind']==='session') $description=vdc_get((int)$item['program'])['summary']??$description;
    elseif (!empty($item['body'])) $description=wp_trim_words(wp_strip_all_tags($item['body']),26);
    $query=array_filter(array_intersect_key($_GET,array_flip(['pg','program','category','season','year','age'])), 'is_scalar');
    $canonical=add_query_arg($query,home_url('/'.$vdc_route['path']));
    echo '<link rel="canonical" href="'.esc_url($canonical).'">'.PHP_EOL;
    echo '<meta name="description" content="'.esc_attr($description).'">'.PHP_EOL;
},3);
