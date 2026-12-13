import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "venues" ADD COLUMN "listed" boolean DEFAULT true;
  ALTER TABLE "sessions" ADD COLUMN "source_notes" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_source_notes" varchar;
  ALTER TABLE "pages" ADD COLUMN "import_key" varchar;
  ALTER TABLE "pages" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_import_digest" varchar;
  ALTER TABLE "people" ADD COLUMN "import_key" varchar;
  ALTER TABLE "people" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_people_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_people_v" ADD COLUMN "version_import_digest" varchar;
  ALTER TABLE "news" ADD COLUMN "import_key" varchar;
  ALTER TABLE "news" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_news_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_news_v" ADD COLUMN "version_import_digest" varchar;
  ALTER TABLE "courses" ADD COLUMN "import_key" varchar;
  ALTER TABLE "courses" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_import_digest" varchar;
  ALTER TABLE "reviews" ADD COLUMN "import_key" varchar;
  ALTER TABLE "reviews" ADD COLUMN "import_digest" varchar;
  ALTER TABLE "_reviews_v" ADD COLUMN "version_import_key" varchar;
  ALTER TABLE "_reviews_v" ADD COLUMN "version_import_digest" varchar;
  CREATE UNIQUE INDEX "pages_import_key_idx" ON "pages" USING btree ("import_key");
  CREATE INDEX "_pages_v_version_version_import_key_idx" ON "_pages_v" USING btree ("version_import_key");
  CREATE UNIQUE INDEX "people_import_key_idx" ON "people" USING btree ("import_key");
  CREATE INDEX "_people_v_version_version_import_key_idx" ON "_people_v" USING btree ("version_import_key");
  CREATE UNIQUE INDEX "news_import_key_idx" ON "news" USING btree ("import_key");
  CREATE INDEX "_news_v_version_version_import_key_idx" ON "_news_v" USING btree ("version_import_key");
  CREATE UNIQUE INDEX "courses_import_key_idx" ON "courses" USING btree ("import_key");
  CREATE INDEX "_courses_v_version_version_import_key_idx" ON "_courses_v" USING btree ("version_import_key");
  CREATE UNIQUE INDEX "reviews_import_key_idx" ON "reviews" USING btree ("import_key");
  CREATE INDEX "_reviews_v_version_version_import_key_idx" ON "_reviews_v" USING btree ("version_import_key");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "pages_import_key_idx";
  DROP INDEX "_pages_v_version_version_import_key_idx";
  DROP INDEX "people_import_key_idx";
  DROP INDEX "_people_v_version_version_import_key_idx";
  DROP INDEX "news_import_key_idx";
  DROP INDEX "_news_v_version_version_import_key_idx";
  DROP INDEX "courses_import_key_idx";
  DROP INDEX "_courses_v_version_version_import_key_idx";
  DROP INDEX "reviews_import_key_idx";
  DROP INDEX "_reviews_v_version_version_import_key_idx";
  ALTER TABLE "venues" DROP COLUMN "listed";
  ALTER TABLE "sessions" DROP COLUMN "source_notes";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_source_notes";
  ALTER TABLE "pages" DROP COLUMN "import_key";
  ALTER TABLE "pages" DROP COLUMN "import_digest";
  ALTER TABLE "_pages_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_pages_v" DROP COLUMN "version_import_digest";
  ALTER TABLE "people" DROP COLUMN "import_key";
  ALTER TABLE "people" DROP COLUMN "import_digest";
  ALTER TABLE "_people_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_people_v" DROP COLUMN "version_import_digest";
  ALTER TABLE "news" DROP COLUMN "import_key";
  ALTER TABLE "news" DROP COLUMN "import_digest";
  ALTER TABLE "_news_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_news_v" DROP COLUMN "version_import_digest";
  ALTER TABLE "courses" DROP COLUMN "import_key";
  ALTER TABLE "courses" DROP COLUMN "import_digest";
  ALTER TABLE "_courses_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_courses_v" DROP COLUMN "version_import_digest";
  ALTER TABLE "reviews" DROP COLUMN "import_key";
  ALTER TABLE "reviews" DROP COLUMN "import_digest";
  ALTER TABLE "_reviews_v" DROP COLUMN "version_import_key";
  ALTER TABLE "_reviews_v" DROP COLUMN "version_import_digest";`)
}
