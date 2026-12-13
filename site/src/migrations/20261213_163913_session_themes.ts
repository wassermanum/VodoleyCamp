import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_sessions_session_theme" AS ENUM('neutral', 'autumn', 'winter', 'spring', 'summer');
  CREATE TYPE "public"."enum__sessions_v_version_session_theme" AS ENUM('neutral', 'autumn', 'winter', 'spring', 'summer');
  ALTER TABLE "programs" ADD COLUMN "archived" boolean DEFAULT false;
  ALTER TABLE "_programs_v" ADD COLUMN "version_archived" boolean DEFAULT false;
  ALTER TABLE "sessions" ADD COLUMN "session_theme" "enum_sessions_session_theme" DEFAULT 'neutral';
  ALTER TABLE "_sessions_v" ADD COLUMN "version_session_theme" "enum__sessions_v_version_session_theme" DEFAULT 'neutral';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "programs" DROP COLUMN "archived";
  ALTER TABLE "_programs_v" DROP COLUMN "version_archived";
  ALTER TABLE "sessions" DROP COLUMN "session_theme";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_session_theme";
  DROP TYPE "public"."enum_sessions_session_theme";
  DROP TYPE "public"."enum__sessions_v_version_session_theme";`)
}
