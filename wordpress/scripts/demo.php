<?php
/** Local-only fixture. All locations, contacts, participants and dates are examples. */
if (PHP_SAPI !== 'cli' || !in_array('--demo', $argv, true)) {
    exit(1);
}
require __DIR__ . '/bootstrap.php';

if (!function_exists('vdc_types') || get_stylesheet() !== 'vodoley' || (int) get_option('blog_public') !== 0) {
    throw new RuntimeException('Для примера нужен локальный закрытый стенд с темой и плагином «Водолей».');
}

$types = array_merge(array_values(vdc_types()), ['attachment']);
$existing = get_posts([
    'post_type' => $types, 'numberposts' => -1, 'post_status' => array_keys(get_post_stati()),
    'update_post_term_cache' => false,
]);
$ids = [];
foreach ($existing as $record) {
    if ($record->post_status === 'auto-draft') {
        continue;
    }
    $key = get_post_meta($record->ID, '_vdc_demo', true);
    if (!$key) {
        throw new RuntimeException('На стенде есть собственные материалы. Демонстрационные записи не добавлены.');
    }
    $ids[$key] = $record->ID;
}
if (get_option('vdc_demo')) {
    echo "Демонстрационные записи уже созданы. Изменения сохранены.\n";
    exit;
}
$stock = [
    'forest' => ['Утро на лесной тропе', '1441974231531-c6227db76b6e'],
    'lake' => ['Домик на берегу озера', '1470770841072-f978cf4d019e'],
    'friends' => ['На смотровой площадке', '1529156069898-49953e39b3ac'],
    'camera' => ['Подготовка к съёмке', '1516035069371-29a1b244cc32'],
    'notebook' => ['Записи в полевом дневнике', '1455390582262-044cdead277a'],
    'trail' => ['Туристы на тропе', '1551632811-561732d1e306'],
    'tents' => ['Разговоры у костра', '1475483768296-6163e08872a1'],
];
foreach ($stock as $name => $info) {
    if (!is_readable("/tmp/vdc-demo/$name.webp")) {
        throw new RuntimeException("Скопируйте site/scripts/trial-photos в /tmp/vdc-demo. Нет $name.webp.");
    }
}
$admin = get_users(['role' => 'administrator', 'number' => 1, 'fields' => 'ID']);
if (!$admin || !vdc_media_root()) {
    throw new RuntimeException('Проверьте администратора и хранилище файлов.');
}
wp_set_current_user($admin[0]);

// Do not overwrite any previously edited content, even after an interrupted seed.
$create = static function (string $collection, string $slug, string $title, array $fields = [],
        string $body = '', string $template = '') use (&$ids): int {
    $key = $collection . '-' . $slug;
    if (isset($ids[$key])) {
        return $ids[$key];
    }
    $meta = ['_vdc_demo' => $key, '_vdc' => $fields];
    if ($template) {
        $meta['_wp_page_template'] = $template;
    }
    $result = wp_insert_post(wp_slash([
        'post_type' => vdc_types()[$collection],
        'post_title' => $title, 'post_name' => $slug, 'post_content' => $body,
        'post_status' => 'publish', 'meta_input' => $meta,
        'post_author' => get_current_user_id(),
    ]), true);
    if (is_wp_error($result)) {
        throw new RuntimeException($result->get_error_message());
    }
    return $ids[$key] = $result;
};

