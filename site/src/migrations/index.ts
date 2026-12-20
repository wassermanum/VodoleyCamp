import * as migration_20261210_203728_foundation from './20261210_203728_foundation';
import * as migration_20261210_204406_photo_archive from './20261210_204406_photo_archive';
import * as migration_20261210_204901_editorial from './20261210_204901_editorial';
import * as migration_20261210_205241_pilot_sources from './20261210_205241_pilot_sources';
import * as migration_20261210_212121_trial_program_themes from './20261210_212121_trial_program_themes';
import * as migration_20261212_171609_site_foundation from './20261212_171609_site_foundation';
import * as migration_20261213_061615_editorial_transfer from './20261213_061615_editorial_transfer';
import * as migration_20261213_072709_archive_content from './20261213_072709_archive_content';
import * as migration_20261213_073227_review_images from './20261213_073227_review_images';
import * as migration_20261213_163913_session_themes from './20261213_163913_session_themes';
import * as migration_20261213_181830_session_builder from './20261213_181830_session_builder';
import * as migration_20261220_110903_project_catalog from './20261220_110903_project_catalog';
import * as migration_20261220_143159_photo_library from './20261220_143159_photo_library';
import * as migration_20261220_151613_staff_usernames from './20261220_151613_staff_usernames';

export const migrations = [
  {
    up: migration_20261210_203728_foundation.up,
    down: migration_20261210_203728_foundation.down,
    name: '20261210_203728_foundation',
  },
  {
    up: migration_20261210_204406_photo_archive.up,
    down: migration_20261210_204406_photo_archive.down,
    name: '20261210_204406_photo_archive',
  },
  {
    up: migration_20261210_204901_editorial.up,
    down: migration_20261210_204901_editorial.down,
    name: '20261210_204901_editorial',
  },
  {
    up: migration_20261210_205241_pilot_sources.up,
    down: migration_20261210_205241_pilot_sources.down,
    name: '20261210_205241_pilot_sources',
  },
  {
    up: migration_20261210_212121_trial_program_themes.up,
    down: migration_20261210_212121_trial_program_themes.down,
    name: '20261210_212121_trial_program_themes',
  },
  {
    up: migration_20261212_171609_site_foundation.up,
    down: migration_20261212_171609_site_foundation.down,
    name: '20261212_171609_site_foundation',
  },
  {
    up: migration_20261213_061615_editorial_transfer.up,
    down: migration_20261213_061615_editorial_transfer.down,
    name: '20261213_061615_editorial_transfer',
  },
  {
    up: migration_20261213_072709_archive_content.up,
    down: migration_20261213_072709_archive_content.down,
    name: '20261213_072709_archive_content',
  },
  {
    up: migration_20261213_073227_review_images.up,
    down: migration_20261213_073227_review_images.down,
    name: '20261213_073227_review_images',
  },
  {
    up: migration_20261213_163913_session_themes.up,
    down: migration_20261213_163913_session_themes.down,
    name: '20261213_163913_session_themes',
  },
  {
    up: migration_20261213_181830_session_builder.up,
    down: migration_20261213_181830_session_builder.down,
    name: '20261213_181830_session_builder',
  },
  {
    up: migration_20261220_110903_project_catalog.up,
    down: migration_20261220_110903_project_catalog.down,
    name: '20261220_110903_project_catalog',
  },
  {
    up: migration_20261220_143159_photo_library.up,
    down: migration_20261220_143159_photo_library.down,
    name: '20261220_143159_photo_library',
  },
  {
    up: migration_20261220_151613_staff_usernames.up,
    down: migration_20261220_151613_staff_usernames.down,
    name: '20261220_151613_staff_usernames'
  },
];
