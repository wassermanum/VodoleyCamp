/* global wp */
(() => {
    'use strict';
    const root = document.getElementById('vdc-layout');
    if (!root) return;
    const form = root.closest('form');
    const el = key => document.getElementById('vdc-layout-' + key);
    const tabs = Array.from(root.querySelectorAll('[role=tab]'));
    const languages = tabs.map(tab => tab.dataset.lang);
    const versions = JSON.parse(el('data').textContent);
    const editors = {};
    const enabled = el('custom');
    const apply = el('apply');
    const save = el('save-draft');
    const hint = el('save-hint');
    const normalHint = hint.textContent.trim();
    const live = snapshot();
    let active = 'html';
    let editingDraft = false;
    let saving = false;

    function snapshot() {
        return {enabled: enabled.checked, html: el('html').value, css: el('css').value, js: el('js').value};
    }

    function changed() {
        const saved = editingDraft ? versions.draft : live;
        return enabled.checked !== saved.enabled || languages.some(key => el(key).value !== saved[key]);
    }

    function notice(text, error = false) {
        el('notice').classList.toggle('is-error', error);
        el('notice').textContent = text;
    }

    function activate(language) {
        active = language;
        for (const tab of tabs) {
            const selected = tab.dataset.lang === language;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            el('panel-' + tab.dataset.lang).hidden = !selected;
        }
        if (!enabled.checked || !window.wp?.codeEditor || document.readyState === 'loading') return;
        if (!editors[language]) {
            const input = el(language);
            const mode = {html: 'htmlmixed', css: 'css', js: 'javascript'}[language];
            const cm = wp.codeEditor.initialize(input, {
                codemirror: {mode, lint: false, screenReaderLabel: input.getAttribute('aria-label')}
            }).codemirror;
            editors[language] = cm;
            cm.on('change', () => {
                cm.save();
                refresh();
            });
        }
        editors[language].refresh();
    }

    function refresh() {
        const dirty = changed();
        el('example').hidden = languages.some(key => el(key).value.trim());
        el('actions').hidden = !enabled.checked && !dirty && !editingDraft;
        el('reset').hidden = !dirty && !editingDraft;
        el('apply-row').hidden = !editingDraft;
        el('open-draft').hidden = !versions.draft || editingDraft;
        form.elements.namedItem('vdc_layout_keep_live').disabled = !(editingDraft && !apply.checked);
        if (editingDraft && !apply.checked) {
            hint.textContent = 'Сейчас открыт черновик. Обычное сохранение записи не изменит вёрстку на сайте.';
        } else {
            hint.textContent = (enabled.checked ? '' : 'При отключении код сохранится. ') + normalHint;
        }
    }

    function showMode() {
        el('code').hidden = !enabled.checked;
        activate(active);
        refresh();
    }

    function load(version, draft = false) {
        if (changed() && !window.confirm('Заменить несохранённые изменения вёрстки выбранной версией?')) return;
        editingDraft = draft;
        apply.checked = false;
        el(version.enabled ? 'custom' : 'default').checked = true;
        for (const key of languages) {
            el(key).value = version[key];
            if (editors[key]) {
                editors[key].setValue(version[key]);
                editors[key].clearHistory();
            }
        }
        active = 'html';
        showMode();
        notice(draft ? 'Открыт черновик вёрстки.' : version === live ? '' : 'Загружена предыдущая версия. Проверьте её перед сохранением.');
    }

    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => activate(tab.dataset.lang));
        tab.addEventListener('keydown', event => {
            const next = {ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1}[event.key];
            if (next === undefined) return;
            event.preventDefault();
            const target = tabs[(next + tabs.length) % tabs.length];
            target.focus();
            activate(target.dataset.lang);
        });
    });
    enabled.addEventListener('change', showMode);
    el('default').addEventListener('change', showMode);
    apply.addEventListener('change', refresh);
    languages.forEach(key => el(key).addEventListener('input', refresh));
    el('reset').addEventListener('click', () => load(live));
    el('open-draft').addEventListener('click', () => load(versions.draft, true));
    el('history')?.addEventListener('change', event => {
        const entry = versions.history[event.target.value];
        event.target.value = '';
        if (entry) load(entry);
    });
    el('fields').addEventListener('click', event => {
        const field = event.target.dataset.field;
        if (!field) return;
        const text = '[vodoley field="' + field + '"]';
        if (editors.html) {
            editors.html.replaceSelection(text, 'end');
            editors.html.focus();
        } else {
            const input = el('html');
            input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
            input.focus();
            refresh();
        }
    });
    el('example').addEventListener('click', () => {
        const example = {
            html: '<section class="project-intro">\n  <h1>[vodoley field="title"]</h1>\n  <p>[vodoley field="dates"]</p>\n  <p>[vodoley field="price"]</p>\n  [vodoley field="booking"]\n</section>\n[vodoley field="body"]',
            css: '.project-intro {\n  padding: clamp(24px, 5vw, 72px);\n  background: #e7f6f5;\n  border-radius: 24px;\n}',
            js: 'const intro = document.querySelector(".project-intro");\nif (intro && !matchMedia("(prefers-reduced-motion: reduce)").matches) {\n  intro.animate([{ opacity: 0 }, { opacity: 1 }], 350);\n}'
        };
        for (const key of languages) {
            if (editors[key]) editors[key].setValue(example[key]);
            else el(key).value = example[key];
        }
        activate('html');
        refresh();
        notice('Пример добавлен во все три вкладки. Откройте предпросмотр.');
    });

    // Saving other post fields must never accidentally publish an open layout draft.
    function putCode(data, item) {
        data.set('vdc_layout[enabled]', item.enabled ? '1' : '0');
        languages.forEach(key => data.set('vdc_layout[' + key + ']', item[key]));
    }
    form.addEventListener('formdata', event => {
        if (editingDraft && !apply.checked) putCode(event.formData, live);
    });
    // Catch common paste errors before a full page submission loses the editor's undo stack.
    function checkCode() {
        if (editingDraft && !apply.checked) return true;
        const code = snapshot();
        let error = '';
        if (code.enabled && !code.html.trim()) {
            error = 'Добавьте HTML или выберите обычное оформление.';
        } else if (/<\?(?:php\b|=)|<\s*\/?\s*(?:script|style|html|head|body|base|meta)\b/i.test(code.html)) {
            error = 'В HTML оставьте только содержимое страницы. Перенесите стили и скрипты в соседние вкладки. PHP недоступен.';
        } else if (/<\/?style\b/i.test(code.css) || /<\/?script\b/i.test(code.js)) {
            error = 'Вставьте CSS и JavaScript без тегов style и script.';
        } else if (languages.some(key => new Blob([code[key]], {endings: 'native'}).size > 262144)) {
            error = 'Лимит каждой вкладки — 256 КБ в UTF-8.';
        }
        if (!error) return true;
        notice(error, true);
        root.scrollIntoView({block: 'center'});
        return false;
    }
    form.addEventListener('submit', event => {
        if (saving || !checkCode() || (editingDraft && !apply.checked && changed()
            && !window.confirm('Сохранить запись без последних изменений черновика вёрстки?'))) {
            event.preventDefault();
            if (saving) notice('Дождитесь сохранения черновика.', true);
        } else if (!event.defaultPrevented && !document.getElementById('wp-preview')?.value) {
            window.removeEventListener('beforeunload', warn);
        }
    }, true);
    function warn(event) {
        if (changed() || saving) {
            event.preventDefault();
            event.returnValue = '';
        }
    }
    window.addEventListener('beforeunload', warn);

    function layoutData(item) {
        const data = new FormData();
        for (const key of ['post_ID', 'vdc_layout_nonce', 'vdc_layout_version', 'vdc_layout_complete']) {
            data.set(key, form.elements.namedItem(key).value);
        }
        putCode(data, item);
        return data;
    }
    save.addEventListener('click', async () => {
        if (versions.draft && !editingDraft && !window.confirm('Заменить отдельный черновик вёрстки?')) return;
        const code = snapshot();
        const data = layoutData(code);
        data.set('action', 'vdc_layout_draft');
        save.disabled = saving = true;
        notice('Сохраняем черновик…');
        try {
            const response = await fetch(window.ajaxurl, {method: 'POST', body: data});
            const result = await response.json();
            if (!response.ok || !result.success || !result.data?.version) {
                notice(result.data?.message || 'Не удалось сохранить черновик. Проверьте права доступа.', true);
                return;
            }
            form.elements.namedItem('vdc_layout_version').value = result.data.version;
            versions.draft = code;
            editingDraft = true;
            apply.checked = false;
            refresh();
            notice(changed() ? 'Черновик сохранён. Есть более новые несохранённые изменения.' : 'Черновик вёрстки сохранён. Страница на сайте не изменилась.');
        } catch {
            notice('Нет подтверждения от сервера. Сохраните копию кода и проверьте соединение.', true);
        } finally {
            save.disabled = saving = false;
        }
    });

    function preview(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
        const editor = window.tinymce?.get('content');
        if (editor && !editor.isHidden()) editor.save();
        const data = layoutData(snapshot());
        for (const [key, value] of new FormData(form)) {
            if (key.startsWith('vdc[') || ['vdc_nonce', 'vdc_complete', 'post_title', 'content', 'page_template'].includes(key)) {
                data.append(key, value);
            }
        }
        // Never send the WordPress post update action or its nonce to the preview.
        const target = document.createElement('form');
        target.action = root.dataset.preview;
        target.method = 'post';
        target.target = '_blank';
        target.rel = 'noopener';
        for (const [name, value] of data) {
            const field = document.createElement('input');
            field.type = 'hidden';
            field.name = name;
            field.value = value;
            target.appendChild(field);
        }
        document.body.appendChild(target);
        target.submit();
        target.remove();
    }
    el('preview').addEventListener('click', preview);
    document.getElementById('post-preview')?.addEventListener('click', event => {
        if (enabled.checked || live.enabled || editingDraft) preview(event);
    }, true);
    showMode();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showMode, {once: true});
})();
