import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "venues_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "media_id" integer
  );

  CREATE TABLE "sessions_included_items" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "text" varchar
  );

  CREATE TABLE "sessions_loyalty_offers" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "text" varchar
  );

  CREATE TABLE "_sessions_v_version_included_items" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "text" varchar,
    "_uuid" varchar
  );

  CREATE TABLE "_sessions_v_version_loyalty_offers" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "text" varchar,
    "_uuid" varchar
  );

  ALTER TABLE "venues" ADD COLUMN "lodging" varchar;
  ALTER TABLE "venues" ADD COLUMN "meals" varchar;
  ALTER TABLE "venues" ADD COLUMN "grounds" varchar;
  ALTER TABLE "programs" ADD COLUMN "notes" varchar;
  ALTER TABLE "_programs_v" ADD COLUMN "version_notes" varchar;
  ALTER TABLE "sessions" ADD COLUMN "loyalty_enabled" boolean DEFAULT false;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_loyalty_enabled" boolean DEFAULT false;
  UPDATE "sessions" SET "loyalty_enabled" = true WHERE btrim("discounts") <> '';
  UPDATE "_sessions_v" SET "version_loyalty_enabled" = true WHERE btrim("version_discounts") <> '';
  ALTER TABLE "venues_rels" ADD CONSTRAINT "venues_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."venues"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "venues_rels" ADD CONSTRAINT "venues_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "sessions_included_items" ADD CONSTRAINT "sessions_included_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "sessions_loyalty_offers" ADD CONSTRAINT "sessions_loyalty_offers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_sessions_v_version_included_items" ADD CONSTRAINT "_sessions_v_version_included_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_sessions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_sessions_v_version_loyalty_offers" ADD CONSTRAINT "_sessions_v_version_loyalty_offers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_sessions_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "venues_rels_order_idx" ON "venues_rels" USING btree ("order");
  CREATE INDEX "venues_rels_parent_idx" ON "venues_rels" USING btree ("parent_id");
  CREATE INDEX "venues_rels_path_idx" ON "venues_rels" USING btree ("path");
  CREATE INDEX "venues_rels_media_id_idx" ON "venues_rels" USING btree ("media_id");
  CREATE INDEX "sessions_included_items_order_idx" ON "sessions_included_items" USING btree ("_order");
  CREATE INDEX "sessions_included_items_parent_id_idx" ON "sessions_included_items" USING btree ("_parent_id");
  CREATE INDEX "sessions_loyalty_offers_order_idx" ON "sessions_loyalty_offers" USING btree ("_order");
  CREATE INDEX "sessions_loyalty_offers_parent_id_idx" ON "sessions_loyalty_offers" USING btree ("_parent_id");
  CREATE INDEX "_sessions_v_version_included_items_order_idx" ON "_sessions_v_version_included_items" USING btree ("_order");
  CREATE INDEX "_sessions_v_version_included_items_parent_id_idx" ON "_sessions_v_version_included_items" USING btree ("_parent_id");
  CREATE INDEX "_sessions_v_version_loyalty_offers_order_idx" ON "_sessions_v_version_loyalty_offers" USING btree ("_order");
  CREATE INDEX "_sessions_v_version_loyalty_offers_parent_id_idx" ON "_sessions_v_version_loyalty_offers" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "venues_rels" CASCADE;
  DROP TABLE "sessions_included_items" CASCADE;
  DROP TABLE "sessions_loyalty_offers" CASCADE;
  DROP TABLE "_sessions_v_version_included_items" CASCADE;
  DROP TABLE "_sessions_v_version_loyalty_offers" CASCADE;
  ALTER TABLE "venues" DROP COLUMN "lodging";
  ALTER TABLE "venues" DROP COLUMN "meals";
  ALTER TABLE "venues" DROP COLUMN "grounds";
  ALTER TABLE "programs" DROP COLUMN "notes";
  ALTER TABLE "_programs_v" DROP COLUMN "version_notes";
  ALTER TABLE "sessions" DROP COLUMN "loyalty_enabled";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_loyalty_enabled";`)
}
