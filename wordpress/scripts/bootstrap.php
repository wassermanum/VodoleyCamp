<?php
if (PHP_SAPI!=='cli') exit;
$url = parse_url(getenv('VDC_URL') ?: 'http://127.0.0.1:9080');
$_SERVER['HTTP_HOST']=$url['host'].(isset($url['port'])?':'.$url['port']:'');
$_SERVER['SERVER_NAME']=$url['host'];
$_SERVER['SERVER_PORT']=$url['port']??80;
$_SERVER['REQUEST_METHOD']='GET';
$_SERVER['REQUEST_URI']='/';
$_SERVER['DOCUMENT_ROOT']='/var/www/html';
if ($url['scheme']==='https') $_SERVER['HTTPS']='on';
require '/var/www/html/wp-load.php';
require_once ABSPATH.'wp-admin/includes/plugin.php';
require_once ABSPATH.'wp-admin/includes/image.php';
require_once ABSPATH.'wp-admin/includes/file.php';
require_once ABSPATH.'wp-admin/includes/media.php';
if (wp_get_environment_type() !== 'local') throw new RuntimeException('Local environment required.');
add_filter('pre_wp_mail','__return_true');
