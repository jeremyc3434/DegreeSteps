import { sqliteTable, text, integer, primaryKey, index, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// "Email me this plan": one row per request from a public page or the plan workspace.
// Stores the address the student typed, the plan they asked for (a public plan id and/or a capped copy of their
// local draft), the exact consent wording shown, and one-way hashes of the reopen and unsubscribe links.
// Rows are deleted at expires_at (365 days, scheduled cleanup in server/plan-email.mjs). Never sold or shared.
export const planEmailRequests=sqliteTable('plan_email_requests',{
  id:text('id').primaryKey(),email:text('email').notNull(),sourcePath:text('source_path').notNull(),
  planId:text('plan_id').notNull().default(''),planTitle:text('plan_title').notNull().default(''),
  planSnapshotJson:text('plan_snapshot_json'),
  reopenTokenHash:text('reopen_token_hash').notNull(),unsubscribeTokenHash:text('unsubscribe_token_hash').notNull(),
  consentVersion:text('consent_version').notNull(),consentText:text('consent_text').notNull(),
  updatesOptIn:integer('updates_opt_in').notNull().default(0),
  sendStatus:text('send_status').notNull(),sendError:text('send_error').notNull().default(''),
  createdAt:integer('created_at').notNull(),unsubscribedAt:integer('unsubscribed_at'),expiresAt:integer('expires_at').notNull()
},t=>[
  index('plan_email_requests_created').on(t.createdAt),
  index('plan_email_requests_expires').on(t.expiresAt),
  index('plan_email_requests_email').on(t.email),
  index('plan_email_requests_reopen').on(t.reopenTokenHash),
  index('plan_email_requests_unsubscribe').on(t.unsubscribeTokenHash),
  check('plan_email_text_lengths',sql`length(${t.email}) BETWEEN 3 AND 254 AND length(${t.sourcePath}) BETWEEN 1 AND 200 AND length(${t.planTitle})<=200 AND length(${t.sendError})<=60`),
  check('plan_email_plan_format',sql`${t.planId}='' OR (length(${t.planId}) BETWEEN 1 AND 128 AND ${t.planId} NOT GLOB '*[^a-z0-9-]*')`),
  check('plan_email_snapshot_size',sql`${t.planSnapshotJson} IS NULL OR length(CAST(${t.planSnapshotJson} AS BLOB)) BETWEEN 2 AND 200000`),
  check('plan_email_token_hashes',sql`length(${t.reopenTokenHash})=64 AND ${t.reopenTokenHash} NOT GLOB '*[^0-9a-f]*' AND length(${t.unsubscribeTokenHash})=64 AND ${t.unsubscribeTokenHash} NOT GLOB '*[^0-9a-f]*'`),
  check('plan_email_consent',sql`length(${t.consentVersion}) BETWEEN 1 AND 40 AND length(${t.consentText}) BETWEEN 20 AND 600`),
  check('plan_email_opt_in',sql`${t.updatesOptIn} IN (0,1)`),
  check('plan_email_send_status',sql`${t.sendStatus} IN ('sent','not_configured','failed')`),
  check('plan_email_times',sql`${t.expiresAt}>${t.createdAt} AND (${t.unsubscribedAt} IS NULL OR ${t.unsubscribedAt}>=${t.createdAt})`)
]);

// Requests per salted one-way hash of (IP + day) or (normalized email + day), never the IP or address itself. Kept two days.
export const planEmailRateLimits=sqliteTable('plan_email_rate_limits',{
  day:text('day').notNull(),keyHash:text('key_hash').notNull(),kind:text('kind').notNull(),count:integer('count').notNull().default(1)
},t=>[
  primaryKey({columns:[t.day,t.keyHash,t.kind]}),
  check('plan_email_rate_day_format',sql`length(${t.day})=10 AND ${t.day} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`),
  check('plan_email_rate_hash_format',sql`length(${t.keyHash})=64 AND ${t.keyHash} NOT GLOB '*[^0-9a-f]*'`),
  check('plan_email_rate_kind',sql`${t.kind} IN ('ip','email')`),
  check('plan_email_rate_count_bounds',sql`${t.count} BETWEEN 0 AND 1000`)
]);
