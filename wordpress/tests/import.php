<?php
/** Read-only audit for an unpublished local import. Does not report captions, URLs or content. */
require '/opt/vodoley/bootstrap.php';
if (!get_option('vdc_import_preview') || get_option('blog_public') || get_option('vdc_demo')) {
    throw new RuntimeException('Run this audit on the private content stack following import.');
}
wp_set_current_user((int)get_users(['role'=>'administrator','fields'=>'ID','number'=>1])[0]);
if (!vdc_site_preview()) throw new RuntimeException('Enable the local draft preview for the first administrator.');
$stats=['records'=>0,'routes'=>0,'attachments'=>0,'paths'=>0,'positions'=>0];
$problems=[];
$types=array_merge(array_values(vdc_types()),['attachment']);
$posts=get_posts(['post_type'=>$types,'post_status'=>['draft','pending','private','publish','inherit'],
    'numberposts'=>-1,'meta_key'=>'_vdc_source','update_post_term_cache'=>false]);
foreach ($posts as $post) {
    $id=$post->ID;
    $ref=get_post_meta($id,'_vdc_source',true);
    if ($post->post_type==='attachment') {
        ++$stats['attachments'];
        $files=vdc_media_files($id);
        if (!$files || vdc_media_public($id)) $problems[]=$ref;
        foreach ($files as $path) {
            ++$stats['paths'];
            if (!is_file(vdc_media_root().'/'.$path) || vdc_media_file_id($path)!==$id) $problems[]=$ref;
        }
        continue;
    }
    ++$stats['records'];
    $row=vdc_get($id);
    if (!$row || $post->post_status!=='draft' || vdc_visible($id)) $problems[]=$ref;
    if ($post->post_type==='vdc_album') $stats['positions']+=count($row['photos']??[]);
    if (in_array($post->post_type,['vdc_session','vdc_person','post','page','vdc_album','vdc_course'],true)) {
        ++$stats['routes'];
        $path=trim(wp_parse_url(vdc_url($id),PHP_URL_PATH),'/');
        $route=vdc_route_path($path);
        if (($route['id']??0)!==$id) $problems[]=$ref;
    }
}
if (!$stats['records'] || $problems) throw new RuntimeException('Review import: '.implode(', ',array_unique($problems)));
echo wp_json_encode($stats)."\n";
