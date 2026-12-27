<?php
defined('ABSPATH') || exit;

function vdc_fields(int $id): array {
    $fields = get_post_meta($id, '_vdc', true);
    return is_array($fields) ? $fields : [];
}

/** No preview privileges here. Media and the sitemap must always see the public version. */
function vdc_visible(int $id): bool {
    $post = $id > 0 ? get_post($id) : null;
    if (!$post || $post->post_status !== 'publish' || $post->post_password !== '') return false;
    $fields = vdc_fields($id);
    switch ($post->post_type) {
        case 'vdc_review': return !empty($fields['approved']);
        case 'vdc_venue': return !empty($fields['listed']);
        case 'vdc_album':
            if (empty($fields['photos'])) return false;
            if (!empty($fields['general'])) return empty($fields['program']) && empty($fields['session']);
            // Program publication controls access for both albums and shifts.
        case 'vdc_session':
            $program = (int)($fields['program'] ?? 0);
            return $program && get_post_type($program)==='vdc_program' && vdc_visible($program);
        default: return in_array($post->post_type, vdc_types(), true);
    }
}

function vdc_get(int $id): ?array {
    if ($id < 1) return null;
    $post = get_post($id);
    if (!$post) return null;
    $preview = vdc_previewing($id);
    if (!$preview && !vdc_visible($id)) return null;
    $data = vdc_fields($id);
    $collection = array_search($post->post_type, vdc_types(), true);
    if (!$collection) return null;
    $layoutPreview = $GLOBALS['vdc_layout_preview'] ?? null;
    if ($preview && $layoutPreview && $layoutPreview['id'] === $id) {
        $post = clone $post;
        $post->post_title = $layoutPreview['title'];
        $post->post_content = $layoutPreview['body'];
        $data = $layoutPreview['fields'];
    } elseif ($preview && !empty($GLOBALS['vdc_preview_id'])) {
        $revision = wp_get_post_autosave($id, get_current_user_id());
        if ($revision && $revision->post_modified_gmt >= $post->post_modified_gmt) {
            $post = $revision;
            $data = vdc_fields($revision->ID) ?: $data;
        }
    }
    $data = ['id'=>$id, 'slug'=>$post->post_name, 'title'=>$post->post_title,
        'collection'=>$collection, 'body'=>$post->post_content, '_status'=>$post->post_status] + $data;
    if ($collection === 'people') $data['name'] = $data['title'];
    if ($collection === 'news') $data['publishedAt'] = get_post_time('c',true,$post);
    if ($collection === 'pages') $data['section'] ??= 'parents';
    if ($collection === 'albums') {
        $data['photos'] = array_values(array_filter($data['photos'] ?? [], static fn($item)=>
            !empty($item['file']) && ($preview || !get_post_meta($item['file'],'_vdc_hidden',true))));
        if (!$preview && !$data['photos']) return null;
        if (empty($data['cover']) || get_post_meta($data['cover'],'_vdc_hidden',true)) $data['cover']=$data['photos'][0]['file'] ?? null;
    }
    return $data;
}

function vdc_all(string $collection): array {
    if ($collection === 'documents') {
        $out=[];
        foreach (get_posts(['post_type'=>'attachment','post_status'=>'inherit','numberposts'=>-1,
            'meta_key'=>'_vdc_document','meta_value'=>'1','orderby'=>'menu_order title','order'=>'ASC']) as $file) {
            if (vdc_media_public($file->ID) || (vdc_site_preview() && vdc_media_can_preview())) $out[]=['id'=>$file->ID,'title'=>$file->post_title,
                'description'=>$file->post_content,'url'=>wp_get_attachment_url($file->ID)];
        }
        return $out;
    }
    $type = vdc_types()[$collection] ?? null;
    if (!$type) return [];
    $items = [];
    foreach (get_posts(['post_type'=>$type, 'post_status'=>vdc_site_preview()?['publish','draft','pending']:'publish','numberposts'=>-1,
        'orderby'=>['date'=>'DESC','ID'=>'DESC'], 'update_post_term_cache'=>false]) as $p) {
        $r = vdc_get($p->ID);
        if ($r && ($collection!=='people' || !empty($r['listed']))) $items[]=$r;
    }
    $sort = static fn($r)=>match($collection) {
        'reviews'=>[(int)($r['sortOrder']??0),-(int)($r['year']??0),-$r['id']],
        'albums'=>[-(int)($r['year']??0),$r['id']],
        'videos'=>[(int)($r['sortOrder']??0),-$r['id']],
        default=>[(int)($r['sortOrder']??0),mb_strtolower($r['title']),$r['id']],
    };
    if (!in_array($collection,['news','homepage','site-settings'],true)) {
        usort($items,static fn($a,$b)=>$sort($a)<=>$sort($b));
    }
    return $items;
}

function vdc_global(string $key): array {
    return vdc_all($key)[0] ?? [];
}

function vdc_plural(int $n, array $words): string {
    $last=$n%10;
    return $words[$n%100>=11 && $n%100<=14 ? 2 : ($last===1?0:($last>=2 && $last<=4?1:2))];
}
function vdc_places(?int $n): string {
    if ($n===null) return 'Наличие мест уточняется';
    return $n>0 ? 'Осталось '.$n.' '.vdc_plural($n,['место','места','мест']) : 'Мест нет';
}
function vdc_seasons(): array {
    return ['winter'=>'Зима','spring'=>'Весна','summer'=>'Лето','autumn'=>'Осень'];
}

