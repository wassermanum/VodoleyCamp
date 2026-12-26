<?php
defined('ABSPATH') || exit;
$design = isset(VDT_SEASONS[$session['sessionTheme'] ?? '']) ? $session['sessionTheme'] : '';
$program ??= [];
?>
<div class="trip<?php echo $design ? ' season-page wrap' : ''; ?>"<?php if ($design) echo ' data-session-theme="' . esc_attr($design) . '"'; ?>>
    <?php
    vdt_trip_head($session, $program, $design);
    vdt_passport($session, $program, $design);
    vdt_body($session['body'] ?? '');
    vdt_project_widgets((int) $session['id']);
    vdt_included($session, $design);
    vdt_program($program, $session, $design);
    require __DIR__ . '/session-extra.php';
    ?>
</div>
