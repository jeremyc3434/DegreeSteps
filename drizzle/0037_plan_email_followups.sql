-- Day-3 and day-7 follow-ups for newly captured plan-email leads. Apply on staging before production.
-- Requests never create or alter tables. Existing plan_email_requests rows are left unchanged and are not backfilled.
CREATE TABLE IF NOT EXISTS `plan_email_followups` (
	`id` text PRIMARY KEY NOT NULL,
	`request_id` text NOT NULL,
	`email` text NOT NULL,
	`plan_slug` text NOT NULL,
	`school_slug` text NOT NULL,
	`step` text NOT NULL,
	`scheduled_at` integer NOT NULL,
	`status` text NOT NULL,
	`resend_message_id` text DEFAULT '' NOT NULL,
	`sent_at` integer,
	`error_message` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "plan_email_followup_email" CHECK(length("plan_email_followups"."email") BETWEEN 3 AND 254),
	CONSTRAINT "plan_email_followup_request" CHECK(length("plan_email_followups"."request_id") BETWEEN 8 AND 80),
	CONSTRAINT "plan_email_followup_plan" CHECK(length("plan_email_followups"."plan_slug") BETWEEN 1 AND 128 AND "plan_email_followups"."plan_slug" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "plan_email_followup_school" CHECK(length("plan_email_followups"."school_slug") BETWEEN 1 AND 80 AND "plan_email_followups"."school_slug" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "plan_email_followup_step" CHECK("plan_email_followups"."step" IN ('day3','day7')),
	CONSTRAINT "plan_email_followup_status" CHECK("plan_email_followups"."status" IN ('pending','sent','skipped','failed','unsubscribed')),
	CONSTRAINT "plan_email_followup_ids" CHECK(length("plan_email_followups"."resend_message_id")<=200 AND length("plan_email_followups"."error_message")<=80),
	CONSTRAINT "plan_email_followup_times" CHECK("plan_email_followups"."scheduled_at">="plan_email_followups"."created_at" AND "plan_email_followups"."updated_at">="plan_email_followups"."created_at" AND ("plan_email_followups"."sent_at" IS NULL OR "plan_email_followups"."sent_at">="plan_email_followups"."created_at"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `plan_email_followups_once` ON `plan_email_followups` (`email`,`plan_slug`,`step`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `plan_email_followups_due` ON `plan_email_followups` (`status`,`scheduled_at`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `plan_email_followups_email` ON `plan_email_followups` (`email`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `plan_email_followups_request` ON `plan_email_followups` (`request_id`);
