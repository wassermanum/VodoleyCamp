<?php
/** Local, additive migration. First create all IDs, then resolve relationships. Never publish an import. */
require __DIR__.'/bootstrap.php';
if (get_option('vdc_demo') || get_option('blog_public')) throw new RuntimeException('Use a clean local WordPress installation with indexing disabled.');
$opts=getopt('', ['plan','apply','check']);
if (count($opts)!==1) throw new InvalidArgumentException('Choose --plan, --apply or --check.');
$apply=isset($opts['apply']);
$check=isset($opts['check']);
if ($apply && $wpdb->get_var("SELECT GET_LOCK('vodoley_import', 0)")!=='1') {
    throw new RuntimeException('Another import is running.');
}
$bundle=json_decode(file_get_contents('/tmp/vdc-input/project.json'),true,512,JSON_THROW_ON_ERROR);
if ($bundle['format']!=='vodoley-1') throw new RuntimeException('Unknown export format.');
$data=$bundle['data'];
global $wpdb;
$map=[];
foreach ($wpdb->get_results("SELECT post_id,meta_value FROM $wpdb->postmeta WHERE meta_key='_vdc_source'") as $row) {
    if (isset($map[$row->meta_value])) throw new RuntimeException('Duplicate key '.$row->meta_value);
    $map[$row->meta_value]=(int)$row->post_id;
}

function vdc_import_id(string $type, $old): ?int {
    global $map;
    if (!$old) return null;
    $key=$type.':'.(int)$old;
    if (!isset($map[$key])) throw new RuntimeException('Missing reference '.$key);
    return $map[$key];
}
function vdc_import_lexical(array $node): string {
    $html='';
    foreach ($node['children']??[] as $child) $html.=vdc_import_lexical($child);
    switch ($node['type']??'') {
        case 'text':
            $html=esc_html($node['text']??'');
            foreach ([1=>'strong',2=>'em',4=>'s',8=>'u',16=>'code'] as $bit=>$tag) {
                if (($node['format']??0)&$bit) $html="<$tag>$html</$tag>";
            }
            return $html;
        case 'linebreak': return '<br>';
        case 'link':
        case 'autolink':
            $fields=$node['fields']??[];
            $url=$fields['url']??'';
            if (!empty($fields['doc']['value'])) {
                $rel=$fields['doc'];
                $url=vdc_url(vdc_import_id($rel['relationTo'],$rel['value']));
            }
            return '<a href="'.esc_url($url).'">'.$html.'</a>';
        case 'paragraph': return '<p>'.$html."</p>\n";
        case 'heading':
            $tag=in_array($node['tag']??'',['h2','h3','h4','h5','h6'],true)?$node['tag']:'h2';
            return "<$tag>$html</$tag>";
        case 'list': return $node['listType']==='number'?"<ol>$html</ol>":"<ul>$html</ul>";
        case 'listitem': return "<li>$html</li>";
        case 'quote': return "<blockquote>$html</blockquote>";
        case 'root': return $html;
        default: throw new RuntimeException('Unmapped editor block: '.($node['type']??'unknown'));
    }
}

