-- Anonymous school Recommend / Flag concern votes. Apply on staging before production.
-- Requests never create or alter tables. Existing rows are left unchanged.
CREATE TABLE IF NOT EXISTS `school_community_votes` (
	`id` text PRIMARY KEY NOT NULL,
	`school_id` text NOT NULL,
	`voter_hash` text NOT NULL,
	`vote` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "school_community_votes_school" CHECK(length("school_community_votes"."school_id") BETWEEN 1 AND 80 AND "school_community_votes"."school_id" NOT GLOB '*[^a-z0-9-]*'),
	CONSTRAINT "school_community_votes_hash" CHECK(length("school_community_votes"."voter_hash")=64 AND "school_community_votes"."voter_hash" NOT GLOB '*[^0-9a-f]*'),
	CONSTRAINT "school_community_votes_vote" CHECK("school_community_votes"."vote" IN ('up','down'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `school_community_votes_school` ON `school_community_votes` (`school_id`,`vote`);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `school_community_votes_voter_school` ON `school_community_votes` (`voter_hash`,`school_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `school_vote_rate_limits` (
	`voter_hash` text PRIMARY KEY NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer NOT NULL,
	CONSTRAINT "school_vote_rate_hash" CHECK(length("school_vote_rate_limits"."voter_hash")=64 AND "school_vote_rate_limits"."voter_hash" NOT GLOB '*[^0-9a-f]*'),
	CONSTRAINT "school_vote_rate_positive" CHECK("school_vote_rate_limits"."count">0)
);
