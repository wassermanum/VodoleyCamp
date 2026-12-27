<?php
defined('ABSPATH') || exit;

/** The same field descriptions drive the editor and server-side validation.
 *  Keys intentionally match the exported project data. IDs always point to WP.
 */
function vdc_admin_schema(string $type): array {
    $seasons = ['winter'=>'Зима', 'spring'=>'Весна', 'summer'=>'Лето', 'autumn'=>'Осень'];
    $status = ['announced'=>'Анонсирован', 'open'=>'Набор открыт', 'full'=>'Мест нет',
               'closed'=>'Набор закрыт', 'cancelled'=>'Отменён'];
    $program = ['relation', 'Программа', 'vdc_program'];
    $order = ['integer', 'Порядок в списке', 'default'=>0, 'help'=>'Меньшие числа показываются первыми.'];
    $images = ['images', 'Фотографии и иллюстрации'];
    $places = ['integer', 'Свободных мест', 'min'=>0,
               'help'=>'Обновляется вручную. Ноль закрывает запись. Если число неизвестно, оставьте поле пустым.'];
    $documents = ['documents', 'Документы для скачивания', 'help'=>'PDF и DOCX появятся только после допуска.'];
    $cover = ['image', 'Обложка'];
    $application = ['url', 'Ссылка для записи'];
    $admin = ['admin'=>true];
    $externalVideo = defined('VDC_EXTERNAL_VIDEO_ONLY') && VDC_EXTERNAL_VIDEO_ONLY;
    return match ($type) {
        'vdc_program' => [
            'О программе' => [
                'summary' => ['rich', 'Краткое описание', 'required'=>true],
                'eyebrow' => ['text', 'Подпись над историей'],
                'legendTitle' => ['text', 'Заголовок истории'],
                'legend' => ['rich', 'История и сюжет', 'rows'=>8],
                'notes' => ['rich', 'Что ещё важно знать'],
            ],
            'Занятия' => [
                'activities' => ['rows', 'Занятия', [
                    'title'=>['text','Название', 'required'=>true],
                    'description'=>['rich','Описание'],
                    'image'=>['image','Фотография'],
                ]],
            ],
            'Фотографии и оформление' => [
                'cover'=>$cover, 'images'=>['images','Фотографии в тексте'], 'gallery'=>['images','Галерея'],
                'themeKey'=>['select','Иллюстрация при отсутствии фото',
                    ['default'=>'Основное','wizard-school'=>'Школа волшебства','cinema'=>'Киноклуб'], 'default'=>'default'] + $admin,
                'archived'=>['check','Только в архиве', 'help'=>'Прямые ссылки остаются доступны.'] + $admin,
            ],
        ],
        'vdc_session' => [
            'Программа и даты' => [
                'program'=>$program + ['required'=>true, 'help'=>'Сюжет и фото общие для всех смен этой программы.'],
                'edition'=>['text','Особое название смены', 'help'=>'Если оставить пустым, используется название программы.'],
                'dayCamp'=>['check','Дневная смена в городе'],
                'venue'=>['relation','Место проведения','vdc_venue','help'=>'Обязательно, если указаны даты смены.'],
                'season'=>['select','Сезон для поиска',$seasons, 'required'=>true],
                'plannedYear'=>['integer','Год анонса', 'min'=>1000, 'max'=>9999,
                    'help'=>'Для анонса без дат укажите год и сезон. После ввода обеих дат год рассчитывается автоматически.'],
                'startDay'=>['date','Начало смены'], 'endDay'=>['date','Окончание смены'],
                'minAge'=>['integer','Возраст от, лет', 'min'=>0], 'maxAge'=>['integer','До, лет', 'min'=>0],
                'timeZone'=>['timezone','Часовой пояс', 'default'=>'Europe/Moscow',
                    'help'=>'В начале первого дня по этому времени запись закрывается.'] + $admin,
                'sessionTheme'=>['select','Оформление страницы',['neutral'=>'Нейтральное'] + $seasons, 'default'=>'neutral',
                    'help'=>'Цвета и иллюстрации не зависят от сезона для поиска.'],
            ],
            'Цена и запись' => [
                'price'=>['integer','Стоимость, ₽', 'min'=>0, 'help'=>'Ноль означает «бесплатно». При пустом поле цена уточняется.'],
                'remainingPlaces'=>$places, 'enrollment'=>['select','Статус записи',$status, 'required'=>true, 'default'=>'announced'],
                'bookingURL'=>$application + ['help'=>'При открытой записи нужна прямая HTTPS-ссылка на форму или консультацию.'],
                'includedItems'=>['rows','Что входит в стоимость',['text'=>['text','Услуга','required'=>true]]],
            ],
            'Команда и скидки' => [
                'team'=>['rows','Команда смены',[
                    'person'=>['relation','Сотрудник','vdc_person','required'=>true],
                    'role'=>['text','Роль на этой смене','required'=>true],
                ]],
                'loyaltyEnabled'=>['check','Показывать программу лояльности'],
                'loyaltyOffers'=>['rows','Предложения',['text'=>['rich','Предложение и условия','required'=>true]]],
                'discounts'=>['rich','Дополнительные условия скидок'],
                'discountUntil'=>['date','Скидки действуют по этот день включительно'],
            ],
            'Поездка и подготовка' => [
                'transfer'=>['rich','Трансфер'],
                'accommodation'=>['rich','Проживание', 'help'=>'По умолчанию берётся описание площадки.'],
                'meals'=>['rich','Питание', 'help'=>'По умолчанию берётся описание площадки.'],
                'schedule'=>['area','Распорядок дня','rows'=>6,'help'=>'По одному событию в строке, например «9:30 Завтрак».'],
                'preparation'=>['rich','Что взять с собой'],
                'questions'=>['rows','Частые вопросы',[
                    'question'=>['text','Вопрос','required'=>true], 'answer'=>['rich','Ответ','required'=>true],
                ]],
            ],
        ],
        'vdc_course' => [
            'Городской проект' => [
                'period'=>['text','Период занятий'], 'fee'=>['text','Стоимость и период', 'help'=>'Например, «2 500 ₽ в месяц».'],
                'remainingPlaces'=>$places, 'url'=>$application, 'sortOrder'=>$order,
                'groups'=>['rows','Расписание групп',[
                    'ages'=>['text','Возраст','required'=>true], 'schedule'=>['text','Дни недели и время','required'=>true],
                    'location'=>['text','Адрес занятий','required'=>true],
                ]],
                'images'=>$images,
            ],
        ],
        'vdc_venue' => [
            'Место проведения' => [
                'locality'=>['text','Населённый пункт','required'=>true],
                'listed'=>['check','Показывать информацию о базе','default'=>true],
                'description'=>['rich','О площадке'], 'lodging'=>['rich','Проживание'],
                'meals'=>['rich','Питание'], 'grounds'=>['rich','Территория и инфраструктура'],
                'website'=>['website','Сайт базы для справки'] + $admin,
                'cover'=>$cover, 'gallery'=>['images','Галерея площадки'],
            ],
        ],
        'vdc_person' => [
            'Профиль участника команды' => [
                'listed'=>['check','Показывать в разделе «Наша команда»','default'=>true,
                    'help'=>'Без этой отметки опубликованный профиль останется доступен по ссылке.'],
                'sortOrder'=>$order, 'bio'=>['rich','Об участнике команды','rows'=>6],
                'portrait'=>['image','Портрет'], 'images'=>$images,
            ],
        ],
        'vdc_review' => [
            'Публикация отзыва' => [
                'signature'=>['text','Подпись автора'], 'year'=>['integer','Год отзыва','min'=>1900,'max'=>9999],
                'program'=>$program, 'sortOrder'=>$order,
                'approved'=>['check','Разрешить показ на сайте', 'help'=>'После правки редактором потребуется повторное разрешение.'] + $admin,
                'images'=>$images,
            ],
        ],
        'vdc_video' => [
            'Видеозапись' => [
                'url'=>['url','Ссылка на видео','required'=>true,'help'=>$externalVideo
                    ? 'На этом сервере видео публикуются по внешней ссылке. Укажите адрес ролика на видеохостинге.'
                    : 'Укажите HTTPS-ссылку на ролик у источника.'],
                'program'=>$program, 'sortOrder'=>$order,
            ] + ($externalVideo ? [] : [
                'clip'=>['clip','Видео для просмотра на сайте','help'=>'При желании выберите допущенный файл MP4.'],
            ]),
        ],
        'vdc_album' => [
            'Фотоальбом' => [
                'year'=>['integer','Год съёмки','min'=>1900, 'max'=>9999, 'required'=>true,'default'=>(int)wp_date('Y')],
                'general'=>['check','Общий альбом без программы и смены'],
                'program'=>$program, 'session'=>['relation','Смена этой программы','vdc_session'],
                'description'=>['rich','Описание альбома'], 'sourceURL'=>['url','Ссылка на оригинал альбома'] + $admin,
                'cover'=>$cover + ['help'=>'По умолчанию выбирается первый снимок.'],
                'photos'=>['photos','Фотографии','help'=>'Альбом без снимков не виден посетителям. Подписи относятся только к этому альбому. Один снимок можно использовать в других альбомах.'],
            ],
        ],
        'post' => [
            'Новость' => [
                'category'=>['text','Рубрика сайта'], 'program'=>$program, 'url'=>['url','Ссылка «Подробнее»'],
                'images'=>$images, 'documents'=>$documents,
            ],
        ],
        'page' => [
            'Страница и памятки' => [
                'section'=>['select','Раздел сайта', ['parents'=>'Подготовка к поездке','about'=>'О нас','info'=>'Правила и документы'],
                    'default'=>'parents', 'help'=>'Раздел участвует в адресе. После публикации новый адрес требует перенаправления.'],
                'sortOrder'=>$order, 'images'=>$images, 'documents'=>$documents,
            ],
        ],
        'vdc_home' => [
            'Главная страница' => [
                'intro'=>['area','Текст под заголовком'], 'cover'=>['image','Первая фотография'],
                'images'=>['images','Лента обложки','help'=>'На главной появятся до шести разных снимков вместе с первой фотографией.'],
            ],
            'О нас' => [
                'highlights'=>['rows','Коротко о лагере',[
                    'title'=>['text','Заголовок','required'=>true], 'description'=>['area','Описание','required'=>true],
                ]],
                'about'=>['rich','Как проходят выездные проекты','rows'=>7],
            ],
        ],
        'vdc_settings' => [
            'Контакты' => [
                'phone'=>['text','Основной телефон'], 'email'=>['email','Электронная почта'], 'address'=>['text','Адрес центра'],
                'contacts'=>['rows','Другие контакты',[
                    'label'=>['text','Назначение','required'=>true], 'phone'=>['text','Телефон'], 'email'=>['email','Почта'],
                ]],
                'links'=>['rows','Официальные ссылки',[
                    'label'=>['text','Подпись','required'=>true], 'url'=>['url','Ссылка','required'=>true],
                ]],
            ],
        ] + (isset(get_registered_nav_menus()['primary']) ? [] : [
            'Навигация' => [
                'navigation'=>['rows','Пункты меню',[
                    'label'=>['text','Подпись','required'=>true], 'path'=>['path','Внутренний адрес','required'=>true],
                    'footerOnly'=>['check','Только в подвале'],
                ], 'help'=>'Укажите путь от корня сайта, например /sessions. Пустой список включает стандартные пункты.'],
            ],
        ]),
        default => [],
    };
}
