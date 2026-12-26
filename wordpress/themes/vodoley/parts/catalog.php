<?php
defined('ABSPATH') || exit;
$age = vdt_number('age', 0, 99);
if ($kind === 'season') {
    $season = $route['season'];
    $year = (int) $route['year'];
    $title = VDT_SEASONS[$season] . ' ' . $year;
    $path = home_url('/seasons/' . $year . '/' . $season);
    $rows = vdc_projects(array_filter(compact('season', 'age', 'year'), static fn($v) => $v !== null));
    vdt_head($title, 'compass', '', '/sessions', 'Наши проекты');
    ?>
    <form class="filter" id="filter" action="<?php echo esc_url($path . '#filter'); ?>" aria-label="Подбор по возрасту">
        <label>Возраст в годах <input type="number" min="0" max="99" name="age" value="<?php echo esc_attr($age ?? ''); ?>"></label>
        <button>Подобрать проекты</button>
        <?php if ($age !== null): ?><a href="<?php echo esc_url($path . '#filter'); ?>">Весь сезон</a><?php endif; ?>
    </form>
    <?php if ($rows) {
        vdt_schedule($rows);
    } else {
        echo '<p>В этом сезоне нет проектов для указанного возраста.</p>';
    }
    $catalog = home_url('/sessions');
    if ($age !== null) {
        $catalog = add_query_arg('age', $age, $catalog);
    } ?>
    <nav class="subnav" aria-label="Другие варианты">
        <a href="<?php echo esc_url(add_query_arg('year', $year, $catalog)); ?>">Проекты на <?php echo $year; ?> год</a>
        <a href="<?php echo esc_url($catalog); ?>">Подобрать другой сезон</a>
    </nav>
    <?php return;
}
$season = isset(VDT_SEASONS[vdt_query('season')]) ? vdt_query('season') : null;
$year = vdt_number('year', 1000, 9999);
$filters = array_filter(compact('season', 'age', 'year'), static fn($v) => $v !== null);
$trips = vdc_projects(['dayCamp' => false, 'chronological' => true] + $filters);
$city = vdc_projects(['dayCamp' => true, 'chronological' => true] + ($year ? ['year' => $year] : []));
$courses = vdc_all('courses');
$shown = vdt_page($trips);
$hasCity = $courses || $city;
?>
<div class="session-catalog">
    <?php vdt_head('Наши проекты'); ?>
    <nav class="subnav project-nav" aria-label="Виды проектов">
        <a href="#city">Городские проекты</a>
        <a href="#trips">Выездные проекты</a>
    </nav>
    <section id="city">
        <h2>Городские проекты</h2>
        <?php if ($hasCity): ?>
            <?php vdt_cards($city, $courses, true, true); ?>
        <?php else: ?>
            <p>Готовим новые городские проекты. <a href="<?php echo esc_url(home_url('/contact')); ?>">Уточнить расписание</a></p>
        <?php endif; ?>
    </section>
    <section id="trips">
        <h2>Выездные проекты</h2>
        <form class="filter" id="filter" action="<?php echo esc_url(home_url('/sessions#filter')); ?>" aria-label="Подбор выездного проекта">
            <label>Сезон
                <select name="season">
                    <option value="">Любой</option>
                    <?php foreach (VDT_SEASONS as $key => $name): ?>
                        <option value="<?php echo esc_attr($key); ?>" <?php selected($key, $season); ?>><?php echo esc_html($name); ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <label>Возраст в годах <input type="number" min="0" max="99" name="age" value="<?php echo esc_attr($age ?? ''); ?>"></label>
            <?php if ($year): ?><label>Год начала <input min="1000" max="9999" type="number" name="year" value="<?php echo $year; ?>"></label><?php endif; ?>
            <button>Показать проекты</button>
            <?php if ($filters): ?><a href="<?php echo esc_url(home_url('/sessions#filter')); ?>">Сбросить фильтры</a><?php endif; ?>
        </form>
        <?php if ($shown): ?>
            <?php vdt_cards($shown, [], true, !$hasCity); ?>
        <?php else: ?>
            <div class="empty">
                <p><?php echo vdt_pg() > 1 ? 'На этой странице больше нет проектов.' : ($filters ? 'По этим условиям пока нет выездных проектов.' : 'Даты выездов пока не объявлены.'); ?></p>
                <?php if (vdt_pg() > 1): ?><a href="<?php echo esc_url(add_query_arg($filters, home_url('/sessions')) . '#trips'); ?>">К началу списка</a><?php endif; ?>
                <a href="<?php echo esc_url(home_url('/contact')); ?>">Уточнить даты</a>
            </div>
        <?php endif; ?>
        <?php vdt_pages(count($trips), 24, 'trips'); ?>
    </section>
</div>
