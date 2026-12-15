CREATE TABLE `welcome_series` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`portal_plan_id` text,
	`email` text,
	`plan_hash` text,
	`consent_version` text NOT NULL,
	`consent_text` text NOT NULL,
	`started_at` integer NOT NULL,
	`next_at` integer,
	`ended_at` integer,
	`stage` integer DEFAULT 0 NOT NULL,
	`has_courses` integer DEFAULT 0 NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	CONSTRAINT "welcome_receipt" CHECK(length("welcome_series"."consent_version") BETWEEN 1 AND 40 AND length("welcome_series"."consent_text") BETWEEN 20 AND 600),
	CONSTRAINT "welcome_status" CHECK("welcome_series"."has_courses" IN (0,1) AND "welcome_series"."stage" BETWEEN 0 AND 4 AND "welcome_series"."reason" IN ('','unsubscribe','account','plan','completed','expired','delivery')),
	CONSTRAINT "welcome_lifecycle" CHECK(("welcome_series"."ended_at" IS NULL AND "welcome_series"."reason"='' AND "welcome_series"."email" IS NOT NULL AND length("welcome_series"."email") BETWEEN 3 AND 254 AND "welcome_series"."portal_plan_id" IS NOT NULL AND length("welcome_series"."portal_plan_id") BETWEEN 8 AND 120 AND "welcome_series"."plan_hash" IS NOT NULL AND length("welcome_series"."plan_hash")=64 AND "welcome_series"."next_at" IS NOT NULL AND "welcome_series"."next_at">="welcome_series"."started_at") OR ("welcome_series"."ended_at" IS NOT NULL AND "welcome_series"."reason"<>'' AND "welcome_series"."email" IS NULL AND "welcome_series"."portal_plan_id" IS NULL AND "welcome_series"."plan_hash" IS NULL AND "welcome_series"."has_courses"=0 AND "welcome_series"."next_at" IS NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `welcome_one_active` ON `welcome_series` (`user_id`) WHERE "welcome_series"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX `welcome_owner_time` ON `welcome_series` (`user_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `welcome_due` ON `welcome_series` (`next_at`);--> statement-breakpoint
CREATE INDEX `welcome_expiry` ON `welcome_series` (`ended_at`);--> statement-breakpoint
CREATE TABLE `welcome_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`series_id` text NOT NULL,
	`stage` integer NOT NULL,
	FOREIGN KEY (`series_id`) REFERENCES `welcome_series`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "welcome_token" CHECK(length("welcome_tokens"."token_hash")=64 AND "welcome_tokens"."token_hash" NOT GLOB '*[^0-9a-f]*' AND "welcome_tokens"."stage" BETWEEN 0 AND 3)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `welcome_once` ON `welcome_tokens` (`series_id`,`stage`);