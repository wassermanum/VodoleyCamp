<?php
defined('ABSPATH') || exit;
$home = vdc_global('homepage');
$title = trim($home['title'] ?? '') ?: 'Каникулы с историей';
$words = preg_split('/\s+/u', $title);
$accent = count($words) === 2 ? array_pop($words) : '';
$intro = trim($home['intro'] ?? '') ?: 'Игры, мастерские и долгие вечера у костра. Здесь каждая смена становится отдельной историей.';
$slides = array_slice(vdt_images(array_merge([$home['cover'] ?? 0], $home['images'] ?? [])), 0, 6);
$labels = [];
foreach ($slides as $file) {
    $alt = (string) get_post_meta($file, '_wp_attachment_image_alt', true);
    $label = explode(' · фото', $alt)[0];
    $labels[] = $label && preg_match('/^.{1,43}$/u', $label) ? $label : 'Из лагерного дневника';
}
$allCourses = vdc_all('courses');
$trips = vdc_projects(['limit' => $allCourses ? 4 : 6]);
$courses = array_slice($allCourses, 0, 6 - count($trips));
$news = array_slice(vdc_all('news'), 0, 3);
$reviews = array_slice(vdc_all('reviews'), 0, 3);
?>
<section class="opening">
    <div class="opening-copy">
        <p class="eyebrow">
            <svg width="37" height="24" viewBox="0 0 37 24" fill="none" stroke="currentColor"
                 stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
                <path d="M3 21h31M9 21a9.5 9.5 0 0 1 19 0"/>
                <path d="M18 2v5M7 6l3.5 4M29 5l-3 5M1.5 14l4.5 1M35 13l-4 2" stroke="var(--sun)"/>
            </svg>
            Лагерь «Водолей»
        </p>
        <h1><?php echo esc_html(implode(' ', $words)); if ($accent) { echo ' <em>' . esc_html($accent) . '</em>'; } ?></h1>
        <p class="lead"><?php echo esc_html(preg_replace('/от (\d+) до (\d+) лет/u', 'от $1 до $2 лет', $intro)); ?></p>
        <?php vdt_link('#upcoming', 'Ближайшие проекты', true); ?>
    </div>
    <figure class="postcard" aria-label="Из лагерного дневника" data-labels="<?php echo esc_attr(wp_json_encode($labels)); ?>">
        <div class="postcard-art">
            <?php foreach ($slides as $i => $id) {
                vdt_photo_button($id, 'postcard', $i, 'vdc-large', !$i, '', '(max-width:700px) 96vw, 620px');
            }
            if (!$slides) {
                vdt_art('lake', '', 'Рисованная открытка с палатками и лодкой у лесного озера', true);
            } ?>
        </div>
        <figcaption>
            <svg class="heart" width="28" height="25" viewBox="0 0 32 28" aria-hidden="true"
                 fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor">
                <path d="M15 25C10 22-2 12 3 6 6 2 12 6 15 11 20-3 32 1 29 10 27 16 21 21 15 25Z"/>
            </svg>
            <span aria-live="polite" aria-atomic="true"><?php echo esc_html($labels[0] ?? 'Из лагерного дневника'); ?></span>
            <?php if (count($slides) > 1): ?>
                <div class="postcard-turn" hidden>
                    <button type="button" aria-label="Предыдущая фотография"><?php vdt_arrow(true); ?></button>
                    <button type="button" aria-label="Следующая фотография"><?php vdt_arrow(); ?></button>
                </div>
            <?php endif; ?>
        </figcaption>
        <span class="tape" aria-hidden="true"></span>
    </figure>
</section>
<section class="journal-section" id="upcoming">
    <?php vdt_section('Ближайшие проекты', '/sessions', 'Все проекты'); ?>
    <?php if ($trips || $courses): ?>
        <?php vdt_cards($trips, $courses); ?>
    <?php else: ?>
        <p>Готовим новые проекты. <a href="<?php echo esc_url(home_url('/contact')); ?>">Уточнить даты</a></p>
    <?php endif; ?>
</section>
<?php if ($news): ?>
    <section class="journal-section">
        <?php vdt_section('Наши новости', '/news', 'Все новости'); ?>
        <ul class="news-list">
            <?php foreach ($news as $article): ?>
                <li><?php vdt_date($article); ?><a href="<?php echo esc_url(vdc_url($article)); ?>"><?php echo esc_html($article['title']); ?></a></li>
            <?php endforeach; ?>
        </ul>
    </section>
<?php endif; ?>
<?php if ($reviews): ?>
    <section class="journal-section">
        <?php vdt_section('Отзывы о наших проектах', '/reviews', 'Все отзывы'); ?>
        <ul class="home-reviews">
            <?php foreach ($reviews as $review):
                $byline = implode(' · ', array_filter([$review['signature'] ?? '', $review['year'] ?? '']));
                $text = trim(preg_replace('/\s+/u', ' ', wp_strip_all_tags($review['body'] ?? '')));
                ?>
                <li>
                    <h3><a href="<?php echo esc_url(home_url('/reviews#review-' . (int) $review['id'])); ?>"><?php echo esc_html($review['title']); ?></a></h3>
                    <?php if ($text && $text !== trim($review['title'])): ?>
                        <blockquote><?php echo esc_html(wp_html_excerpt($text, 170, '…')); ?></blockquote>
                    <?php endif; ?>
                    <?php if ($byline): ?><small><?php echo esc_html($byline); ?></small><?php endif; ?>
                </li>
            <?php endforeach; ?>
        </ul>
    </section>
<?php endif; ?>
