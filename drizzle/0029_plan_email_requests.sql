CREATE TABLE `plan_email_rate_limits` (
	`day` text NOT NULL,
	`key_hash` text NOT NULL,
	`kind` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`day`, `key_hash`, `kind`),
	CONSTRAINT "plan_email_rate_day_format" CHECK(length("plan_email_rate_limits"."day")=10 AND "plan_email_rate_limits"."day" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "plan_email_rate_hash_format" CHECK(length("plan_email_rate_limits"."key_hash")=64 AND "plan_email_rate_limits"."key_hash" NOT GLOB '*[^0-9a-f]*'),
	CONSTRAINT "plan_email_rate_kind" CHECK("plan_email_rate_limits"."kind" IN ('ip','email')),
	CONSTRAINT "plan_email_rate_count_bounds" CHECK("plan_email_rate_limits"."count" BETWEEN 0 AND 1000)
);
--> statement-breakpoint
CREATE TABLE `plan_email_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`source_path` text NOT NULL,
	`plan_id` text DEFAULT '' NOT NULL,
	`plan_title` text DEFAULT '' NOT NULL,
	`plan_snapshot_json` text,
	`reopen_token_hash` text NOT NULL,
	`unsubscribe_token_hash` text NOT NULL,
	`consent_version` text NOT NULL,
	`consent_text` text NOT NULL,
	`updates_opt_in` integer DEFAULT 0 NOT NULL,
	`send_status` text NOT NULL,
	`send_error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`unsubscribed_at` integer,
	`expires_at` integer NOT NULL,
	CONSTRAINT "plan_email_text_lengths" CHECK(length("plan_email_requests"."email") BETWEEN 3 AND 254 AND length("plan_email_requests"."source_path") BETWEEN 1 AND 200 AND length("plan_email_requests"."plan_title")<=200 AND length("plan_email_requests"."send_error")<=60),
	CONSTRAINT "plan_email_plan_format" CHECK("plan_email_requests"."plan_id"='' OR (length("plan_email_requests"."plan_id") BETWEEN 1 AND 128 AND "plan_email_requests"."plan_id" NOT GLOB '*[^a-z0-9-]*')),
	CONSTRAINT "plan_email_snapshot_size" CHECK("plan_email_requests"."plan_snapshot_json" IS NULL OR length(CAST("plan_email_requests"."plan_snapshot_json" AS BLOB)) BETWEEN 2 AND 200000),
	CONSTRAINT "plan_email_token_hashes" CHECK(length("plan_email_requests"."reopen_token_hash")=64 AND "plan_email_requests"."reopen_token_hash" NOT GLOB '*[^0-9a-f]*' AND length("plan_email_requests"."unsubscribe_token_hash")=64 AND "plan_email_requests"."unsubscribe_token_hash" NOT GLOB '*[^0-9a-f]*'),
	CONSTRAINT "plan_email_consent" CHECK(length("plan_email_requests"."consent_version") BETWEEN 1 AND 40 AND length("plan_email_requests"."consent_text") BETWEEN 20 AND 600),
	CONSTRAINT "plan_email_opt_in" CHECK("plan_email_requests"."updates_opt_in" IN (0,1)),
	CONSTRAINT "plan_email_send_status" CHECK("plan_email_requests"."send_status" IN ('sent','not_configured','failed')),
	CONSTRAINT "plan_email_times" CHECK("plan_email_requests"."expires_at">"plan_email_requests"."created_at" AND ("plan_email_requests"."unsubscribed_at" IS NULL OR "plan_email_requests"."unsubscribed_at">="plan_email_requests"."created_at"))
);
--> statement-breakpoint
CREATE INDEX `plan_email_requests_created` ON `plan_email_requests` (`created_at`);--> statement-breakpoint
CREATE INDEX `plan_email_requests_expires` ON `plan_email_requests` (`expires_at`);--> statement-breakpoint
CREATE INDEX `plan_email_requests_email` ON `plan_email_requests` (`email`);--> statement-breakpoint
CREATE INDEX `plan_email_requests_reopen` ON `plan_email_requests` (`reopen_token_hash`);--> statement-breakpoint
CREATE INDEX `plan_email_requests_unsubscribe` ON `plan_email_requests` (`unsubscribe_token_hash`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_growth_daily_counts` (
	`day` text NOT NULL,
	`event` text NOT NULL,
	`context` text NOT NULL,
	`plan_id` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`day`, `event`, `context`, `plan_id`, `detail`),
	CONSTRAINT "growth_day_format" CHECK(length("__new_growth_daily_counts"."day")=10 AND "__new_growth_daily_counts"."day" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "growth_event_enum" CHECK("__new_growth_daily_counts"."event" IN ('landing_view','plan_previewed','course_saved','plan_started','account_plan_saved','first_task_completed','finder_used','guided_started','guided_quiz_started','guided_results','plan_built','credits_worth_used','transfer_page_view','provider_click','school_email','share_link_copied','school_inquiry','plan_review_request','alert_subscribed','alert_unsubscribed','plan_email_requested','plan_email_unsubscribed')),
	CONSTRAINT "growth_context_enum" CHECK("__new_growth_daily_counts"."context" IN ('home','article','provider','school','degree-plan','workspace','transfer','email','homeschool')),
	CONSTRAINT "growth_homeschool_scope" CHECK("__new_growth_daily_counts"."context"<>'homeschool' OR ("__new_growth_daily_counts"."event" IN ('landing_view','finder_used','plan_started','plan_built','course_saved') AND "__new_growth_daily_counts"."plan_id"='' AND "__new_growth_daily_counts"."detail"='')),
	CONSTRAINT "growth_plan_scope" CHECK("__new_growth_daily_counts"."plan_id"='' OR (length("__new_growth_daily_counts"."plan_id") BETWEEN 1 AND 128 AND "__new_growth_daily_counts"."plan_id" NOT GLOB '*[^a-z0-9-]*')),
	CONSTRAINT "growth_detail_enum" CHECK("__new_growth_daily_counts"."detail" IN ('','Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other','open','copy','submitted','settings','link','one-click','sent','saved')),
	CONSTRAINT "growth_count_bounds" CHECK("__new_growth_daily_counts"."count" BETWEEN 1 AND 1000000)
);
--> statement-breakpoint
INSERT INTO `__new_growth_daily_counts`("day", "event", "context", "plan_id", "detail", "count") SELECT "day", "event", "context", "plan_id", "detail", "count" FROM `growth_daily_counts`;--> statement-breakpoint
DROP TABLE `growth_daily_counts`;--> statement-breakpoint
ALTER TABLE `__new_growth_daily_counts` RENAME TO `growth_daily_counts`;--> statement-breakpoint
PRAGMA foreign_keys=ON;