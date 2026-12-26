<?php defined('ABSPATH') || exit; ?>
<template id="vodoley-viewer">
    <dialog class="photo-viewer" aria-label="Просмотр фотографий">
        <button type="button" class="viewer-close" aria-label="Закрыть просмотр" autofocus>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round"><path d="M5 5l14 14M19 5 5 19"/></svg>
        </button>
        <div class="viewer-stage">
            <img class="viewer-image" alt="" draggable="false">
        </div>
        <button type="button" class="viewer-reset" hidden>Сбросить масштаб</button>
        <button type="button" class="viewer-prev" aria-label="Предыдущая фотография"><?php vdt_arrow(true); ?></button>
        <button type="button" class="viewer-next" aria-label="Следующая фотография"><?php vdt_arrow(); ?></button>
        <div aria-live="polite" aria-atomic="true">
            <span class="viewer-count"></span>
            <div class="viewer-caption"></div>
        </div>
        <span role="status" class="viewer-loading" hidden>Загружаем фото…</span>
        <button type="button" class="viewer-retry" hidden>Не удалось загрузить фото. Повторить</button>
    </dialog>
</template>
