import { sqliteTable, text, integer, index, primaryKey, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const portalProfiles = sqliteTable('portal_profiles', {
  id:text('id').primaryKey(), alias:text('alias').notNull().default('Student'),
  createdAt:integer('created_at').notNull(), updatedAt:integer('updated_at').notNull()
}, t => [check('portal_profile_alias_length',sql`length(${t.alias}) BETWEEN 2 AND 60`)]);

export const portalPlans = sqliteTable('portal_plans', {
  id:text('id').primaryKey(), userId:text('user_id').notNull().references(()=>portalProfiles.id,{onDelete:'cascade'}),
  title:text('title').notNull(), school:text('school').notNull().default(''), degree:text('degree').notNull().default(''),
  stateJson:text('state_json').notNull(), revision:integer('revision').notNull().default(1),
  createdAt:integer('created_at').notNull(), updatedAt:integer('updated_at').notNull()
}, t => [
  index('portal_plans_owner').on(t.userId,t.updatedAt,t.id),
  check('portal_plan_title_length',sql`length(${t.title}) BETWEEN 1 AND 120`),
  check('portal_plan_school_length',sql`length(${t.school}) <= 120`),
  check('portal_plan_degree_length',sql`length(${t.degree}) <= 200`),
  check('portal_plan_state_limit',sql`length(CAST(${t.stateJson} AS BLOB)) <= 524288 AND json_valid(${t.stateJson})`),
  check('portal_plan_revision_positive',sql`${t.revision} > 0`)
]);

export const portalSavedItems = sqliteTable('portal_saved_items', {
  userId:text('user_id').notNull().references(()=>portalProfiles.id,{onDelete:'cascade'}),
  href:text('href').notNull(), title:text('title').notNull(), note:text('note').notNull().default(''),
  revision:integer('revision').notNull().default(1),
  createdAt:integer('created_at').notNull(), updatedAt:integer('updated_at').notNull()
}, t => [
  primaryKey({columns:[t.userId,t.href]}),
  index('portal_saved_items_owner').on(t.userId,t.updatedAt,t.href),
  check('portal_saved_item_href',sql`length(${t.href}) BETWEEN 1 AND 500 AND (${t.href} GLOB '/high-school/*#?*' OR ${t.href} GLOB '/homeschool/*#?*') AND ${t.href} NOT GLOB '*[^A-Za-z0-9/?#=&_-]*'`),
  check('portal_saved_item_title',sql`length(trim(${t.title})) BETWEEN 1 AND 180 AND instr(${t.title},char(0))=0`),
  check('portal_saved_item_note',sql`length(${t.note}) <= 1500 AND instr(${t.note},char(0))=0`),
  check('portal_saved_item_revision',sql`${t.revision} BETWEEN 1 AND 2147483647`),
  check('portal_saved_item_timestamps',sql`${t.createdAt} >= 0 AND ${t.updatedAt} >= 0`)
]);

export const portalRateLimits = sqliteTable('portal_rate_limits', {
  userId:text('user_id').notNull().references(()=>portalProfiles.id,{onDelete:'cascade'}),
  action:text('action').notNull(), windowStart:integer('window_start').notNull(), count:integer('count').notNull()
}, t => [primaryKey({columns:[t.userId,t.action]}),
  check('portal_rate_action',sql`${t.action} IN ('save','profile','delete')`),
  check('portal_rate_positive',sql`${t.count} > 0`)
]);
