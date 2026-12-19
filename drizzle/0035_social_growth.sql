-- Private Social Growth Engine tables. Apply on staging before production.
-- Requests never create or alter tables.
CREATE TABLE IF NOT EXISTS `social_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`handle` text NOT NULL,
	`display_name` text NOT NULL,
	`profile_url` text,
	`status` text DEFAULT 'disconnected' NOT NULL,
	`last_published_at` integer,
	`last_synced_at` integer,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "social_accounts_platform" CHECK("social_accounts"."platform" IN ('x','instagram','tiktok','linkedin')),
	CONSTRAINT "social_accounts_status" CHECK("social_accounts"."status" IN ('disconnected','connected','needs_review','error')),
	CONSTRAINT "social_accounts_handle" CHECK(length("social_accounts"."handle") BETWEEN 1 AND 80),
	CONSTRAINT "social_accounts_display" CHECK(length("social_accounts"."display_name") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `social_accounts_platform` ON `social_accounts` (`platform`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `social_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`pillar` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`media_url` text,
	`target_path` text NOT NULL,
	`utm_campaign` text NOT NULL,
	`utm_content` text NOT NULL,
	`tracked_url` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`scheduled_for` text,
	`published_at` integer,
	`external_post_id` text,
	`external_post_url` text,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "social_posts_platform" CHECK("social_posts"."platform" IN ('x','instagram','tiktok','linkedin')),
	CONSTRAINT "social_posts_pillar" CHECK("social_posts"."pillar" IN ('plan_breakdown','transfer_hack','myth_bust','interactive_hook','doctorate_fast_track')),
	CONSTRAINT "social_posts_status" CHECK("social_posts"."status" IN ('draft','scheduled','publishing','published','failed')),
	CONSTRAINT "social_posts_title" CHECK(length("social_posts"."title") BETWEEN 1 AND 120),
	CONSTRAINT "social_posts_body" CHECK(length("social_posts"."body") BETWEEN 1 AND 3000)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `social_posts_queue` ON `social_posts` (`status`,`scheduled_for`,`id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `social_posts_platform` ON `social_posts` (`platform`,`status`,`created_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `social_post_metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`captured_at` integer NOT NULL,
	`impressions` integer DEFAULT 0 NOT NULL,
	`likes` integer DEFAULT 0 NOT NULL,
	`comments` integer DEFAULT 0 NOT NULL,
	`shares` integer DEFAULT 0 NOT NULL,
	`saves` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`source` text NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `social_posts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "social_post_metrics_source" CHECK("social_post_metrics"."source" IN ('api','manual'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `social_post_metrics_post` ON `social_post_metrics` (`post_id`,`captured_at`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `social_utm_events` (
	`id` text PRIMARY KEY NOT NULL,
	`utm_source` text NOT NULL,
	`utm_medium` text NOT NULL,
	`utm_campaign` text NOT NULL,
	`utm_content` text NOT NULL,
	`event_type` text NOT NULL,
	`path` text NOT NULL,
	`session_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "social_utm_events_medium" CHECK("social_utm_events"."utm_medium"='social'),
	CONSTRAINT "social_utm_events_type" CHECK("social_utm_events"."event_type" IN ('visit','plan_view','email_capture','plan_save','signup','course_help_start')),
	CONSTRAINT "social_utm_events_hash" CHECK(length("social_utm_events"."session_hash")=64)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `social_utm_events_funnel` ON `social_utm_events` (`utm_content`,`event_type`,`created_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `social_utm_events_campaign` ON `social_utm_events` (`utm_source`,`utm_campaign`,`event_type`,`created_at`);
