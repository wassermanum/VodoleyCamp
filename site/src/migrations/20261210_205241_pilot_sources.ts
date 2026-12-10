import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "venues" ADD COLUMN "import_key" varchar;
  ALTER TABLE "venues" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "programs" ADD COLUMN "import_key" varchar;
  ALTER TABLE "programs" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_programs_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_programs_v" ADD COLUMN "version_import_digest" varchar;
  ALTER TABLE "sessions" ADD COLUMN "import_key" varchar;
  ALTER TABLE "sessions" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_import_digest" varchar;
  ALTER TABLE "albums" ADD COLUMN "import_key" varchar;
  ALTER TABLE "albums" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_albums_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_albums_v" ADD COLUMN "version_import_digest" varchar;
  CREATE UNIQUE INDEX "venues_import_key_idx" ON "venues" USING btree ("import_key");
  CREATE UNIQUE INDEX "programs_import_key_idx" ON "programs" USING btree ("import_key");
  CREATE INDEX "_programs_v_version_version_import_key_idx" ON "_programs_v" USING btree ("version_import_key");
  CREATE UNIQUE INDEX "sessions_import_key_idx" ON "sessions" USING btree ("import_key");
  CREATE INDEX "_sessions_v_version_version_import_key_idx" ON "_sessions_v" USING btree ("version_import_key");
  CREATE UNIQUE INDEX "albums_import_key_idx" ON "albums" USING btree ("import_key");
  CREATE INDEX "_albums_v_version_version_import_key_idx" ON "_albums_v" USING btree ("version_import_key");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "venues_import_key_idx";
  DROP INDEX "programs_import_key_idx";
  DROP INDEX "_programs_v_version_version_import_key_idx";
  DROP INDEX "sessions_import_key_idx";
  DROP INDEX "_sessions_v_version_version_import_key_idx";
  DROP INDEX "albums_import_key_idx";
  DROP INDEX "_albums_v_version_version_import_key_idx";
  ALTER TABLE "venues" DROP COLUMN "import_key";
  ALTER TABLE "venues" DROP COLUMN "import_digest";
  ALTER TABLE "programs" DROP COLUMN "import_key";
  ALTER TABLE "programs" DROP COLUMN "import_digest";
  ALTER TABLE "_programs_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_programs_v" DROP COLUMN "version_import_digest";
  ALTER TABLE "sessions" DROP COLUMN "import_key";
  ALTER TABLE "sessions" DROP COLUMN "import_digest";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_import_digest";
  ALTER TABLE "albums" DROP COLUMN "import_key";
  ALTER TABLE "albums" DROP COLUMN "import_digest";
  ALTER TABLE "_albums_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_albums_v" DROP COLUMN "version_import_digest";`)
}