function vdc_import_fields(array $f): array {
    foreach (['id','title','name','body','adminTitle','createdAt','updatedAt','_status','slug','globalType','featured'] as $key) unset($f[$key]);
    foreach (['portrait'=>'media','clip'=>'clips','cover'=>'media','venue'=>'venues','program'=>'programs','session'=>'sessions'] as $field=>$type) {
        if (isset($f[$field])) $f[$field]=vdc_import_id($type,$f[$field]);
    }
    foreach (['images'=>'media','documents'=>'documents','gallery'=>'media','guides'=>'pages'] as $field=>$type) {
        if (isset($f[$field])) $f[$field]=array_map(fn($id)=>vdc_import_id($type,$id),$f[$field]);
    }
    foreach (['photos'=>['file','media'],'activities'=>['image','media'],'team'=>['person','people']] as $group=>[$field,$type]) {
        foreach ($f[$group]??[] as $i=>$row) $f[$group][$i][$field]=vdc_import_id($type,$row[$field]??null);
    }
    return $f;
}
function vdc_editor_fingerprint(int $id): string {
    $p=get_post($id);
    return hash('sha256',serialize([$p->post_type,$p->post_status,$p->post_name,$p->post_title,$p->post_date,
        $p->post_content,vdc_fields($id),get_page_template_slug($id)]));
}
$stats=['new'=>0,'unchanged'=>0,'conflicts'=>[],'requires_review'=>[],'files_missing'=>0,'positions'=>0];
foreach (['media','documents','clips'] as $key) {
    foreach ($data[$key] as $file) {
        $id=$map[$key.':'.$file['id']]??0;
        if (!$id || !get_post_meta($id,'_vdc_import_digest',true)) ++$stats['files_missing'];
    }
}
$pending=[];
foreach (vdc_types() as $key=>$type) {
    if (!isset($data[$key])) throw new RuntimeException('Missing collection '.$key);
    foreach ($data[$key] as $item) {
        $ref=$key.':'.$item['id'];
        $digest=hash('sha256',serialize($item));
        if ($key==='albums') $stats['positions']+=count($item['photos']??[]);
        if (($key==='sessions' && empty($item['program'])) || ($key==='people' && empty($item['slug']))) {
            $stats['requires_review'][]=$ref;
        }
        if (isset($map[$ref])) {
            $id=$map[$ref];
            if (get_post_type($id)!==$type || get_post_meta($id,'_vdc_source_hash',true)!==$digest ||
                get_post_meta($id,'_vdc_editor_hash',true)!==vdc_editor_fingerprint($id)) {
                $stats['conflicts'][]=$ref;
            } else ++$stats['unchanged'];
            continue;
        }
        $pending[$ref]=[$key,$type,$item,$digest];
        ++$stats['new'];
    }
}
echo wp_json_encode($stats,JSON_UNESCAPED_UNICODE)."\n";
if ($stats['files_missing'] || $stats['conflicts'] || ($check && $pending)) exit(2);
if (!$apply || !$pending) exit;
wp_set_current_user((int)get_users(['role'=>'administrator','fields'=>'ID','number'=>1])[0]);
$wpdb->query('START TRANSACTION');
try {
    foreach ($pending as $ref=>[$key,$type,$item,$digest]) {
        $title=$item['title']??$item['name']??$item['adminTitle']??$item['edition']??'';
        if (!$title) $title=$key==='site-settings'?'Контакты и меню':'Проверить · '.$ref;
        $slug=$item['slug']??str_replace(':','-',$ref);
        $date=$item['publishedAt']??$item['createdAt']??null;
        $post=['post_type'=>$type,'post_name'=>$slug,'post_title'=>sanitize_text_field($title),
            'post_status'=>'draft','comment_status'=>'closed','ping_status'=>'closed',
            'meta_input'=>['_vdc_source'=>$ref,'_vdc_source_hash'=>$digest]];
        if ($date) {
            $post['post_date_gmt']=gmdate('Y-m-d H:i:s',strtotime($date));
            $post['post_date']=get_date_from_gmt($post['post_date_gmt']);
        }
        if ($key==='sessions') $post['meta_input']['_vdc_path_id']=(string)$item['id'];
        $id=wp_insert_post(wp_slash($post),true);
        if (is_wp_error($id)) throw new RuntimeException($ref.' '.$id->get_error_message());
        $map[$ref]=$id;
    }
    foreach ($pending as $ref=>[$key,$type,$item]) {
        $fields=vdc_import_fields($item);
        if ($fields && !update_post_meta($map[$ref],'_vdc',wp_slash($fields))) throw new RuntimeException('Field write failed '.$ref);
    }
    foreach ($pending as $ref=>[$key,$type,$item]) {
        $id=$map[$ref];
        $text=$item['body']??'';
        if ($text) {
            // Imported copy is text, never an executable shortcode.
            $body=is_array($text)?vdc_import_lexical($text['root']):esc_html($text);
            $body=str_replace('[','&#91;',$body);
            $ok=wp_update_post(wp_slash(['ID'=>$id,'post_content'=>wp_kses_post($body)]),true);
            if (is_wp_error($ok)) throw new RuntimeException($ok->get_error_message());
        }
        if ($key==='news' && !empty($item['category'])) {
            $label=match($item['category']) {'news'=>'Новости','announce'=>'Анонсы',default=>$item['category']};
            $terms=wp_set_object_terms($id,[$label],'category');
            if (is_wp_error($terms)) throw new RuntimeException($terms->get_error_message());
        }
        update_post_meta($id,'_vdc_editor_hash',vdc_editor_fingerprint($id));
    }
    foreach ($data['media'] as $file) {
        foreach (['photoProgram'=>'programs','photoCourse'=>'courses'] as $tag=>$collection) {
            if (empty($file[$tag])) continue;
            $attachment=$map['media:'.$file['id']];
            add_post_meta($attachment,'_vdc_'.$tag,vdc_import_id($collection,$file[$tag]),true);
        }
    }
    update_option('vdc_import_preview',1);
    $wpdb->query('COMMIT');
} catch (Throwable $e) {
    $wpdb->query('ROLLBACK');
    throw $e;
} finally {
    $wpdb->query("SELECT RELEASE_LOCK('vodoley_import')");
}
echo 'Imported '.count($pending)." draft records.\n";
