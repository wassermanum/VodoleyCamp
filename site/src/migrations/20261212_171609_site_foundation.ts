import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_section" AS ENUM('parents', 'about', 'info');
  CREATE TYPE "public"."enum__pages_v_version_section" AS ENUM('parents', 'about', 'info');
  CREATE TYPE "public"."enum_news_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__news_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_courses_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__courses_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_reviews_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__reviews_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_videos_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__videos_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "sessions_questions" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "question" varchar,
    "answer" varchar
  );

  CREATE TABLE "sessions_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "pages_id" integer
  );

  CREATE TABLE "_sessions_v_version_questions" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "question" varchar,
    "answer" varchar,
    "_uuid" varchar
  );

  CREATE TABLE "_sessions_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "pages_id" integer
  );

  CREATE TABLE "news" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar,
    "slug" varchar,
    "published_at" timestamp(3) with time zone,
    "category" varchar,
    "body" varchar,
    "program_id" integer,
    "url" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_news_status" DEFAULT 'draft'
  );

  CREATE TABLE "_news_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_title" varchar,
    "version_slug" varchar,
    "version_published_at" timestamp(3) with time zone,
    "version_category" varchar,
    "version_body" varchar,
    "version_program_id" integer,
    "version_url" varchar,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__news_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "courses_groups" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "ages" varchar,
    "schedule" varchar,
    "location" varchar
  );

  CREATE TABLE "courses" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar,
    "slug" varchar,
    "sort_order" numeric DEFAULT 0,
    "body" varchar,
    "period" varchar,
    "fee" varchar,
    "url" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_courses_status" DEFAULT 'draft'
  );

  CREATE TABLE "_courses_v_version_groups" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "ages" varchar,
    "schedule" varchar,
    "location" varchar,
    "_uuid" varchar
  );

  CREATE TABLE "_courses_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_title" varchar,
    "version_slug" varchar,
    "version_sort_order" numeric DEFAULT 0,
    "version_body" varchar,
    "version_period" varchar,
    "version_fee" varchar,
    "version_url" varchar,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__courses_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "reviews" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar,
    "body" varchar,
    "signature" varchar,
    "year" numeric,
    "program_id" integer,
    "sort_order" numeric DEFAULT 0,
    "approved" boolean DEFAULT false,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_reviews_status" DEFAULT 'draft'
  );

  CREATE TABLE "_reviews_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_title" varchar,
    "version_body" varchar,
    "version_signature" varchar,
    "version_year" numeric,
    "version_program_id" integer,
    "version_sort_order" numeric DEFAULT 0,
    "version_approved" boolean DEFAULT false,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__reviews_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "videos" (
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar,
    "url" varchar,
    "sort_order" numeric DEFAULT 0,
    "program_id" integer,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "_status" "enum_videos_status" DEFAULT 'draft'
  );

  CREATE TABLE "_videos_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_title" varchar,
    "version_url" varchar,
    "version_sort_order" numeric DEFAULT 0,
    "version_program_id" integer,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "version__status" "enum__videos_v_version_status" DEFAULT 'draft',
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "latest" boolean
  );

  CREATE TABLE "homepage_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "programs_id" integer
  );

  CREATE TABLE "site_settings_contacts" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "label" varchar NOT NULL,
    "phone" varchar,
    "email" varchar
  );

  CREATE TABLE "site_settings_navigation" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "label" varchar NOT NULL,
    "path" varchar NOT NULL,
    "footer_only" boolean
  );

  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DATA TYPE varchar;
  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DEFAULT 'default';
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DATA TYPE varchar;
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DEFAULT 'default';
  ALTER TABLE "venues" ADD COLUMN "cover_id" integer;
  ALTER TABLE "programs" ADD COLUMN "eyebrow" varchar;
  ALTER TABLE "programs" ADD COLUMN "legend_title" varchar;
  ALTER TABLE "_programs_v" ADD COLUMN "version_eyebrow" varchar;
  ALTER TABLE "_programs_v" ADD COLUMN "version_legend_title" varchar;
  ALTER TABLE "sessions" ADD COLUMN "edition" varchar;
  ALTER TABLE "sessions" ADD COLUMN "day_camp" boolean DEFAULT false;
  ALTER TABLE "sessions" ADD COLUMN "venue_title" varchar;
  ALTER TABLE "sessions" ADD COLUMN "venue_locality" varchar;
  ALTER TABLE "sessions" ADD COLUMN "included" varchar;
  ALTER TABLE "sessions" ADD COLUMN "schedule" varchar;
  ALTER TABLE "sessions" ADD COLUMN "preparation" varchar;
  ALTER TABLE "sessions" ADD COLUMN "discounts" varchar;
  ALTER TABLE "sessions" ADD COLUMN "discount_until" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_edition" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_day_camp" boolean DEFAULT false;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_venue_title" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_venue_locality" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_included" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_schedule" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_preparation" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_discounts" varchar;
  ALTER TABLE "_sessions_v" ADD COLUMN "version_discount_until" varchar;
  ALTER TABLE "albums" ADD COLUMN "general" boolean DEFAULT false;
  ALTER TABLE "_albums_v" ADD COLUMN "version_general" boolean DEFAULT false;
  ALTER TABLE "pages" ADD COLUMN "section" "enum_pages_section" DEFAULT 'parents';
  ALTER TABLE "pages" ADD COLUMN "sort_order" numeric DEFAULT 0;
  ALTER TABLE "_pages_v" ADD COLUMN "version_section" "enum__pages_v_version_section" DEFAULT 'parents';
  ALTER TABLE "_pages_v" ADD COLUMN "version_sort_order" numeric DEFAULT 0;
  ALTER TABLE "people" ADD COLUMN "slug" varchar;
  ALTER TABLE "people" ADD COLUMN "listed" boolean DEFAULT true;
  ALTER TABLE "people" ADD COLUMN "sort_order" numeric DEFAULT 0;
  ALTER TABLE "_people_v" ADD COLUMN "version_slug" varchar;
  ALTER TABLE "_people_v" ADD COLUMN "version_listed" boolean DEFAULT true;
  ALTER TABLE "_people_v" ADD COLUMN "version_sort_order" numeric DEFAULT 0;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "news_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "courses_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "reviews_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "videos_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "address" varchar;
  ALTER TABLE "sessions_questions" ADD CONSTRAINT "sessions_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "sessions_rels" ADD CONSTRAINT "sessions_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "sessions_rels" ADD CONSTRAINT "sessions_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_sessions_v_version_questions" ADD CONSTRAINT "_sessions_v_version_questions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_sessions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_sessions_v_rels" ADD CONSTRAINT "_sessions_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_sessions_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_sessions_v_rels" ADD CONSTRAINT "_sessions_v_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "news" ADD CONSTRAINT "news_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_parent_id_news_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."news"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_news_v" ADD CONSTRAINT "_news_v_version_program_id_programs_id_fk" FOREIGN KEY ("version_program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "courses_groups" ADD CONSTRAINT "courses_groups_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v_version_groups" ADD CONSTRAINT "_courses_v_version_groups_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_courses_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_courses_v" ADD CONSTRAINT "_courses_v_parent_id_courses_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "reviews" ADD CONSTRAINT "reviews_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_reviews_v" ADD CONSTRAINT "_reviews_v_parent_id_reviews_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."reviews"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_reviews_v" ADD CONSTRAINT "_reviews_v_version_program_id_programs_id_fk" FOREIGN KEY ("version_program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "videos" ADD CONSTRAINT "videos_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_videos_v" ADD CONSTRAINT "_videos_v_parent_id_videos_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."videos"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_videos_v" ADD CONSTRAINT "_videos_v_version_program_id_programs_id_fk" FOREIGN KEY ("version_program_id") REFERENCES "public"."programs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "homepage_rels" ADD CONSTRAINT "homepage_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."homepage"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "homepage_rels" ADD CONSTRAINT "homepage_rels_programs_fk" FOREIGN KEY ("programs_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_contacts" ADD CONSTRAINT "site_settings_contacts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_navigation" ADD CONSTRAINT "site_settings_navigation_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "sessions_questions_order_idx" ON "sessions_questions" USING btree ("_order");
  CREATE INDEX "sessions_questions_parent_id_idx" ON "sessions_questions" USING btree ("_parent_id");
  CREATE INDEX "sessions_rels_order_idx" ON "sessions_rels" USING btree ("order");
  CREATE INDEX "sessions_rels_parent_idx" ON "sessions_rels" USING btree ("parent_id");
  CREATE INDEX "sessions_rels_path_idx" ON "sessions_rels" USING btree ("path");
  CREATE INDEX "sessions_rels_pages_id_idx" ON "sessions_rels" USING btree ("pages_id");
  CREATE INDEX "_sessions_v_version_questions_order_idx" ON "_sessions_v_version_questions" USING btree ("_order");
  CREATE INDEX "_sessions_v_version_questions_parent_id_idx" ON "_sessions_v_version_questions" USING btree ("_parent_id");
  CREATE INDEX "_sessions_v_rels_order_idx" ON "_sessions_v_rels" USING btree ("order");
  CREATE INDEX "_sessions_v_rels_parent_idx" ON "_sessions_v_rels" USING btree ("parent_id");
  CREATE INDEX "_sessions_v_rels_path_idx" ON "_sessions_v_rels" USING btree ("path");
  CREATE INDEX "_sessions_v_rels_pages_id_idx" ON "_sessions_v_rels" USING btree ("pages_id");
  CREATE UNIQUE INDEX "news_slug_idx" ON "news" USING btree ("slug");
  CREATE INDEX "news_published_at_idx" ON "news" USING btree ("published_at");
  CREATE INDEX "news_program_idx" ON "news" USING btree ("program_id");
  CREATE INDEX "news_updated_at_idx" ON "news" USING btree ("updated_at");
  CREATE INDEX "news_created_at_idx" ON "news" USING btree ("created_at");
  CREATE INDEX "news__status_idx" ON "news" USING btree ("_status");
  CREATE INDEX "_news_v_parent_idx" ON "_news_v" USING btree ("parent_id");
  CREATE INDEX "_news_v_version_version_slug_idx" ON "_news_v" USING btree ("version_slug");
  CREATE INDEX "_news_v_version_version_published_at_idx" ON "_news_v" USING btree ("version_published_at");
  CREATE INDEX "_news_v_version_version_program_idx" ON "_news_v" USING btree ("version_program_id");
  CREATE INDEX "_news_v_version_version_updated_at_idx" ON "_news_v" USING btree ("version_updated_at");
  CREATE INDEX "_news_v_version_version_created_at_idx" ON "_news_v" USING btree ("version_created_at");
  CREATE INDEX "_news_v_version_version__status_idx" ON "_news_v" USING btree ("version__status");
  CREATE INDEX "_news_v_created_at_idx" ON "_news_v" USING btree ("created_at");
  CREATE INDEX "_news_v_updated_at_idx" ON "_news_v" USING btree ("updated_at");
  CREATE INDEX "_news_v_latest_idx" ON "_news_v" USING btree ("latest");
  CREATE INDEX "courses_groups_order_idx" ON "courses_groups" USING btree ("_order");
  CREATE INDEX "courses_groups_parent_id_idx" ON "courses_groups" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "courses_slug_idx" ON "courses" USING btree ("slug");
  CREATE INDEX "courses_updated_at_idx" ON "courses" USING btree ("updated_at");
  CREATE INDEX "courses_created_at_idx" ON "courses" USING btree ("created_at");
  CREATE INDEX "courses__status_idx" ON "courses" USING btree ("_status");
  CREATE INDEX "_courses_v_version_groups_order_idx" ON "_courses_v_version_groups" USING btree ("_order");
  CREATE INDEX "_courses_v_version_groups_parent_id_idx" ON "_courses_v_version_groups" USING btree ("_parent_id");
  CREATE INDEX "_courses_v_parent_idx" ON "_courses_v" USING btree ("parent_id");
  CREATE INDEX "_courses_v_version_version_slug_idx" ON "_courses_v" USING btree ("version_slug");
  CREATE INDEX "_courses_v_version_version_updated_at_idx" ON "_courses_v" USING btree ("version_updated_at");
  CREATE INDEX "_courses_v_version_version_created_at_idx" ON "_courses_v" USING btree ("version_created_at");
  CREATE INDEX "_courses_v_version_version__status_idx" ON "_courses_v" USING btree ("version__status");
  CREATE INDEX "_courses_v_created_at_idx" ON "_courses_v" USING btree ("created_at");
  CREATE INDEX "_courses_v_updated_at_idx" ON "_courses_v" USING btree ("updated_at");
  CREATE INDEX "_courses_v_latest_idx" ON "_courses_v" USING btree ("latest");
  CREATE INDEX "reviews_program_idx" ON "reviews" USING btree ("program_id");
  CREATE INDEX "reviews_updated_at_idx" ON "reviews" USING btree ("updated_at");
  CREATE INDEX "reviews_created_at_idx" ON "reviews" USING btree ("created_at");
  CREATE INDEX "reviews__status_idx" ON "reviews" USING btree ("_status");
  CREATE INDEX "_reviews_v_parent_idx" ON "_reviews_v" USING btree ("parent_id");
  CREATE INDEX "_reviews_v_version_version_program_idx" ON "_reviews_v" USING btree ("version_program_id");
  CREATE INDEX "_reviews_v_version_version_updated_at_idx" ON "_reviews_v" USING btree ("version_updated_at");
  CREATE INDEX "_reviews_v_version_version_created_at_idx" ON "_reviews_v" USING btree ("version_created_at");
  CREATE INDEX "_reviews_v_version_version__status_idx" ON "_reviews_v" USING btree ("version__status");
  CREATE INDEX "_reviews_v_created_at_idx" ON "_reviews_v" USING btree ("created_at");
  CREATE INDEX "_reviews_v_updated_at_idx" ON "_reviews_v" USING btree ("updated_at");
  CREATE INDEX "_reviews_v_latest_idx" ON "_reviews_v" USING btree ("latest");
  CREATE INDEX "videos_program_idx" ON "videos" USING btree ("program_id");
  CREATE INDEX "videos_updated_at_idx" ON "videos" USING btree ("updated_at");
  CREATE INDEX "videos_created_at_idx" ON "videos" USING btree ("created_at");
  CREATE INDEX "videos__status_idx" ON "videos" USING btree ("_status");
  CREATE INDEX "_videos_v_parent_idx" ON "_videos_v" USING btree ("parent_id");
  CREATE INDEX "_videos_v_version_version_program_idx" ON "_videos_v" USING btree ("version_program_id");
  CREATE INDEX "_videos_v_version_version_updated_at_idx" ON "_videos_v" USING btree ("version_updated_at");
  CREATE INDEX "_videos_v_version_version_created_at_idx" ON "_videos_v" USING btree ("version_created_at");
  CREATE INDEX "_videos_v_version_version__status_idx" ON "_videos_v" USING btree ("version__status");
  CREATE INDEX "_videos_v_created_at_idx" ON "_videos_v" USING btree ("created_at");
  CREATE INDEX "_videos_v_updated_at_idx" ON "_videos_v" USING btree ("updated_at");
  CREATE INDEX "_videos_v_latest_idx" ON "_videos_v" USING btree ("latest");
  CREATE INDEX "homepage_rels_order_idx" ON "homepage_rels" USING btree ("order");
  CREATE INDEX "homepage_rels_parent_idx" ON "homepage_rels" USING btree ("parent_id");
  CREATE INDEX "homepage_rels_path_idx" ON "homepage_rels" USING btree ("path");
  CREATE INDEX "homepage_rels_programs_id_idx" ON "homepage_rels" USING btree ("programs_id");
  CREATE INDEX "site_settings_contacts_order_idx" ON "site_settings_contacts" USING btree ("_order");
  CREATE INDEX "site_settings_contacts_parent_id_idx" ON "site_settings_contacts" USING btree ("_parent_id");
  CREATE INDEX "site_settings_navigation_order_idx" ON "site_settings_navigation" USING btree ("_order");
  CREATE INDEX "site_settings_navigation_parent_id_idx" ON "site_settings_navigation" USING btree ("_parent_id");
  ALTER TABLE "venues" ADD CONSTRAINT "venues_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_news_fk" FOREIGN KEY ("news_id") REFERENCES "public"."news"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_courses_fk" FOREIGN KEY ("courses_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_reviews_fk" FOREIGN KEY ("reviews_id") REFERENCES "public"."reviews"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_videos_fk" FOREIGN KEY ("videos_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "venues_cover_idx" ON "venues" USING btree ("cover_id");
  CREATE INDEX "pages_section_idx" ON "pages" USING btree ("section");
  CREATE INDEX "_pages_v_version_version_section_idx" ON "_pages_v" USING btree ("version_section");
  CREATE UNIQUE INDEX "people_slug_idx" ON "people" USING btree ("slug");
  CREATE INDEX "_people_v_version_version_slug_idx" ON "_people_v" USING btree ("version_slug");
  CREATE INDEX "payload_locked_documents_rels_news_id_idx" ON "payload_locked_documents_rels" USING btree ("news_id");
  CREATE INDEX "payload_locked_documents_rels_courses_id_idx" ON "payload_locked_documents_rels" USING btree ("courses_id");
  CREATE INDEX "payload_locked_documents_rels_reviews_id_idx" ON "payload_locked_documents_rels" USING btree ("reviews_id");
  CREATE INDEX "payload_locked_documents_rels_videos_id_idx" ON "payload_locked_documents_rels" USING btree ("videos_id");
  UPDATE sessions s SET venue_title=v.title,venue_locality=v.locality FROM venues v WHERE s.venue_id=v.id;
  UPDATE _sessions_v s SET version_venue_title=v.title,version_venue_locality=v.locality FROM venues v WHERE s.version_venue_id=v.id;
  ALTER TABLE "album_items" DROP CONSTRAINT "album_items_file_id_media_id_fk";
  ALTER TABLE "album_items" ADD CONSTRAINT "album_items_file_id_media_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."media"("id") ON DELETE RESTRICT;
  DROP TYPE "public"."enum_programs_theme_key";
  DROP TYPE "public"."enum__programs_v_version_theme_key";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_programs_theme_key" AS ENUM('default', 'wizard-school', 'cinema');
  CREATE TYPE "public"."enum__programs_v_version_theme_key" AS ENUM('default', 'wizard-school', 'cinema');
  ALTER TABLE "sessions_questions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "sessions_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_sessions_v_version_questions" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_sessions_v_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "news" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_news_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses_groups" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "courses" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v_version_groups" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_courses_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "reviews" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_reviews_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "videos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_videos_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "homepage_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_contacts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_navigation" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "album_items" DROP CONSTRAINT "album_items_file_id_media_id_fk";
  ALTER TABLE "album_items" ADD CONSTRAINT "album_items_file_id_media_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."media"("id") ON DELETE SET NULL;
  DROP TABLE "sessions_questions" CASCADE;
  DROP TABLE "sessions_rels" CASCADE;
  DROP TABLE "_sessions_v_version_questions" CASCADE;
  DROP TABLE "_sessions_v_rels" CASCADE;
  DROP TABLE "news" CASCADE;
  DROP TABLE "_news_v" CASCADE;
  DROP TABLE "courses_groups" CASCADE;
  DROP TABLE "courses" CASCADE;
  DROP TABLE "_courses_v_version_groups" CASCADE;
  DROP TABLE "_courses_v" CASCADE;
  DROP TABLE "reviews" CASCADE;
  DROP TABLE "_reviews_v" CASCADE;
  DROP TABLE "videos" CASCADE;
  DROP TABLE "_videos_v" CASCADE;
  DROP TABLE "homepage_rels" CASCADE;
  DROP TABLE "site_settings_contacts" CASCADE;
  DROP TABLE "site_settings_navigation" CASCADE;
  ALTER TABLE "venues" DROP CONSTRAINT "venues_cover_id_media_id_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_news_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_courses_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_reviews_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_videos_fk";

  DROP INDEX "venues_cover_idx";
  DROP INDEX "pages_section_idx";
  DROP INDEX "_pages_v_version_version_section_idx";
  DROP INDEX "people_slug_idx";
  DROP INDEX "_people_v_version_version_slug_idx";
  DROP INDEX "payload_locked_documents_rels_news_id_idx";
  DROP INDEX "payload_locked_documents_rels_courses_id_idx";
  DROP INDEX "payload_locked_documents_rels_reviews_id_idx";
  DROP INDEX "payload_locked_documents_rels_videos_id_idx";
  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DEFAULT 'default'::"public"."enum_programs_theme_key";
  ALTER TABLE "programs" ALTER COLUMN "theme_key" SET DATA TYPE "public"."enum_programs_theme_key" USING "theme_key"::"public"."enum_programs_theme_key";
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DEFAULT 'default'::"public"."enum__programs_v_version_theme_key";
  ALTER TABLE "_programs_v" ALTER COLUMN "version_theme_key" SET DATA TYPE "public"."enum__programs_v_version_theme_key" USING "version_theme_key"::"public"."enum__programs_v_version_theme_key";
  ALTER TABLE "venues" DROP COLUMN "cover_id";
  ALTER TABLE "programs" DROP COLUMN "eyebrow";
  ALTER TABLE "programs" DROP COLUMN "legend_title";
  ALTER TABLE "_programs_v" DROP COLUMN "version_eyebrow";
  ALTER TABLE "_programs_v" DROP COLUMN "version_legend_title";
  ALTER TABLE "sessions" DROP COLUMN "edition";
  ALTER TABLE "sessions" DROP COLUMN "day_camp";
  ALTER TABLE "sessions" DROP COLUMN "venue_title";
  ALTER TABLE "sessions" DROP COLUMN "venue_locality";
  ALTER TABLE "sessions" DROP COLUMN "included";
  ALTER TABLE "sessions" DROP COLUMN "schedule";
  ALTER TABLE "sessions" DROP COLUMN "preparation";
  ALTER TABLE "sessions" DROP COLUMN "discounts";
  ALTER TABLE "sessions" DROP COLUMN "discount_until";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_edition";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_day_camp";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_venue_title";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_venue_locality";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_included";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_schedule";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_preparation";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_discounts";
  ALTER TABLE "_sessions_v" DROP COLUMN "version_discount_until";
  ALTER TABLE "albums" DROP COLUMN "general";
  ALTER TABLE "_albums_v" DROP COLUMN "version_general";
  ALTER TABLE "pages" DROP COLUMN "section";
  ALTER TABLE "pages" DROP COLUMN "sort_order";
  ALTER TABLE "_pages_v" DROP COLUMN "version_section";
  ALTER TABLE "_pages_v" DROP COLUMN "version_sort_order";
  ALTER TABLE "people" DROP COLUMN "slug";
  ALTER TABLE "people" DROP COLUMN "listed";
  ALTER TABLE "people" DROP COLUMN "sort_order";
  ALTER TABLE "_people_v" DROP COLUMN "version_slug";
  ALTER TABLE "_people_v" DROP COLUMN "version_listed";
  ALTER TABLE "_people_v" DROP COLUMN "version_sort_order";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "news_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "courses_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "reviews_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "videos_id";
  ALTER TABLE "site_settings" DROP COLUMN "address";
  DROP TYPE "public"."enum_pages_section";
  DROP TYPE "public"."enum__pages_v_version_section";
  DROP TYPE "public"."enum_news_status";
  DROP TYPE "public"."enum__news_v_version_status";
  DROP TYPE "public"."enum_courses_status";
  DROP TYPE "public"."enum__courses_v_version_status";
  DROP TYPE "public"."enum_reviews_status";
  DROP TYPE "public"."enum__reviews_v_version_status";
  DROP TYPE "public"."enum_videos_status";
  DROP TYPE "public"."enum__videos_v_version_status";`)
}
