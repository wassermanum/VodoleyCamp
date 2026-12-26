# Резервная копия WordPress в Docker Compose

Команды выполняются из корня проекта в Bash под Linux или в Debian WSL. Нужны Docker Compose, Git, GNU tar, gzip и sha256sum. Перед копированием завершите импорт и договоритесь о паузе в редактировании, загрузке и удалении файлов. Сайт останется доступен. Транзакция MariaDB сохраняет согласованное состояние таблиц InnoDB. Для базы и отдельных томов Docker общей транзакции нет.

## Сохранение

Выберите имя **нужного** проекта. В Windows команду можно запустить с префиксом "wsl -d Debian --exec".

```bash
bash wordpress/scripts/backup.sh -p vodoley-content
bash wordpress/scripts/backup.sh -p vodoley-wp
```

Первая команда сохраняет перенесённые материалы, вторая — демонстрационный стенд. Имя проекта выбирает работающие контейнеры. Файл окружения по умолчанию — `wordpress/.env`, другой можно указать параметром `-e`. Пароль базы берётся внутри контейнера. Скрипт не останавливает сервисы, не меняет сайт и не выводит учётные данные.

Копия создаётся в исключённом из Git каталоге `backups/wordpress-port/<проект>-<UTC>`. Ориентируйтесь на статус `Verified` и наличие итогового `SHA256SUMS`. Каталог без этого файла или с `SHA256SUMS.partial` считается незавершённым. При ошибке оставьте его для диагностики и запустите новую копию.

| Файл | Содержимое |
|---|---|
| `database.sql.gz` | Таблицы WordPress, записи, настройки, связи с файлами, учётные записи и хеши паролей |
| `private.tar` | Том `files` целиком, в том числе закрытые файлы, оригиналы и размеры изображений |
| `core.tar.gz` | Том `core`, включая `.htaccess`, переводы, дополнительные плагины и другие локальные изменения. Автоматический `wp-config.php`, подключённые каталоги темы и плагина и файл защиты медиа исключены. Исходники темы, плагина и защиты входят в `project.tar.gz` |
| `project.tar.gz` | Плагин и тема «Водолея» из рабочего дерева, в том числе ещё не закоммиченные правки, Compose, конфигурация PHP, образец окружения, скрипты и тесты |
| `manifest.txt`, `SHA256SUMS` | Время, имя проекта, версия Git, образы, количество таблиц и элементов архива и контрольные суммы |

При проверке выполняются чтение архивов, проверка конца SQL-дампа, сверка контрольных сумм и повторное хеширование тома с файлами. Контрольные суммы помогают обнаружить повреждение при копировании. Для восстановления берите только доверенную копию.

**Архивы содержат закрытые данные и не зашифрованы.** Доступ к каталогу ограничьте в том числе в Windows. Для хранения вне компьютера используйте закрытое шифрованное хранилище. Отдельно храните пароль администратора WordPress, файл окружения и возможные ручные дополнения к `wp-config.php`. Подключать исходный `.env` к новому стенду не требуется. После восстановления с новыми ключами WordPress понадобится вход заново.

## Восстановление на отдельном стенде

Возьмите абсолютный путь к завершённому снимку. Пример рассчитан на свободный порт 19091. Для реальных закрытых данных используйте доверенный изолированный компьютер. Все записи выполняются в новый проект с отдельными томами. Проверка не затрагивает демонстрационную или рабочую установку. Для защиты от случайной перезаписи команды создают уникальное имя проекта, проверяют отсутствие контейнеров и томов с таким именем. Путь к родительскому каталогу должен быть доступен для записи. Выбирайте файловую систему с запасом места для развёрнутого проекта и томов.

```bash
set -euo pipefail
set +x
umask 077
snapshot="$PWD/backups/wordpress-port/ИМЯ_ГОТОВОЙ_КОПИИ"
(cd "$snapshot" && sha256sum --check SHA256SUMS)
test -f "$snapshot/project.tar.gz"
restore="vdc-restore-$(date -u +%Y%m%d%H%M%S)"
test -z "$(docker ps -aq --filter "label=com.docker.compose.project=$restore")"
test -z "$(docker volume ls -q --filter "label=com.docker.compose.project=$restore")"
for name in db files core; do
  if docker volume inspect "${restore}_$name" >/dev/null 2>&1; then exit 1; fi
done

mkdir "$snapshot/../$restore"
cd "$snapshot/../$restore"
tar -xzf "$snapshot/project.tar.gz"
export VDC_URL=http://127.0.0.1:19091 VDC_PORT=19091
export VDC_DB_PASSWORD="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
printf 'VDC_PORT=%s\nVDC_URL=%s\nVDC_DB_PASSWORD=%s\n' \
  "$VDC_PORT" "$VDC_URL" "$VDC_DB_PASSWORD" > wordpress/.env
unset VDC_DB_PASSWORD
dc=(docker compose --env-file wordpress/.env -p "$restore" -f compose.wordpress.yaml)
"${dc[@]}" up -d --wait db
gzip -dc "$snapshot/database.sql.gz" | "${dc[@]}" exec -T db sh -ec \
  'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb --user="$MARIADB_USER" --default-character-set=utf8mb4 "$MARIADB_DATABASE"'
"${dc[@]}" run --rm --no-deps -T --entrypoint tar web \
  -xzf - -C /var/www/html < "$snapshot/core.tar.gz"
"${dc[@]}" run --rm --no-deps -T --entrypoint tar web \
  -xf - -C /var/vodoley-private < "$snapshot/private.tar"
"${dc[@]}" up -d --wait web
"${dc[@]}" exec -T -u www-data web test -w /var/vodoley-private
"${dc[@]}" exec -T web tar --compare -f - -C /var/vodoley-private < "$snapshot/private.tar"
"${dc[@]}" exec -T db sh -ec \
  'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb-check --user="$MARIADB_USER" "$MARIADB_DATABASE"'
printf 'Проект %s в %s\n' "$restore" "$PWD"
```

**Не запускайте `setup.php` и заполнение демоданными поверх восстановленной базы.** Сверьте образ и версию с `manifest.txt`, откройте главную и `/wp-admin/`, войдите под пользователем из этой базы. Проверьте стоимость смены, шаблон индивидуальной страницы, черновики, обложку альбома и переход между кадрами. В приватном окне проверьте, что закрытые материалы по-прежнему недоступны. На тестовом порту абсолютные адреса в текстах и сторонних настройках могут вести на исходный адрес. Перед переносом на новый домен используйте совместимую с сериализованными данными замену ссылок и проверьте их отдельно.

Чтобы остановить отдельную проверку и сохранить её данные, в той же оболочке используйте `"${dc[@]}" stop`. Для повторного запуска используйте указанные имя проекта и каталог с его `wordpress/.env`. Настройки и тома исходных проектов остаются прежними.