/** One source for catalog cards, both templates and editor shortcodes. */
function vdc_session(array $s, ?DateTimeImmutable $now=null): array {
    $program = vdc_get((int)($s['program']??0));
    $edition=trim($s['edition']??'');
    $s['title']=$edition!=='' && $edition!==vdc_rich_text($program['summary']??'') ? $edition : ($program['title']??$s['title']??'Проект');
    try { $zone = new DateTimeZone(($s['timeZone']??'') ?: 'Europe/Moscow'); }
    catch (Exception $e) { $zone = wp_timezone(); }
    $day=($now??new DateTimeImmutable())->setTimezone($zone)->format('Y-m-d');
    $start=$s['startDay']??'';
    $end=$s['endDay']??'';
    $season=$s['season']??'';
    $year=$start ? substr($start,0,4) : (string)($s['plannedYear']??'');
    $dated=$start && $end && $end>=$start;
    $month=['winter'=>'12','spring'=>'05','summer'=>'08','autumn'=>'11'][$season]??'12';
    $past=$dated ? $end<$day : ($year!=='' && "$year-$month"<substr($day,0,7));
    $started=$dated && $start<=$day;
    $state=$s['enrollment']??'announced';
    $n=$s['remainingPlaces']??null;
    $url=$s['bookingURL']??'';
    $valid = filter_var($url,FILTER_VALIDATE_URL) && str_starts_with($url,'https://') && parse_url($url, PHP_URL_USER)===null;
    $booking=$dated && !$started && $n!==0 && $state==='open' && $valid ? $url : null;
    $status=match(true) {
        $state==='cancelled'=>'Отменён', $past=>'Завершён', $started=>'Идёт',
        $state==='closed'=>'Набор закрыт', !$dated || $state==='announced'=>'Анонсирован',
        $state==='full' || $n===0=>'Мест нет', !$booking=>'Набор закрыт',
        $n===null=>'Набор открыт', default=>vdc_places($n),
    };
    $period=trim((vdc_seasons()[$season]??'').' '.$year) ?: 'Даты уточняются';
    if ($dated) {
        $fmt=static fn($date,$pattern)=>wp_date($pattern, (new DateTimeImmutable($date.' 12:00',$zone))->getTimestamp(),$zone);
        $sameMonth=substr($start,0,7)===substr($end,0,7);
        $first=$sameMonth?'j':(substr($end,0,4)===$year?'j F':'j F Y');
        $period=($start===$end?'':$fmt($start,$first).($sameMonth?'–':' – ')).$fmt($end,'j F Y').' г.';
    }
    $min=$s['minAge']??null;
    $max=$s['maxAge']??null;
    $age=$min===null || $max===null ? 'Возраст уточняется' :
        (($min===$max?$min:$min.'–'.$max).' '.vdc_plural($max,['год','года','лет']));
    $price=$s['price']??null;
    $priceText=$price===null?'Стоимость уточняется':($price==0?'Бесплатно':number_format($price,0,',',' ').' ₽');
    $loyalty=!empty($s['loyaltyEnabled']) && $state!=='cancelled' &&
        ($past || empty($s['discountUntil']) || $s['discountUntil']>=$day) &&
        (!empty($s['loyaltyOffers']) || !empty($s['discounts']));
    if (!$past && !empty($s['venue']) && ($venue=vdc_get((int)$s['venue']))) {
        $s['venueTitle']=$venue['title'];
        $s['venueLocality']=$venue['locality']??'';
    }
    return array_merge($s,compact('past','started','booking','status','priceText','period','age','loyalty','year'));
}

function vdc_projects(array $filters=[]): array {
    $rows=[];
    foreach (vdc_all('sessions') as $s) {
        if (empty($s['program']) || (empty($s['startDay']) && empty($s['plannedYear']))) continue;
        if (($s['enrollment']??'')==='cancelled') continue;
        if (isset($filters['dayCamp']) && (bool)($s['dayCamp']??false)!==(bool)$filters['dayCamp']) continue;
        if (!empty($filters['program']) && (int)$s['program']!==(int)$filters['program']) continue;
        if (!empty($filters['season']) && $s['season']!==$filters['season']) continue;
        if (isset($filters['age']) && (!isset($s['minAge'],$s['maxAge']) ||
            $filters['age']<$s['minAge'] || $filters['age']>$s['maxAge'])) continue;
        $s=vdc_session($s);
        if (!empty($filters['year']) && $s['year']!==(string)$filters['year']) continue;
        if ($s['past'] && empty($filters['year']) && empty($filters['history'])) continue;
        if (!$s['past'] && !empty(vdc_fields($s['program'])['archived'])) continue;
        $rows[]=$s;
    }
    $priority=static function ($s) use ($filters) {
        $date=(int)str_replace('-','', $s['startDay']??($s['year'].'1231'));
        $group=$s['past']?4:(!empty($filters['chronological'])?0:($s['booking']?0:($s['started']?2:(empty($s['startDay'])?3:1))));
        return [$group,$s['past']?-$date:$date,$s['id']];
    };
    usort($rows,static fn($a,$b)=>$priority($a)<=>$priority($b));
    return empty($filters['limit'])?$rows:array_slice($rows,0,$filters['limit']);
}

function vdc_session_field(string $field, int $id=0): string {
    $id=$id ?: ($GLOBALS['vdc_route']['id']??get_the_ID());
    $row=vdc_get((int)$id);
    if (!$row || $row['collection']!=='sessions') return '';
    $s=vdc_session($row);
    if ($field==='booking') return $s['booking']?'<a class="action" href="'.esc_url($s['booking']).'">Записаться</a>':'';
    return esc_html(match ($field) {
        'title'=>$s['title'], 'price'=>$s['priceText'], 'dates'=>$s['period'], 'age'=>$s['age'],
        'places','status'=>$s['status'], default=>'',
    });
}
add_shortcode('vodoley', static fn($args)=>vdc_session_field((string)($args['field']??''),(int)($args['id']??0)));
