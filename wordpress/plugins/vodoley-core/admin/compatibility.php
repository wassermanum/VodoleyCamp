<?php
defined('ABSPATH') || exit;

/** Report what is loaded on this installation, without enabling or reconfiguring vendors. */
add_action('vdc_after_integrations_settings', static function () {
    if (!current_user_can('manage_options')) return;
    $provider = vdc_seo_provider();
    $names = [
        'builtin' => 'Водолей Core', 'external' => 'Внешняя интеграция',
        'yoast' => 'Yoast SEO', 'rank-math' => 'Rank Math', 'conflict' => 'Yoast SEO и Rank Math',
    ];
    $plugins = [
        'wp-super-cache/wp-cache.php' => 'WP Super Cache',
        'wp-fastest-cache/wpFastestCache.php' => 'WP Fastest Cache',
        'w3-total-cache/w3-total-cache.php' => 'W3 Total Cache',
    ];
    $cache = array_filter($plugins, 'is_plugin_active', ARRAY_FILTER_USE_KEY);
    $forms = vdc_form_shortcodes();
    $active = array_filter($forms, 'shortcode_exists');
    $inactive = array_diff($forms, $active);
    ?>
    <h2>Состояние интеграций</h2>
    <table class="widefat striped" style="max-width: 62rem">
        <tbody>
        <tr><th scope="row">Формы</th><td>
            <?php if (!$forms): ?>Вставка форм в текст отключена.<?php endif; ?>
            <?php if ($active): ?>Активны — <code><?php echo esc_html(implode(', ', $active)); ?></code>.<?php endif; ?>
            <?php if ($inactive): ?>
                Для <code><?php echo esc_html(implode(', ', $inactive)); ?></code> нужно включить соответствующий плагин.
            <?php endif; ?>
        </td></tr>
        <tr><th scope="row">Виджеты</th><td>
            Для одной смены или занятия откройте «Водолей · Формы и виджеты» в карточке проекта. Там можно указать форму, адрес iframe или скрипта.
            <?php if (current_user_can('edit_theme_options') && current_theme_supports('widgets')): ?>
                <a href="<?php echo esc_url(admin_url('widgets.php')); ?>">Общие области виджетов темы</a>
            <?php endif; ?>
        </td></tr>
        <tr><th scope="row">SEO</th><td>
            <?php echo esc_html($names[$provider]); ?>.
            <?php if (defined('RANK_MATH_VERSION') && !vdc_rank_math_ready()): ?>
                Завершите настройку Rank Math, чтобы он начал выводить метатеги.
            <?php endif; ?>
            <?php if ($provider === 'conflict'): ?>
                <strong>Оставьте один SEO-плагин, чтобы избежать повторяющихся метатегов.</strong>
            <?php elseif (!vdc_seo_public()): ?>
                Индексация закрыта. Карта сайта на этом стенде не содержит ссылок.
            <?php elseif ($provider !== 'external'): ?>
                <a href="<?php echo esc_url(home_url($provider === 'builtin' ? '/sitemap.xml' : '/sitemap_index.xml')); ?>">Карта сайта</a>
                <?php if ($provider !== 'builtin'): ?>
                    · <a href="<?php echo esc_url(home_url('/vodoley-sitemap.xml')); ?>">Разделы и проекты</a>
                    Проверьте, что XML-карты включены в настройках SEO-плагина.
                <?php endif; ?>
            <?php endif; ?>
        </td></tr>
        <tr><th scope="row">Кеш страниц</th><td>
            <?php echo $cache ? esc_html(implode(', ', $cache)).'.' : 'Поддерживаемые плагины кеширования не активированы.'; ?>
            <?php if (count($cache) > 1): ?><strong>Оставьте один кеш страниц.</strong><?php endif; ?>
            <?php if ($cache): ?>
                После установки или смены плагина очистите кеш. Отключите кеш для авторизованных пользователей, предпросмотра, проектов и медиатеки.
            <?php endif; ?>
        </td></tr>
        </tbody>
    </table>
    <?php
});
