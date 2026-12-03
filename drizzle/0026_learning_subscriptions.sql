-- D1-0026: Course Help monthly plan. One row per account; Stripe IDs, status and dates only (no card, email or coursework).
CREATE TABLE `learning_subscriptions` (
	`user_id` text PRIMARY KEY NOT NULL,
	`customer_id` text NOT NULL,
	`subscription_id` text NOT NULL,
	`price_id` text NOT NULL,
	`status` text NOT NULL,
	`livemode` integer NOT NULL,
	`current_period_end` integer NOT NULL,
	`access_until` integer NOT NULL,
	`cancel_at_period_end` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "learning_subscriptions_status" CHECK("learning_subscriptions"."status" IN ('incomplete','incomplete_expired','trialing','active','past_due','unpaid','canceled','paused')),
	CONSTRAINT "learning_subscriptions_ids" CHECK("learning_subscriptions"."customer_id" GLOB 'cus_*' AND length("learning_subscriptions"."customer_id") BETWEEN 8 AND 255 AND "learning_subscriptions"."subscription_id" GLOB 'sub_*' AND length("learning_subscriptions"."subscription_id") BETWEEN 8 AND 255 AND "learning_subscriptions"."price_id" GLOB 'price_*' AND length("learning_subscriptions"."price_id") BETWEEN 10 AND 255),
	CONSTRAINT "learning_subscriptions_flags" CHECK("learning_subscriptions"."livemode" IN (0,1) AND "learning_subscriptions"."cancel_at_period_end" IN (0,1)),
	CONSTRAINT "learning_subscriptions_dates" CHECK("learning_subscriptions"."current_period_end">=0 AND "learning_subscriptions"."access_until">=0 AND "learning_subscriptions"."access_until"<="learning_subscriptions"."current_period_end")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `learning_subscriptions_customer` ON `learning_subscriptions` (`customer_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `learning_subscriptions_subscription` ON `learning_subscriptions` (`subscription_id`);--> statement-breakpoint
CREATE INDEX `learning_subscriptions_access` ON `learning_subscriptions` (`livemode`,`status`,`access_until`);