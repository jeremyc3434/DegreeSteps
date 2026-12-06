CREATE TABLE `portal_saved_items` (
	`user_id` text NOT NULL,
	`href` text NOT NULL,
	`title` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `href`),
	FOREIGN KEY (`user_id`) REFERENCES `portal_profiles`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "portal_saved_item_href" CHECK(length("portal_saved_items"."href") BETWEEN 1 AND 500 AND ("portal_saved_items"."href" GLOB '/high-school/*#?*' OR "portal_saved_items"."href" GLOB '/homeschool/*#?*') AND "portal_saved_items"."href" NOT GLOB '*[^A-Za-z0-9/?#=&_-]*'),
	CONSTRAINT "portal_saved_item_title" CHECK(length(trim("portal_saved_items"."title")) BETWEEN 1 AND 180 AND instr("portal_saved_items"."title",char(0))=0),
	CONSTRAINT "portal_saved_item_note" CHECK(length("portal_saved_items"."note") <= 1500 AND instr("portal_saved_items"."note",char(0))=0),
	CONSTRAINT "portal_saved_item_revision" CHECK("portal_saved_items"."revision" BETWEEN 1 AND 2147483647),
	CONSTRAINT "portal_saved_item_timestamps" CHECK("portal_saved_items"."created_at" >= 0 AND "portal_saved_items"."updated_at" >= 0)
);
--> statement-breakpoint
CREATE INDEX `portal_saved_items_owner` ON `portal_saved_items` (`user_id`,`updated_at`,`href`);