<?php
/** Rules plus guest HTTP requests against a seeded local installation. */
require '/opt/vodoley/bootstrap.php';
function verify(bool $ok, string $what): void {
    if (!$ok) throw new RuntimeException($what);
}
verify(get_option('vdc_demo') && !get_option('blog_public'), 'Run start.sh demo first');
verify(function_exists('vdc_guard_ready') && vdc_guard_ready(), 'MU guard not loaded');
verify(!vdc_site_preview(), 'Must run as guest');
$session = [
    'startDay'=>'2027-06-07','endDay'=>'2027-06-10','timeZone'=>'Europe/Moscow','season'=>'summer',
    'price'=>null,'remainingPlaces'=>15,'enrollment'=>'open','bookingURL'=>'https://example.invalid/booking',
    'loyaltyEnabled'=>true,'loyaltyOffers'=>[['text'=>'Test']],'discountUntil'=>'2027-06-04',
];
$state = static fn(string $utc, array $fields=[])=>vdc_session($fields + $session, new DateTimeImmutable($utc.' UTC'));
$before='2027-06-04 20:59:59';
$row=$state($before);
verify($row['booking'] && $row['loyalty'] && $row['priceText']==='Стоимость уточняется','Unpriced open session');
verify(!$state('2027-06-04 21:00')['loyalty'],'End of discount in Moscow');
verify($state('2027-06-06 20:59')['booking']!==null,'Before start');
verify(!$state('2027-06-06 21:00')['booking'] && $state('2027-06-06 21:00')['started'],'Local midnight');
verify(!$state('2027-06-10 20:59')['past'] && $state('2027-06-10 21:00')['past'],'End day inclusive');
verify($state($before,['price'=>0])['priceText']==='Бесплатно','Free session');
verify($state($before,['enrollment'=>'closed'])['status']==='Набор закрыт','Closed beats availability');
verify(!$state($before,['remainingPlaces'=>0])['booking'],'Full');
verify($state($before,['remainingPlaces'=>null])['booking']!==null,'Unknown places');
verify(!$state($before,['bookingURL'=>'http://example.invalid/'])['booking'],'HTTPS required');
verify(!$state($before,['startDay'=>null,'endDay'=>null,'plannedYear'=>2027])['booking'],'No dates');

function guest(string $path,int $status=200): string {
    $resp=wp_remote_get('http://127.0.0.1'.$path,[
        'headers'=>['Host'=>$_SERVER['HTTP_HOST']], 'redirection'=>0, 'timeout'=>20,
    ]);
    verify(!is_wp_error($resp) && wp_remote_retrieve_response_code($resp)===$status, "Guest response $path");
    $html=wp_remote_retrieve_body($resp);
    verify(!preg_match('/Fatal error:|Warning:|<b>Notice<\/b>/i',$html),"Runtime error $path");
    return $html;
}
foreach (array_keys(VDC_SECTIONS) as $path) guest('/'.$path);
guest('/programs',301);
guest('/sessions/0',404);
guest('/?vdc_preview=1',404);
guest('/wp-json/wp/v2/media',404);
verify(!str_contains(guest('/sitemap.xml'),'<loc>'),'Local indexing disabled');
$home=guest('/');
$catalog=guest('/sessions');
foreach (['lesnaya-smena'=>false, 'ekspeditsiya'=>true,'kino-leto'=>false,'po-tropam'=>false] as $slug=>$custom) {
    $post=get_page_by_path($slug,OBJECT,['vdc_session']);
    $s=vdc_session(vdc_get($post->ID));
    $page=guest(wp_parse_url(vdc_url($s), PHP_URL_PATH));
    verify(str_contains($page,'expedition.css')===$custom, "Isolated styles $slug");
    verify(str_contains($page, $s['priceText']),"Detail price $slug");
    if (!$s['past']) {
        verify(str_contains($catalog,$s['priceText']) && str_contains($home,$s['priceText']),"Consistent price $slug");
    } else {
        $year=$s['year'];
        verify(str_contains(guest("/sessions?year=$year"),vdc_url($s)), 'Historical catalog');
        verify(str_contains(guest("/seasons/$year/autumn"),vdc_url($s)), 'Historical season');
    }
}
foreach ([1=>24,2=>1] as $page=>$count) {
    $json=json_decode(guest('/photos/lesnye-tropy/frames?pg='.$page),true,512,JSON_THROW_ON_ERROR);
    verify(count($json['frames'])===$count && $json['total']===25,'Gallery pagination');
}
guest('/photos/lesnye-tropy/frames?pg=0',404);
echo "Catalog, calendar, templates, prices, archives, guest routes and albums OK.\n";
// Simulate indexing in this process only, leaving the site's settings untouched.
add_filter('pre_option_blog_public',static fn()=>'1');
$xml=vdc_sitemap_xml();
verify(simplexml_load_string($xml) && str_contains($xml, vdc_url($s)) && !str_contains($xml, '/vdc-file/')
    && str_contains($xml, '/photos/lesnye-tropy') && !str_contains($xml,'vdc_preview='), 'Public sitemap');
echo "Sitemap OK.\n";