$captions = [
    'Солнечная поляна', 'Берег озера', 'Команда в сборе', 'Выбираем объектив', 'Карта первого маршрута',
    'Подъём на перевал', 'Вечерний круг', 'Ищем следы зверей', 'Вода в утреннем свете', 'Делимся находками',
    'Первый урок съёмки', 'Пишем домой', 'По тропе вверх', 'Собрались у костра', 'Тени на тропинке',
    'Смотрим на дальний берег', 'Смотровая площадка', 'Перед началом кинопоказа', 'Записи после прогулки',
    'Последний подъём', 'Песни у палаток', 'В глубине леса', 'Озеро у домика', 'Вместе на вершине', 'На память о поездке',
];
$photos = $images = [];
foreach ($captions as $i => $caption) {
    $name = array_keys($stock)[$i % count($stock)];
    [$alt, $source] = $stock[$name];
    $key = 'attachment-' . ($i + 1);
    if (!isset($ids[$key])) {
        $tmp = wp_tempnam('demo.webp');
        if (!$tmp || !copy("/tmp/vdc-demo/$name.webp", $tmp)) {
            throw new RuntimeException('Не удалось подготовить копию снимка.');
        }
        try {
            $file = ['tmp_name' => $tmp, 'name' => 'demo-' . ($i + 1) . "-$name.webp"];
            $post = ['post_title' => $caption, 'meta_input' => [
                '_vdc_demo' => $key, '_wp_attachment_image_alt' => $alt,
                '_vdc_demo_source' => 'https://images.unsplash.com/photo-' . $source,
            ]];
            $id = media_handle_sideload($file, 0, $caption, $post);
            if (is_wp_error($id)) {
                throw new RuntimeException($id->get_error_message());
            }
            $ids[$key] = $id;
        } finally {
            if (is_file($tmp)) {
                wp_delete_file($tmp);
            }
        }
    }
    $images[$name] ??= $ids[$key];
    $photos[] = ['file' => $ids[$key], 'caption' => $caption];
}

