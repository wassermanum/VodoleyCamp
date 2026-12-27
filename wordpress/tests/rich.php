<?php
/** Test descriptions through the project's form parser and the theme, without saving fixtures. */
require '/opt/vodoley/bootstrap.php';

function rich_check(bool $ok, string $test): void {
    if (!$ok) throw new RuntimeException("Formatted fields: $test");
}

$program = array_merge(...array_values(vdc_admin_schema('vdc_program')));
$session = array_merge(...array_values(vdc_admin_schema('vdc_session')));
$source = '<h3>Маршрут</h3><ul><li>Река</li>'."\n\n".'<li>Мост</li></ul>'.
    '<blockquote><em>Вместе!</em></blockquote><a href="/parents">Памятка</a>';
$story = vdc_admin_parse($program, [
    'summary'=>'<strong>Поход</strong>', 'legend'=>$source, 'legendTitle'=>'<em>Легенда</em>',
    'activities'=>[['title'=>'Театр','description'=>'<strong>Сцена</strong>']],
], [], true);
rich_check($story['legendTitle'] === 'Легенда', 'Plain title accepted HTML');
rich_check($story['summary'] === '<strong>Поход</strong>' && vdc_rich_text($story['summary']) === 'Поход', 'Summary text');
ob_start();
vdt_program($story);
$display = ob_get_clean();
foreach (['<strong>Поход</strong>', '<h3>Маршрут</h3>', '<li>Мост</li>', '<em>Вместе!</em>',
          '<a href="/parents">Памятка</a>', '<strong>Сцена</strong>'] as $part) {
    rich_check(str_contains($display, $part), 'Missing '.$part);
}
rich_check(!preg_match('~<p>\s*<(?:h3|ul|ol|p|blockquote)>~', $display), 'Block nested in a paragraph');
rich_check(vdc_rich_render("Вода & лес\nПалатки") === "<p>Вода &amp; лес\nПалатки</p>", 'Original plain text');
$bad = '<style>body{display:none}</style><script>window.bad = 1</script><img src="bad.jpg">'.
    '<a href="javascript:alert(1)" onclick="bad()">Ссылка</a><iframe src="//example.org"></iframe>'.
    '<strong style="position:fixed">Привет</strong>[unsafe]';
add_shortcode('unsafe', static function () { throw new RuntimeException('Executed a shortcode'); });
$source = vdc_admin_parse(['meals'=>$session['meals']], ['meals'=>$bad], [], true)['meals'];
foreach ([$source, vdc_rich_render($bad), vdc_rich_render($source)] as $safe) {
    rich_check(!preg_match('~script|style|iframe|img|onclick|href=|window\.bad~i', $safe), 'Disallowed tag, attribute or protocol');
    rich_check(str_contains($safe, '<strong>Привет</strong>'), 'Allowed markup lost');
}
$revoked = '<a href="'.esc_url(home_url('/vdc-file/library/unavailable.jpg')).'">Снимок</a>';
rich_check(!str_contains(vdc_rich_render($revoked), 'href='), 'Unpublished photo link exposed');
foreach ([['price', '100.6'], ['price', '<b>200</b>'], ['price','-1'], ['startDay','2027-02-29'],
          ['bookingURL','javascript:print()'], ['summary','<p>&nbsp;</p>']] as [$key, $input]) {
    try {
        vdc_admin_parse([$key=>$session[$key] ?? $program[$key]], [$key=>$input], [], true);
        throw new RuntimeException("Unexpected valid input $key");
    } catch (InvalidArgumentException $expected) {}
}
$settings = array_merge(...array_values(vdc_admin_schema('vdc_settings')));
$nav = [['path'=>'/sessions','label'=>'Проекты']];
$stored = vdc_admin_parse($settings, ['phone'=>'123'], ['navigation'=>$nav], true);
rich_check($stored['navigation'] === $nav && !isset($settings['navigation']), 'Native menus lost original links');
echo "Rich fields, plain text, links, validation and native navigation OK.\n";
