-- Two anonymous editorial navigation counters. No URLs, identities, new columns, or historical backfill.
-- Rebuild only this aggregate table; copy every historical bucket exactly, failing on an invalid row.
PRAGMA foreign_keys=OFF;
--> statement-breakpoint
CREATE TABLE `__new_growth_daily_counts` (
	`day` text NOT NULL,
	`event` text NOT NULL,
	`context` text NOT NULL,
	`plan_id` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`day`, `event`, `context`, `plan_id`, `detail`),
	CONSTRAINT "growth_day_format" CHECK(length("__new_growth_daily_counts"."day")=10 AND "__new_growth_daily_counts"."day" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "growth_event_enum" CHECK("__new_growth_daily_counts"."event" IN ('landing_view','plan_previewed','course_saved','plan_started','account_plan_saved','first_task_completed','finder_used','guided_started','guided_quiz_started','guided_results','plan_built','credits_worth_used','transfer_page_view','provider_click','school_email','share_link_copied','school_inquiry','plan_review_request','alert_subscribed','alert_unsubscribed','plan_email_requested','plan_email_unsubscribed','assessment_started','assessment_results','assessment_plan_selected','assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened','email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started','save_dismissed','save_failed','entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup','signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action','return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b','membership_checkout_started','membership_paid','clep_diagnostic_completed','clep_practice_attempted','clep_qualifying_ready','pla_packet_exported','editorial_planner_clicked','editorial_courses_clicked')),
	CONSTRAINT "growth_context_enum" CHECK("__new_growth_daily_counts"."context" IN ('home','article','provider','school','degree-plan','workspace','transfer','email','homeschool','membership')),
	CONSTRAINT "growth_homeschool_scope" CHECK("__new_growth_daily_counts"."context"<>'homeschool' OR ("__new_growth_daily_counts"."event" IN ('landing_view','finder_used','plan_started','plan_built','course_saved') AND "__new_growth_daily_counts"."plan_id"='' AND "__new_growth_daily_counts"."detail"='')),
	CONSTRAINT "growth_assessment_scope" CHECK("__new_growth_daily_counts"."event" NOT IN ('assessment_started','assessment_results','assessment_plan_selected','assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened') OR ("__new_growth_daily_counts"."context" NOT IN ('email','homeschool') AND "__new_growth_daily_counts"."plan_id"='' AND "__new_growth_daily_counts"."detail"='')),
	CONSTRAINT "growth_save_scope" CHECK("__new_growth_daily_counts"."event" NOT IN ('email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started','save_dismissed','save_failed','entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup','signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action','return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b') OR ("__new_growth_daily_counts"."context"='workspace' AND "__new_growth_daily_counts"."plan_id"='' AND "__new_growth_daily_counts"."detail"='')),
	CONSTRAINT "growth_editorial_scope" CHECK("__new_growth_daily_counts"."event" NOT IN ('editorial_planner_clicked','editorial_courses_clicked') OR ("__new_growth_daily_counts"."context"='article' AND "__new_growth_daily_counts"."plan_id"='' AND "__new_growth_daily_counts"."detail"='')),
	CONSTRAINT "growth_plan_scope" CHECK("__new_growth_daily_counts"."plan_id"='' OR (length("__new_growth_daily_counts"."plan_id") BETWEEN 1 AND 128 AND "__new_growth_daily_counts"."plan_id" NOT GLOB '*[^a-z0-9-]*')),
	CONSTRAINT "growth_detail_enum" CHECK("__new_growth_daily_counts"."detail" IN ('','Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other','open','copy','submitted','settings','link','one-click','sent','saved')),
	CONSTRAINT "growth_count_bounds" CHECK("__new_growth_daily_counts"."count" BETWEEN 1 AND 1000000)
);
--> statement-breakpoint
INSERT INTO `__new_growth_daily_counts`("day", "event", "context", "plan_id", "detail", "count") SELECT "day", "event", "context", "plan_id", "detail", "count" FROM `growth_daily_counts`;
--> statement-breakpoint
DROP TABLE `growth_daily_counts`;
--> statement-breakpoint
ALTER TABLE `__new_growth_daily_counts` RENAME TO `growth_daily_counts`;
--> statement-breakpoint
PRAGMA foreign_keys=ON;

