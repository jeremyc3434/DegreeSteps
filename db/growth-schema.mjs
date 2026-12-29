import { sqliteTable, text, integer, primaryKey, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// One counter per public event/day/context/published plan/fixed detail, never a visitor log.
// plan_id holds a plan id from the public plan library index (validated by the Worker) or ''.
// detail holds one fixed value: a provider name for provider_click, open/copy for school_email, submitted for school_inquiry,
// settings/link/one-click for alert_unsubscribed and plan_email_unsubscribed, sent/saved for plan_email_requested
// (both recorded by the server, never accepted from browsers), or ''.
export const growthDailyCounts=sqliteTable('growth_daily_counts',{
  day:text('day').notNull(),event:text('event').notNull(),context:text('context').notNull(),
  planId:text('plan_id').notNull().default(''),detail:text('detail').notNull().default(''),count:integer('count').notNull().default(1)
},t=>[
  primaryKey({columns:[t.day,t.event,t.context,t.planId,t.detail]}),
  check('growth_day_format',sql`length(${t.day})=10 AND ${t.day} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`),
  check('growth_event_enum',sql`${t.event} IN ('landing_view','plan_previewed','course_saved','plan_started','account_plan_saved','first_task_completed','finder_used','guided_started','guided_quiz_started','guided_results','plan_built','credits_worth_used','transfer_page_view','provider_click','school_email','share_link_copied','school_inquiry','plan_review_request','alert_subscribed','alert_unsubscribed','plan_email_requested','plan_email_unsubscribed','assessment_started','assessment_results','assessment_plan_selected','assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened','email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started','save_dismissed','save_failed','entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup','signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action','return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b','membership_checkout_started','membership_paid','clep_diagnostic_completed','clep_practice_attempted','clep_qualifying_ready','pla_packet_exported','editorial_planner_clicked','editorial_courses_clicked')`),
  check('growth_context_enum',sql`${t.context} IN ('home','article','provider','school','degree-plan','workspace','transfer','email','homeschool','membership')`),
  check('growth_homeschool_scope',sql`${t.context}<>'homeschool' OR (${t.event} IN ('landing_view','finder_used','plan_started','plan_built','course_saved') AND ${t.planId}='' AND ${t.detail}='')`),
  check('growth_assessment_scope',sql`${t.event} NOT IN ('assessment_started','assessment_results','assessment_plan_selected','assessment_no_match','assessment_recovered','assessment_unavailable','assessment_exit_form','assessment_exit_results','assessment_courses_opened') OR (${t.context} NOT IN ('email','homeschool') AND ${t.planId}='' AND ${t.detail}='')`),
  check('growth_save_scope',sql`${t.event} NOT IN ('email_link_opened','save_requested','save_signin_returned','worksheet_ready','save_auth_started','save_dismissed','save_failed','entry_day','entry_to_search','search_day','search_to_plan','plan_day','plan_to_signup','signup_day','signup_to_save','saved_day','save_next_clicked','save_to_course','save_to_action','return_7d','return_30d','fast_plan','trial_next_a','trial_next_b','trial_action_a','trial_action_b') OR (${t.context}='workspace' AND ${t.planId}='' AND ${t.detail}='')`),
  check('growth_editorial_scope',sql`${t.event} NOT IN ('editorial_planner_clicked','editorial_courses_clicked') OR (${t.context}='article' AND ${t.planId}='' AND ${t.detail}='')`),
  check('growth_plan_scope',sql`${t.planId}='' OR (length(${t.planId}) BETWEEN 1 AND 128 AND ${t.planId} NOT GLOB '*[^a-z0-9-]*')`),
  check('growth_detail_enum',sql`${t.detail} IN ('','Sophia','Study.com','StraighterLine','Saylor','CLEP','DSST','Christian Leaders Institute','other','open','copy','submitted','settings','link','one-click','sent','saved')`),
  check('growth_count_bounds',sql`${t.count} BETWEEN 1 AND 1000000`)
]);

