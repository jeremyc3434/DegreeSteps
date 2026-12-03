-- D1-0025: opt-in weekly reminder settings. digest_json holds counts only (no titles or student text).
CREATE TABLE `learning_reminders` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`opt_in` integer DEFAULT 0 NOT NULL,
	`weekday` integer DEFAULT 1 NOT NULL,
	`local_hour` integer DEFAULT 9 NOT NULL,
	`timezone` text NOT NULL,
	`digest_json` text,
	`digest_updated_at` integer,
	`last_sent_week` text,
	`unsubscribe_token_hash` text,
	CONSTRAINT "learning_reminders_opt_in" CHECK("learning_reminders"."opt_in" IN (0,1)),
	CONSTRAINT "learning_reminders_schedule" CHECK("learning_reminders"."weekday" BETWEEN 0 AND 6 AND "learning_reminders"."local_hour" BETWEEN 0 AND 23),
	CONSTRAINT "learning_reminders_timezone" CHECK(length("learning_reminders"."timezone") BETWEEN 1 AND 64),
	CONSTRAINT "learning_reminders_email" CHECK(length("learning_reminders"."email") BETWEEN 3 AND 320),
	CONSTRAINT "learning_reminders_digest" CHECK("learning_reminders"."digest_json" IS NULL OR (json_valid("learning_reminders"."digest_json") AND length("learning_reminders"."digest_json")<=1000)),
	CONSTRAINT "learning_reminders_week" CHECK("learning_reminders"."last_sent_week" IS NULL OR length("learning_reminders"."last_sent_week") BETWEEN 7 AND 10),
	CONSTRAINT "learning_reminders_token" CHECK("learning_reminders"."unsubscribe_token_hash" IS NULL OR length("learning_reminders"."unsubscribe_token_hash")=64)
);
--> statement-breakpoint
CREATE INDEX `learning_reminders_due` ON `learning_reminders` (`opt_in`,`weekday`);--> statement-breakpoint
CREATE UNIQUE INDEX `learning_reminders_unsubscribe` ON `learning_reminders` (`unsubscribe_token_hash`);