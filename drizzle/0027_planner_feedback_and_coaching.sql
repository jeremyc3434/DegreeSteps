CREATE TABLE `plan_review_bookings` (
	`starts_at` integer PRIMARY KEY NOT NULL,
	`reservation_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`session_id` text
);
--> statement-breakpoint
CREATE TABLE `planner_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`note` text NOT NULL,
	CONSTRAINT "planner_feedback_note_length" CHECK(length("planner_feedback"."note") BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE INDEX `planner_feedback_created` ON `planner_feedback` (`created_at`);