$year = (int) wp_date('Y') + 1;
$last = $year - 2;
$venue = $create('venues', 'ozero', 'Дом у озера', [
    'locality' => 'Лесной берег', 'listed' => true,
    'description' => 'К дому ведёт тропа через сосновый бор. Рядом с верандой начинаются два коротких маршрута, на которых мы учимся читать карту.',
    'lodging' => 'Комнаты по четыре человека, общая гостиная и крытая веранда для мастерских.',
    'meals' => 'Завтракаем, обедаем и ужинаем вместе в столовой. На прогулку берём перекус.',
    'grounds' => 'На поляне играем в мяч, на веранде проявляем фотографии и ведём дневники.',
    'cover' => $images['lake'], 'gallery' => [$images['trail'], $images['tents'], $images['forest']],
]);
$leader = $create('people', 'sonya', 'Соня Лесова', [
    'listed' => true, 'sortOrder' => 1,
    'bio' => 'Придумывает маршруты и ведёт полевую мастерскую. Может узнать птицу по одной трели и показать, как зарисовать её след.',
    'images' => [$images['forest'], $images['notebook']],
]);
$mentor = $create('people', 'anton', 'Антон Ветров', [
    'listed' => true, 'sortOrder' => 2,
    'bio' => 'Помогает ребятам снимать короткие фильмы и записывать звуки леса. Любимый момент смены — первая премьера.',
    'images' => [$images['camera']],
]);
$program = $create('programs', 'lesnaya-razvedka', 'Лесная разведка', [
    'summary' => 'Отправимся на поиски забытой тропы. Подсказки спрятаны на старой карте, а последнюю часть пути предстоит нарисовать самим.',
    'legendTitle' => 'Карта с белым пятном',
    'legend' => "В первый день мы найдём на веранде письмо от команды, которая была здесь прошлым летом. В конверте лежит фрагмент карты с пометками на полях.\n\nРазведчики сверят её с настоящими тропинками, фотографы соберут улики, а летописцы запишут истории каждого отряда.",
    'activities' => [
        ['title' => 'Полевой блокнот', 'description' => 'Сделаем отпечатки листьев и запишем, где нашли каждый из них.', 'image' => $images['notebook']],
        ['title' => 'Фотолаборатория', 'description' => 'Снимем один предмет с разных точек и устроим игру в угадайку.', 'image' => $images['camera']],
        ['title' => 'Маршрут дня', 'description' => 'Научимся выбирать ориентиры, читать карту и работать в паре.', 'image' => $images['trail']],
    ],
    'notes' => 'В последний вечер обменяемся картами и пройдём по маршрутам соседних команд.',
    'cover' => $images['forest'], 'images' => [$images['friends'], $images['tents']],
    'gallery' => [$images['lake'], $images['forest'], $images['trail']],
    'themeKey' => 'default',
]);
$conditions = [
    'program' => $program, 'venue' => $venue, 'venueTitle' => 'Дом у озера', 'venueLocality' => 'Лесной берег',
    'timeZone' => 'Europe/Moscow', 'season' => 'summer', 'sessionTheme' => 'summer',
    'enrollment' => 'announced', 'minAge' => 9, 'maxAge' => 14, 'price' => 38500,
    'transfer' => 'Вместе на автобусе от клуба и обратно',
    'includedItems' => [['text' => 'Проживание и питание'], ['text' => 'Трансфер туда и обратно'],
        ['text' => 'Походное снаряжение'], ['text' => 'Все занятия и материалы']],
    'team' => [['person' => $leader, 'role' => 'Руководитель смены'], ['person' => $mentor, 'role' => 'Наставник фотостудии']],
    'loyaltyEnabled' => true, 'loyaltyOffers' => [['text' => 'Для братьев и сестёр действует семейная скидка.']],
    'schedule' => "8:15 Подъём\n9:00 Завтрак\n10:00–12:30 Разведка на местности\n13:00 Обед\n14:00 Отдых и чтение\n16:00 Мастерские\n19:00 Ужин\n20:00 Вечерний круг",
    'preparation' => 'Возьмите удобную обувь, непромокаемую куртку и маленький рюкзак для прогулок. Блокноты и карандаши выдадим на месте.',
    'questions' => [
        ['question' => 'Нужен ли свой фотоаппарат?', 'answer' => 'Нет, в мастерской есть камеры для работы в парах.'],
        ['question' => 'Если пойдёт дождь?', 'answer' => 'Перенесём мастерскую на крытую веранду и займёмся расшифровкой письма.'],
    ],
];
$links = is_ssl() ? ['enrollment' => 'open', 'bookingURL' => home_url('/contact'), 'remainingPlaces' => 12] : [];
$standard = $create('sessions', 'lesnaya-smena', 'Лесная разведка', [
    'startDay' => "$year-06-14", 'endDay' => "$year-06-20", 'discountUntil' => "$year-05-01",
] + $links + $conditions);
$special = $create('sessions', 'ekspeditsiya', 'Экспедиция к озеру', [
    'edition' => 'Экспедиция к озеру', 'startDay' => "$year-08-03", 'endDay' => "$year-08-12",
    'price' => 52000, 'minAge' => 12, 'maxAge' => 16,
] + $links + $conditions, '<p>На этой смене у каждой команды свой участок берега. Вечером соединим зарисовки в одну большую карту озера.</p>', 'templates/expedition.php');
$past = $create('sessions', 'po-tropam', 'По лесным тропам', [
    'edition' => 'По лесным тропам', 'startDay' => "$last-10-25", 'endDay' => "$last-10-31",
    'season' => 'autumn', 'sessionTheme' => 'autumn', 'enrollment' => 'closed', 'price' => 32500,
] + $conditions);
$film = $create('programs', 'kinoklub', 'Кино под звёздами', [
    'summary' => 'Снимем с друзьями свой первый фильм и устроим показ для родителей.',
    'legend' => 'Делимся на небольшие съёмочные группы. Каждый попробует побыть и в кадре, и за камерой.',
    'cover' => $images['camera'], 'gallery' => [$images['friends'], $images['notebook']],
    'themeKey' => 'cinema',
]);
$studio = $create('venues', 'masterskaya', 'Мастерская клуба', [
    'locality' => 'В городе', 'listed' => true, 'cover' => $images['notebook'],
    'description' => 'В мастерской есть столы для раскадровки, экран и небольшая студия звукозаписи.',
]);
$day = $create('sessions', 'kino-leto', 'Кино под звёздами', [
    'program' => $film, 'venue' => $studio, 'venueTitle' => 'Мастерская клуба', 'venueLocality' => 'В городе',
    'timeZone' => 'Europe/Moscow', 'season' => 'summer', 'sessionTheme' => 'neutral',
    'startDay' => "$year-07-12", 'endDay' => "$year-07-16", 'dayCamp' => true,
    'minAge' => 9, 'maxAge' => 13, 'price' => 13500, 'enrollment' => 'announced',
    'team' => [['person' => $mentor, 'role' => 'Руководитель студии']],
]);
$course = $create('courses', 'fotostudiya', 'Городская фотостудия', [
    'period' => 'С сентября по май', 'fee' => '3 200 ₽ в месяц', 'remainingPlaces' => 5,
    'groups' => [
        ['ages' => '9–11 лет', 'schedule' => 'Суббота, 11:00', 'location' => 'Мастерская клуба'],
        ['ages' => '12–14 лет', 'schedule' => 'Суббота, 14:00', 'location' => 'Мастерская клуба'],
    ],
    'images' => [$images['friends'], $images['notebook'], $images['camera']],
], 'Учимся замечать свет и цвет, снимать портреты и составлять истории из нескольких кадров. Раз в месяц выходим на фотопрогулку.');
$album = $create('albums', 'lesnye-tropy', 'По лесным тропам', [
    'year' => $last, 'session' => $past, 'program' => $program, 'cover' => $images['trail'],
    'description' => 'Тропинки, привалы и первые находки команды.', 'photos' => $photos,
]);
$create('albums', 'masterstvo', 'В объективе', [
    'year' => $last, 'program' => $program, 'cover' => $images['camera'], 'photos' => array_slice($photos, 2, 4),
]);
$create('albums', 'vecher', 'Вечер у костра', [
    'year' => $last, 'general' => true, 'cover' => $images['tents'], 'photos' => array_slice($photos, 4, 3),
]);
$create('homepage', 'glavnaya', 'Каникулы вместе', [
    'intro' => 'Лесные экспедиции, кино и вечера у костра. Загородные смены и городские мастерские для ребят от 9 до 16 лет.',
    'cover' => $images['friends'], 'images' => [$images['lake'], $images['trail'], $images['tents']],
    'highlights' => [
        ['title' => 'За городом', 'description' => 'Открываем новые места вместе с вожатыми и проводниками.'],
        ['title' => 'В мастерской', 'description' => 'Делаем фильмы, рисуем карты и пробуем себя в новых ролях.'],
    ],
    'about' => 'До отъезда собираемся на встречу с родителями. На смене день начинается с плана маршрута, а завершается рассказами вокруг костра.',
]);
$create('site-settings', 'kontakty', 'Контакты клуба', [
    'email' => 'camp@example.invalid', 'address' => 'Демонстрационная версия. Запись и отправка писем отключены.',
    'contacts' => [['label' => 'Городские мастерские', 'email' => 'studio@example.invalid']],
]);
$create('pages', 'o-lagere', 'Как устроена смена', ['section' => 'about', 'images' => [$images['trail']]],
    'У каждой группы есть свой взрослый наставник. Утром вместе выбираем занятие, вечером отмечаем на общей карте, что удалось узнать.');
