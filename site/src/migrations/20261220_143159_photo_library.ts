import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_media_photo_season" AS ENUM('winter', 'spring', 'summer', 'autumn');
  ALTER TABLE "media" ALTER COLUMN "approved" SET DEFAULT true;
  ALTER TABLE "media" ADD COLUMN "photo_year" numeric;
  ALTER TABLE "media" ADD COLUMN "photo_season" "enum_media_photo_season";
  ALTER TABLE "media" ADD COLUMN "photo_program_id" integer;
  ALTER TABLE "media" ADD COLUMN "photo_course_id" integer;
  ALTER TABLE "media" ADD CONSTRAINT "media_photo_program_id_programs_id_fk" FOREIGN KEY ("photo_program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_photo_course_id_courses_id_fk" FOREIGN KEY ("photo_course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "media_photo_year_idx" ON "media" USING btree ("photo_year");
  CREATE INDEX "media_photo_season_idx" ON "media" USING btree ("photo_season");
  CREATE INDEX "media_photo_program_idx" ON "media" USING btree ("photo_program_id");
  CREATE INDEX "media_photo_course_idx" ON "media" USING btree ("photo_course_id");

  -- The original archive is in draft versions. Never change visibility or
  -- guess between conflicting dates/projects for a reused photograph.
  WITH photos AS (
    SELECT p.file_id, a.version_year AS yr, a.version_program_id AS program,
      COALESCE(s.season::text, CASE
        WHEN a.version_title ~ '[Зз][Ии][Мм]' THEN 'winter'
        WHEN a.version_title ~ '[Вв][Ее][Сс][НнЕе]' THEN 'spring'
        WHEN a.version_title ~ '[Лл][Ее][Тт][ОоНн]' THEN 'summer'
        WHEN a.version_title ~ '[Оо][Сс][Ее][Нн]' THEN 'autumn'
      END) AS season
    FROM _albums_v a
    CROSS JOIN LATERAL (
      SELECT file_id FROM _albums_v_version_photos WHERE _parent_id = a.id
      UNION SELECT a.version_cover_id
    ) p
    LEFT JOIN sessions s ON s.id = a.version_session_id
    WHERE a.latest AND p.file_id IS NOT NULL
  ), tags AS (
    SELECT file_id,
      CASE WHEN count(DISTINCT yr) = 1 THEN min(yr) END AS yr,
      CASE WHEN count(DISTINCT season) = 1 THEN min(season) END AS season,
      CASE WHEN count(DISTINCT program) = 1 THEN min(program) END AS program
    FROM photos GROUP BY file_id
  )
  UPDATE media m SET photo_year = t.yr, photo_season = t.season::enum_media_photo_season,
    photo_program_id = t.program FROM tags t WHERE m.id = t.file_id;

  WITH links AS (
    SELECT v.parent_id, r.media_id FROM _programs_v v
      JOIN _programs_v_rels r ON r.parent_id = v.id WHERE v.latest
    UNION SELECT parent_id, version_cover_id FROM _programs_v WHERE latest
    UNION SELECT v.parent_id, a.image_id FROM _programs_v v
      JOIN _programs_v_version_activities a ON a._parent_id = v.id WHERE v.latest
  )
  UPDATE media m SET photo_program_id = t.program FROM (
    SELECT media_id, min(parent_id) AS program FROM links GROUP BY media_id
    HAVING count(DISTINCT parent_id) = 1
  ) t WHERE m.id = t.media_id AND m.photo_program_id IS NULL;

  UPDATE media m SET photo_course_id = t.course FROM (
    SELECT r.media_id, min(v.parent_id) AS course FROM _courses_v v
      JOIN _courses_v_rels r ON r.parent_id = v.id WHERE v.latest
      GROUP BY r.media_id HAVING count(DISTINCT v.parent_id) = 1
  ) t WHERE m.id = t.media_id;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "media" DROP CONSTRAINT "media_photo_program_id_programs_id_fk";

  ALTER TABLE "media" DROP CONSTRAINT "media_photo_course_id_courses_id_fk";

  DROP INDEX "media_photo_year_idx";
  DROP INDEX "media_photo_season_idx";
  DROP INDEX "media_photo_program_idx";
  DROP INDEX "media_photo_course_idx";
  ALTER TABLE "media" ALTER COLUMN "approved" SET DEFAULT false;
  ALTER TABLE "media" DROP COLUMN "photo_year";
  ALTER TABLE "media" DROP COLUMN "photo_season";
  ALTER TABLE "media" DROP COLUMN "photo_program_id";
  ALTER TABLE "media" DROP COLUMN "photo_course_id";
  DROP TYPE "public"."enum_media_photo_season";`)
}
