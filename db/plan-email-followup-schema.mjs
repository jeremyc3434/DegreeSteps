import { sqliteTable, text, integer, index, uniqueIndex, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// Day-3 and day-7 follow-ups for newly captured "Email me this plan" degree-plan leads.
// Historical plan_email_requests rows are never backfilled. One row per email + plan + step.
export const planEmailFollowups=sqliteTable('plan_email_followups',{
  id:text('id').primaryKey(),
  requestId:text('request_id').notNull(),
  email:text('email').notNull(),
  planSlug:text('plan_slug').notNull(),
  schoolSlug:text('school_slug').notNull(),
  step:text('step').notNull(),
  scheduledAt:integer('scheduled_at').notNull(),
  status:text('status').notNull(),
  resendMessageId:text('resend_message_id').notNull().default(''),
  sentAt:integer('sent_at'),
  errorMessage:text('error_message').notNull().default(''),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  uniqueIndex('plan_email_followups_once').on(t.email,t.planSlug,t.step),
  index('plan_email_followups_due').on(t.status,t.scheduledAt),
  index('plan_email_followups_email').on(t.email),
  index('plan_email_followups_request').on(t.requestId),
  check('plan_email_followup_email',sql`length(${t.email}) BETWEEN 3 AND 254`),
  check('plan_email_followup_request',sql`length(${t.requestId}) BETWEEN 8 AND 80`),
  check('plan_email_followup_plan',sql`length(${t.planSlug}) BETWEEN 1 AND 128 AND ${t.planSlug} NOT GLOB '*[^a-z0-9-]*'`),
  check('plan_email_followup_school',sql`length(${t.schoolSlug}) BETWEEN 1 AND 80 AND ${t.schoolSlug} NOT GLOB '*[^a-z0-9-]*'`),
  check('plan_email_followup_step',sql`${t.step} IN ('day3','day7')`),
  check('plan_email_followup_status',sql`${t.status} IN ('pending','sent','skipped','failed','unsubscribed')`),
  check('plan_email_followup_ids',sql`length(${t.resendMessageId})<=200 AND length(${t.errorMessage})<=80`),
  check('plan_email_followup_times',sql`${t.scheduledAt}>=${t.createdAt} AND ${t.updatedAt}>=${t.createdAt} AND (${t.sentAt} IS NULL OR ${t.sentAt}>=${t.createdAt})`)
]);
