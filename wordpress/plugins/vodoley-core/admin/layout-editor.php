<?php
defined('ABSPATH') || exit;

add_action('admin_enqueue_scripts', static function ($screen) {
    global $post;
    if (!in_array($screen, ['post.php', 'post-new.php'], true) || !$post instanceof WP_Post
        || !in_array($post->post_type, ['vdc_session', 'vdc_course'], true) || !vdc_can_layout($post->ID)) return;
    // Honour the user's native WordPress syntax highlighting preference.
    $editor = wp_enqueue_code_editor(['type'=>'text/html', 'codemirror'=>['lint'=>false]]);
    wp_enqueue_style('vdc-layout-editor', plugins_url('layout-editor.css', __FILE__), ['vdc-admin'],
        (string)filemtime(__DIR__.'/layout-editor.css'));
    wp_enqueue_script('vdc-layout-editor', plugins_url('layout-editor.js', __FILE__),
        $editor ? ['code-editor'] : [], (string)filemtime(__DIR__.'/layout-editor.js'), true);
});

add_action('edit_form_after_title', static function (WP_Post $post) {
    if (!in_array($post->post_type, ['vdc_session', 'vdc_course'], true) || !vdc_can_layout($post->ID)) return;
    $state = vdc_layout_state($post->ID);
    $live = $state['live'];
    $auto = $post->post_status === 'auto-draft';
    $tabs = ['html'=>'HTML', 'css'=>'CSS', 'js'=>'JavaScript'];
    $fields = ['title'=>'Название', 'dates'=>'Даты', 'price'=>'Цена', 'age'=>'Возраст',
        'places'=>'Места', 'status'=>'Статус', 'booking'=>'Запись', 'body'=>'Описание'];
    $preview = add_query_arg(['vdc_preview'=>$post->ID, 'preview'=>'true', 'vdc_layout_preview'=>1], home_url('/'));
    ?>
    <section id="vdc-layout" aria-labelledby="vdc-layout-title" data-preview="<?php echo esc_url($preview); ?>">
        <?php wp_nonce_field('vdc_layout_'.$post->ID, 'vdc_layout_nonce', false); ?>
        <input type="hidden" name="vdc_layout_version" value="<?php echo esc_attr($state['version']); ?>">
        <input type="hidden" name="vdc_layout_keep_live" value="1" disabled>
        <div class="vdc-layout-row">
            <strong id="vdc-layout-title">Вёрстка страницы</strong>
            <label><input id="vdc-layout-default" name="vdc_layout[enabled]" type="radio" value="0" autocomplete="off"
                <?php checked(!$live['enabled']); ?>> Обычное оформление</label>
            <label><input id="vdc-layout-custom" name="vdc_layout[enabled]" type="radio" value="1" autocomplete="off"
                <?php checked($live['enabled']); ?>> Своя вёрстка</label>
            <button type="button" class="button-link hide-if-no-js" id="vdc-layout-open-draft"
                <?php if (!$state['draft']) echo 'hidden'; ?>>Открыть черновик</button>
            <?php if ($state['history']): ?>
                <select id="vdc-layout-history" class="hide-if-no-js" aria-label="Загрузить предыдущую версию вёрстки">
                    <option value="">История вёрстки</option>
                    <?php foreach (array_values($state['history']) as $i => $entry): ?>
                        <option value="<?php echo (int)$i; ?>"><?php echo esc_html($entry['date']); ?></option>
                    <?php endforeach; ?>
                </select>
            <?php endif; ?>
        </div>
        <div id="vdc-layout-code">
            <p class="description">Код заменит основную часть этой страницы. Шапка, подвал и виджеты сохранятся.</p>
            <div class="vdc-layout-row hide-if-no-js">
                <div role="tablist" aria-label="Код страницы">
                    <?php foreach ($tabs as $lang => $label): ?>
                        <button type="button" role="tab" id="vdc-layout-tab-<?php echo $lang; ?>"
                            data-lang="<?php echo $lang; ?>" aria-controls="vdc-layout-panel-<?php echo $lang; ?>"
                            aria-selected="<?php echo $lang === 'html' ? 'true' : 'false'; ?>"
                            tabindex="<?php echo $lang === 'html' ? '0' : '-1'; ?>"><?php echo $label; ?></button>
                    <?php endforeach; ?>
                </div>
                <button type="button" class="button-link" id="vdc-layout-example">Вставить пример</button>
            </div>
            <?php foreach ($tabs as $lang => $label): ?>
                <div role="tabpanel" aria-labelledby="vdc-layout-tab-<?php echo $lang; ?>" id="vdc-layout-panel-<?php echo $lang; ?>">
                    <label class="hide-if-js" for="vdc-layout-<?php echo $lang; ?>"><?php echo $label; ?></label>
                    <textarea id="vdc-layout-<?php echo $lang; ?>" name="vdc_layout[<?php echo $lang; ?>]"
                        class="large-text code" dir="ltr" spellcheck="false" autocapitalize="off" autocomplete="off"
                        aria-label="<?php echo $label; ?>" rows="13"><?php echo "\n".esc_textarea($live[$lang]); ?></textarea>
                    <?php if ($lang === 'html'): ?>
                        <div id="vdc-layout-fields" class="vdc-layout-row hide-if-no-js">
                            <span>Вставить в HTML</span>
                            <?php foreach ($fields as $key => $name): ?>
                                <button type="button" class="button-link" data-field="<?php echo $key; ?>"><?php echo $name; ?></button>
                            <?php endforeach; ?>
                        </div>
                        <p class="description">Для текста из редактора ниже вставьте «Описание». Стили и скрипты пишите в соседних вкладках без тегов. PHP недоступен.</p>
                    <?php elseif ($lang === 'css'): ?>
                        <p class="description">Пишите CSS без тегов &lt;style&gt;. Используйте свои классы, чтобы не менять оформление шапки и подвала.</p>
                    <?php else: ?>
                        <p class="description">Пишите JavaScript без тегов &lt;script&gt;. Используйте только проверенный код. Не вставляйте пароли или секретные ключи.</p>
                    <?php endif; ?>
                </div>
            <?php endforeach; ?>
        </div>
        <div id="vdc-layout-actions" class="hide-if-no-js">
            <div class="vdc-layout-row">
                <button type="button" class="button" id="vdc-layout-preview">Предпросмотр<span class="screen-reader-text"> в новой вкладке</span></button>
                <button type="button" class="button" id="vdc-layout-save-draft" <?php disabled($auto); ?>>Сохранить черновик вёрстки</button>
                <button type="button" class="button-link" id="vdc-layout-reset">К текущей вёрстке</button>
            </div>
            <label id="vdc-layout-apply-row" hidden>
                <input type="checkbox" id="vdc-layout-apply" autocomplete="off"> Применить вёрстку при сохранении записи
            </label>
            <p id="vdc-layout-save-hint" class="description">
                <?php if ($auto): ?>
                    Сначала сохраните саму запись как черновик. Затем можно сохранять вёрстку отдельно.
                <?php elseif ($post->post_status === 'publish'): ?>
                    Чтобы опубликовать изменения, нажмите «Обновить» в блоке «Опубликовать».
                <?php else: ?>
                    Сохраните запись как черновик или нажмите «Опубликовать» для выхода на сайт.
                <?php endif; ?>
            </p>
        </div>
        <div role="status" id="vdc-layout-notice" aria-live="polite"></div>
        <script type="application/json" id="vdc-layout-data"><?php
            echo wp_json_encode(['draft'=>$state['draft'], 'history'=>array_values($state['history'])], JSON_HEX_TAG | JSON_HEX_AMP);
        ?></script>
        <input type="hidden" name="vdc_layout_complete" value="1">
    </section>
    <?php
});
