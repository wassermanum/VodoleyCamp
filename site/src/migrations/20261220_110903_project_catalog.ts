import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "sessions" ADD COLUMN "planned_year" numeric;
  ALTER TABLE "sessions" ADD COLUMN "remaining_places" numeric;
  ALTER TABLE "sessions" ADD COLUMN "meals" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_planned_year" numeric;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_remaining_places" numeric;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_meals" varchar;
  ALTER TABLE "courses" ADD COLUMN "remaining_places" numeric;
  ALTER TABLE "_courses_v" ADD COLUMN "version_remaining_places" numeric;
  CREATE INDEX "sessions_planned_year_idx" ON "sessions" USING btree ("planned_year");
  CREATE INDEX "_sessions_v_version_version_planned_year_idx" ON "_sessions_v" USING btree ("version_planned_year");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "sessions_planned_year_idx";
  DROP INDEX "_sessions_v_version_version_planned_year_idx";
  ALTER TABLE "sessions" DROP COLUMN "planned_year";
  ALTER TABLE "sessions" DROP COLUMN "remaining_places";
  ALTER TABLE "sessions" DROP COLUMN "meals";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_planned_year";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_remaining_places";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_meals";
  ALTER TABLE "courses" DROP COLUMN "remaining_places";
  ALTER TABLE "_courses_v" DROP COLUMN "version_remaining_places";`)
}
