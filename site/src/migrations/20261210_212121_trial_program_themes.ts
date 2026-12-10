import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_programs_theme_key" ADD VALUE 'wizard-school';
  ALTER TYPE "public"."enum_programs_theme_key" ADD VALUE 'cinema';
  ALTER TYPE "public"."enum__programs_v_version_theme_key" ADD VALUE 'wizard-school';
  ALTER TYPE "public"."enum__programs_v_version_theme_key" ADD VALUE 'cinema';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DATA TYPE text;
  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DEFAULT 'default'::text;
  UPDATE "programs" SET "theme_key" = 'default' WHERE "theme_key" IN ('wizard-school', 'cinema');
  DROP TYPE "public"."enum_programs_theme_key";
  CREATE TYPE "public"."enum_programs_theme_key" AS ENUM('default');
  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DEFAULT 'default'::"public"."enum_programs_theme_key";
  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DATA TYPE "public"."enum_programs_theme_key" USING "theme_key"::"public"."enum_programs_theme_key";
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DATA TYPE text;
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DEFAULT 'default'::text;
  UPDATE "_programs_v" SET "version_theme_key" = 'default' WHERE "version_theme_key" IN ('wizard-school', 'cinema');
  DROP TYPE "public"."enum__programs_v_version_theme_key";
  CREATE TYPE "public"."enum__programs_v_version_theme_key" AS ENUM('default');
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DEFAULT 'default'::"public"."enum__programs_v_version_theme_key";
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DATA TYPE "public"."enum__programs_v_version_theme_key" USING "version_theme_key"::"public"."enum__programs_v_version_theme_key";`)
}