$create('pages', 'pervaya-poezdka', 'Если это первая поездка', ['section' => 'info'],
    '<h2>Знакомство с группой</h2><p>Обсудите с ребёнком дорогу, знакомство с группой и распаковку вещей. Договоритесь, когда созвонитесь.</p>');
$create('pages', 'sobrat-ryukzak', 'Что положить в рюкзак', ['section' => 'parents', 'images' => [$images['forest']]],
    '<h2>Соберите вещи вместе</h2><p>Пусть ребёнок сам выберет удобную футболку и запомнит, где лежат сменные вещи.</p><ul><li>Сменная обувь</li><li>Лёгкая куртка</li><li>Блокнот и карандаш</li></ul>');
$create('news', 'fotoprogulka', 'Фотопрогулка по городу', ['category' => 'news', 'images' => [$images['camera']]],
    'Участники фотостудии собрали целую коллекцию необычных отражений в витринах и лужах. В субботу выберем фотографии для выставки.');
$create('news', 'karta', 'Письмо с картой пришло в клуб', ['category' => 'announce', 'program' => $program, 'images' => [$images['notebook']]],
    'В июне возьмём карту с собой в поход. Каждой команде достанется своя подсказка.');
$create('reviews', 'zapiski', 'Полевой дневник', ['approved' => true, 'year' => $last, 'program' => $program, 'signature' => 'Пример отзыва'],
    'Дома мы ещё неделю рассматривали страницы с отпечатками листьев, а в выходные пошли искать такое же дерево у нашей речки.');
$create('reviews', 'sosedi', 'Новые друзья', ['approved' => true, 'year' => $last, 'signature' => 'Пример отзыва'],
    'На второй день уже нашлась команда для похода. Теперь ребята придумывают, куда отправятся в следующий раз.');
update_option('vdc_demo', 1, false);
echo wp_json_encode(compact('standard', 'special', 'day', 'past', 'course', 'album', 'program', 'year', 'last')) . "\n";
