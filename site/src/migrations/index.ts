import * as migration_20261210_203728_foundation from './20261210_203728_foundation';
import * as migration_20261210_204406_photo_archive from './20261210_204406_photo_archive';

export const migrations = [
  {
    up: migration_20261210_203728_foundation.up,
    down: migration_20261210_203728_foundation.down,
    name: '20261210_203728_foundation',
  },
  {
    up: migration_20261210_204406_photo_archive.up,
    down: migration_20261210_204406_photo_archive.down,
    name: '20261210_204406_photo_archive'
  },
];
