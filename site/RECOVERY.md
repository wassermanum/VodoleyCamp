# Восстановление локальной копии

PostgreSQL содержит записи, версии, пользователей и метаданные. Сами снимки и PDF лежат на диске. Для согласованной копии на время записи дампа и упаковки файлов остановите экземпляры приложения, импорты и фоновые задачи, которые могут писать в эту среду. PostgreSQL должен продолжать работать.

## Создание пары БД и файлов

Пример команд рассчитан на PowerShell и утилиты PostgreSQL 17 в PATH. Задайте стандартные переменные libpq `PGHOST`, `PGPORT`, `PGUSER` и настройте пароль через pgpass или `PGPASSWORD`. Для этого проекта локальный порт по умолчанию 55439. Работайте из каталога `site`. В примере за пределами репозитория понадобится свободное место под дамп и файлы.

```powershell
$backupDir = Join-Path $env:TEMP ('vodoley-backup-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $backupDir | Out-Null
pg_dump --format=custom --no-owner --no-acl --file "$backupDir/database.dump" vodoley
if ($LASTEXITCODE) { throw 'Ошибка pg_dump' }
$files = @('media','uploads') | Where-Object { Test-Path -LiteralPath $_ }
if ($files) {
  tar -cf "$backupDir/files.tar" @files
  if ($LASTEXITCODE) { throw 'Ошибка упаковки файлов' }
}
git rev-parse HEAD | Set-Content "$backupDir/revision.txt"
Get-ChildItem $backupDir -File | Get-FileHash -Algorithm SHA256
```

Если задан `LOCAL_STORAGE_ROOT`, выполните упаковку относительно этого каталога. Пустая медиатека может ещё не иметь каталогов на диске. Храните дамп и файлы одной версии вместе, а `PAYLOAD_SECRET` и настройки доступа — в закрытом хранилище окружения. Для S3 перед выпуском потребуется сопоставить снимок БД с версиями объектов конкретного провайдера.

## Восстановление в новый экземпляр

Используйте идентичную ревизию приложения. Команда `createdb` создаёт отдельную базу. Если имя занято, выберите свободное.

```powershell
$restoredDatabase = 'vodoley_restore_' + ([guid]::NewGuid().ToString('N').Substring(0,8))
$restoredFiles = Join-Path $env:TEMP $restoredDatabase
New-Item -ItemType Directory -Path $restoredFiles | Out-Null
createdb $restoredDatabase
if ($LASTEXITCODE) { throw 'Ошибка создания новой БД' }
pg_restore --exit-on-error --single-transaction --no-owner --no-acl --dbname $restoredDatabase "$backupDir/database.dump"
if ($LASTEXITCODE) { throw 'Ошибка pg_restore' }
if (Test-Path "$backupDir/files.tar") {
  tar -xf "$backupDir/files.tar" -C $restoredFiles
  if ($LASTEXITCODE) { throw 'Ошибка восстановления файлов' }
}
$env:LOCAL_STORAGE_ROOT = $restoredFiles
$env:SITE_URL = 'http://127.0.0.1:3100'
```

В этом терминале задайте `DATABASE_URL` с именем новой базы и прежний `PAYLOAD_SECRET`. Запустите `pnpm exec next start --hostname 127.0.0.1 --port 3100` из каталога собранного приложения. Проверьте вход сотрудника, программу, заезд, альбом, прямые ссылки на оригинал, миниатюру и PDF. Сравните SHA-256 файлов с исходной средой. Для прогонки миграции следующего релиза используйте восстановленную копию.

**Проверка 11 декабря 2026 года.** На PostgreSQL 17.6 восстановлены пилотная программа и отдельный контрольный альбом в новую локальную базу. Новый процесс Next.js читал файлы из отдельного каталога. Проверены вход администратора, публичные страницы программы и альбома и совпадение SHA-256 у оригинала PNG, миниатюры и PDF. Проверка внешнего staging и объектного хранилища предстоит после выбора площадки.
