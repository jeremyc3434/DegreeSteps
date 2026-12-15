import {sqliteTable,text,integer,index,uniqueIndex,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';

// Each explicit enrollment has its own receipt and revocation links. Private course
// records never leave the student portal. Contact details are erased on termination.
export const welcomeSeries=sqliteTable('welcome_series',{
 id:text('id').primaryKey(),userId:text('user_id').notNull(),
 portalPlanId:text('portal_plan_id'),email:text('email'),planHash:text('plan_hash'),
 consentVersion:text('consent_version').notNull(),consentText:text('consent_text').notNull(),
 startedAt:integer('started_at').notNull(),nextAt:integer('next_at'),endedAt:integer('ended_at'),
 stage:integer('stage').notNull().default(0),hasCourses:integer('has_courses').notNull().default(0),
 reason:text('reason').notNull().default('')
},t=>[
 uniqueIndex('welcome_one_active').on(t.userId).where(sql`${t.endedAt} IS NULL`),
 index('welcome_owner_time').on(t.userId,t.startedAt),
 index('welcome_due').on(t.nextAt),
 index('welcome_expiry').on(t.endedAt),
 check('welcome_receipt',sql`length(${t.consentVersion}) BETWEEN 1 AND 40 AND length(${t.consentText}) BETWEEN 20 AND 600`),
 check('welcome_status',sql`${t.hasCourses} IN (0,1) AND ${t.stage} BETWEEN 0 AND 4 AND ${t.reason} IN ('','unsubscribe','account','plan','completed','expired','delivery')`),
 check('welcome_lifecycle',sql`(${t.endedAt} IS NULL AND ${t.reason}='' AND ${t.email} IS NOT NULL AND length(${t.email}) BETWEEN 3 AND 254 AND ${t.portalPlanId} IS NOT NULL AND length(${t.portalPlanId}) BETWEEN 8 AND 120 AND ${t.planHash} IS NOT NULL AND length(${t.planHash})=64 AND ${t.nextAt} IS NOT NULL AND ${t.nextAt}>=${t.startedAt}) OR (${t.endedAt} IS NOT NULL AND ${t.reason}<>'' AND ${t.email} IS NULL AND ${t.portalPlanId} IS NULL AND ${t.planHash} IS NULL AND ${t.hasCourses}=0 AND ${t.nextAt} IS NULL)`)
]);

export const welcomeTokens=sqliteTable('welcome_tokens',{
 tokenHash:text('token_hash').primaryKey(),
 seriesId:text('series_id').notNull().references(()=>welcomeSeries.id,{onDelete:'cascade'}),
 stage:integer('stage').notNull()
},t=>[
 uniqueIndex('welcome_once').on(t.seriesId,t.stage),
 check('welcome_token',sql`length(${t.tokenHash})=64 AND ${t.tokenHash} NOT GLOB '*[^0-9a-f]*' AND ${t.stage} BETWEEN 0 AND 3`)
]);
