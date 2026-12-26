/* global wp, jQuery */
(() => {
    'use strict';
    const root = document.querySelector('.vdc-editor');
    if (!root) return;
    const form = root.closest('form');
    const command = (name, title) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'button-link vdc-' + name;
        button.textContent = title;
        return button;
    };

    // Both text rows and gallery files use the same keyboard and drag controls.
    function order(list, changed) {
        if (window.jQuery && jQuery.fn.sortable) {
            jQuery(list).sortable({
                items: '> .vdc-item',
                cancel: 'input,textarea,select,button,a,label,details',
                distance: 6,
                update: changed
            });
        }
        list.addEventListener('click', event => {
            const action = event.target.closest('.vdc-up,.vdc-down,.vdc-remove');
            if (!action) return;
            const item = action.closest('.vdc-item');
            if (item.parentElement !== list) return;
            const next = item.nextElementSibling;
            const previous = item.previousElementSibling;
            if (action.classList.contains('vdc-remove')) {
                item.remove();
                const control = (next || previous)?.querySelector('button') || list.nextElementSibling;
                control?.focus();
            } else {
                if (action.classList.contains('vdc-up') && previous) previous.before(item);
                if (action.classList.contains('vdc-down') && next) next.after(item);
                action.focus();
            }
            changed();
        });
    }

    function initPicker(container) {
        const kind = container.dataset.kind;
        const single = ['image', 'clip'].includes(kind);
        const source = container.querySelector('input[type=hidden]');
        const list = container.querySelector('.vdc-items');
        const count = container.querySelector('.vdc-count');
        const choose = container.querySelector('.vdc-select');
        const controls = container.querySelectorAll('[data-photo-filter]');
        const add = file => {
            const item = document.createElement('div');
            item.className = 'vdc-item';
            item.dataset.id = file.id;
            if (file.thumb) {
                const image = new Image();
                image.loading = 'lazy';
                image.src = file.thumb;
                image.alt = '';
                image.draggable = false;
                item.append(image);
            }
            const title = document.createElement('span');
            title.textContent = file.title || ('№ ' + file.id);
            if (file.private) {
                const note = document.createElement('strong');
                note.className = 'vdc-private';
                note.textContent = 'Доступ ограничен';
                title.append(' ', note);
            }
            item.append(title);
            if (kind === 'photos') {
                const input = document.createElement('input');
                input.type = 'text';
                input.value = file.caption || '';
                input.placeholder = 'Подпись';
                input.setAttribute('aria-label', 'Подпись к фото «' + file.title + '»');
                item.append(input);
            }
            const buttons = document.createElement('div');
            buttons.className = 'vdc-tools';
            if (!single) buttons.append(command('up', 'Выше'), command('down', 'Ниже'));
            buttons.append(command('remove', 'Убрать'));
            item.append(buttons);
            list.append(item);
        };
        const save = () => {
            const values = Array.from(list.children, item => {
                const file = Number(item.dataset.id);
                return kind === 'photos' ? {file, caption: item.querySelector('input').value} : file;
            });
            source.value = single ? (values[0] || 0) : JSON.stringify(values);
            count.textContent = single ? '' : 'Выбрано — ' + values.length;
        };
        JSON.parse(source.dataset.items).forEach(add);
        save();
        order(list, save);
        list.addEventListener('input', save);
        choose.addEventListener('click', () => {
            const type = kind === 'documents'
                ? ['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
                : kind === 'clip' ? 'video/mp4' : 'image';
            const library = {type};
            const filters = {};
            for (const control of controls) {
                if (control.value) filters[control.dataset.photoFilter] = control.value;
            }
            if (Object.keys(filters).length) library.vdc_photo = filters;
            const frame = wp.media({
                title: container.querySelector('h4').textContent,
                library, multiple: single ? false : 'add',
                button: {text: single ? 'Выбрать' : 'Добавить выбранные файлы'}
            });
            frame.on('select', () => {
                if (single) list.replaceChildren();
                const known = new Set(Array.from(list.children, row => Number(row.dataset.id)));
                let skipped = 0;
                frame.state().get('selection').each(model => {
                    const file = model.toJSON();
                    if (known.has(file.id)) {
                        skipped++;
                        return;
                    }
                    known.add(file.id);
                    add({
                        id: file.id, title: file.title || file.filename, private: file.vdcPrivate,
                        thumb: file.sizes?.thumbnail?.url || (file.type === 'image' ? file.url : '')
                    });
                });
                save();
                if (skipped) count.textContent += '. Уже в списке — ' + skipped;
            });
            frame.open();
        });
    }

    root.querySelectorAll('.vdc-picker').forEach(initPicker);
    root.querySelectorAll('.vdc-rows').forEach(group => {
        const list = group.querySelector('.vdc-items');
        const template = group.querySelector('template');
        const renumber = () => Array.from(list.children).forEach((row, i) => {
            row.querySelectorAll('[name]').forEach(control => {
                control.name = control.name.replace(/\[(?:INDEX|\d+)\]/, '[' + i + ']');
            });
        });
        order(list, renumber);
        group.querySelector('.vdc-add').addEventListener('click', () => {
            const copy = template.content.cloneNode(true);
            copy.querySelectorAll('.vdc-picker').forEach(initPicker);
            list.append(copy);
            renumber();
            list.lastElementChild.querySelector('input:not([type=hidden]),select,textarea')?.focus();
        });
    });

    const field = name => root.querySelector('[name="vdc[' + name + ']"]');
    const program = field('program');
    const session = field('session');
    if (program && session) {
        const available = () => {
            for (const option of session.options) {
                option.hidden = Boolean(option.value && option.dataset.program !== program.value);
            }
            if (session.selectedOptions[0]?.hidden) session.value = '';
        };
        program.addEventListener('change', available);
        available();
    }
    const reveal = control => {
        control.closest('.vdc-group')?.setAttribute('open', '');
    };
    root.addEventListener('invalid', event => reveal(event.target), true);
    form?.addEventListener('submit', event => {
        const message = root.querySelector('.vdc-message');
        message.hidden = true;
        if (event.submitter?.name !== 'publish' && event.submitter?.id !== 'publish') return;
        const fail = (control, text) => {
            event.preventDefault();
            event.stopImmediatePropagation();
            reveal(control);
            message.textContent = text;
            message.hidden = false;
            control.focus();
            control.setCustomValidity(text);
            control.reportValidity();
            control.setCustomValidity('');
        };
        for (const target of root.querySelectorAll('[data-required]')) {
            if (!target.value.trim()) return fail(target, 'Заполните поле перед публикацией.');
        }
        if (field('enrollment')) {
            const start = field('startDay').value, end = field('endDay').value;
            if (start || end) {
                for (const key of ['startDay','endDay','venue','minAge','maxAge']) {
                    if (!field(key).value) return fail(field(key), 'Для смены с датами заполните это поле.');
                }
                if (end < start) return fail(field('endDay'), 'Окончание смены раньше начала.');
            } else {
                if (!field('plannedYear').value) return fail(field('plannedYear'), 'Укажите год анонса или обе даты.');
                if (!['announced','cancelled'].includes(field('enrollment').value)) {
                    return fail(field('enrollment'), 'Анонс без дат не может принимать заявки.');
                }
            }
            if (field('enrollment').value === 'open' && !field('bookingURL').value.startsWith('https://')) {
                return fail(field('bookingURL'), 'Для записи нужна ссылка, начинающаяся с https://');
            }
        }
        if (field('general')) {
            if (field('general').checked && (program.value || session.value)) {
                return fail(program, 'Общий альбом нельзя привязать к программе или смене.');
            }
            if (!field('general').checked && !program.value) return fail(program, 'Выберите программу или отметьте альбом как общий.');
        }
    }, true);
})();
