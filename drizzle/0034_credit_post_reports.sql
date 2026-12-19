-- Lightweight student posting reports. Separate from community_evidence.
-- Apply on staging before production. Requests never create or alter tables.
CREATE TABLE IF NOT EXISTS `credit_post_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`school_id` text NOT NULL,
	`course_key` text NOT NULL,
	`outcome` text NOT NULL,
	`term_season` text NOT NULL,
	`term_year` integer NOT NULL,
	`term_other` text,
	`note` text,
	`review_status` text DEFAULT 'visible' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `community_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "credit_post_reports_school" CHECK(length("credit_post_reports"."school_id") BETWEEN 1 AND 80 AND "credit_post_reports"."school_id" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "credit_post_reports_course" CHECK(length("credit_post_reports"."course_key") BETWEEN 3 AND 122),
	CONSTRAINT "credit_post_reports_outcome" CHECK("credit_post_reports"."outcome" IN ('posted','not_posted','partial')),
	CONSTRAINT "credit_post_reports_season" CHECK("credit_post_reports"."term_season" IN ('fall','spring','summer','other')),
	CONSTRAINT "credit_post_reports_year" CHECK("credit_post_reports"."term_year" BETWEEN 1990 AND 2100),
	CONSTRAINT "credit_post_reports_other" CHECK("credit_post_reports"."term_other" IS NULL OR length("credit_post_reports"."term_other") BETWEEN 1 AND 40),
	CONSTRAINT "credit_post_reports_note" CHECK("credit_post_reports"."note" IS NULL OR length("credit_post_reports"."note") BETWEEN 1 AND 280),
	CONSTRAINT "credit_post_reports_review" CHECK("credit_post_reports"."review_status" IN ('visible','hidden'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `credit_post_reports_scope` ON `credit_post_reports` (`school_id`,`course_key`,`deleted_at`,`review_status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `credit_post_reports_course` ON `credit_post_reports` (`course_key`,`deleted_at`,`review_status`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `credit_post_reports_queue` ON `credit_post_reports` (`review_status`,`deleted_at`,`updated_at`,`id`);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `credit_post_reports_user_scope` ON `credit_post_reports` (`user_id`,`school_id`,`course_key`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `credit_post_report_flags` (
	`report_id` text NOT NULL,
	`user_id` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	`resolved_at` integer,
	PRIMARY KEY(`report_id`, `user_id`),
	FOREIGN KEY (`report_id`) REFERENCES `credit_post_reports`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `community_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "credit_post_report_flag_reason_length" CHECK(length("credit_post_report_flags"."reason") BETWEEN 3 AND 1000)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `credit_post_report_flags_queue` ON `credit_post_report_flags` (`resolved_at`,`report_id`);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;
--> statement-breakpoint
CREATE TABLE `__new_community_rate_limits` (
	`user_id` text NOT NULL,
	`action` text NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer NOT NULL,
	PRIMARY KEY(`user_id`, `action`),
	FOREIGN KEY (`user_id`) REFERENCES `community_users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "community_rate_action" CHECK("__new_community_rate_limits"."action" IN ('publish','comment','reaction','report','profile','moderation','credit_post')),
	CONSTRAINT "community_rate_positive" CHECK("__new_community_rate_limits"."count">0)
);
--> statement-breakpoint
INSERT INTO `__new_community_rate_limits`("user_id", "action", "window_start", "count") SELECT "user_id", "action", "window_start", "count" FROM `community_rate_limits`;
--> statement-breakpoint
DROP TABLE `community_rate_limits`;
--> statement-breakpoint
ALTER TABLE `__new_community_rate_limits` RENAME TO `community_rate_limits`;
--> statement-breakpoint
PRAGMA foreign_keys=ON;
