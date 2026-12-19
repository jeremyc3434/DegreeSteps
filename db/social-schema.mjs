import {sqliteTable,text,integer,index,unique,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';

export const socialAccounts=sqliteTable('social_accounts',{
  id:text('id').primaryKey(),
  platform:text('platform').notNull(),
  handle:text('handle').notNull(),
  displayName:text('display_name').notNull(),
  profileUrl:text('profile_url'),
  status:text('status').notNull().default('disconnected'),
  lastPublishedAt:integer('last_published_at'),
  lastSyncedAt:integer('last_synced_at'),
  lastError:text('last_error'),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  unique('social_accounts_platform').on(t.platform),
  check('social_accounts_platform',sql`${t.platform} IN ('x','instagram','tiktok','linkedin')`),
  check('social_accounts_status',sql`${t.status} IN ('disconnected','connected','needs_review','error')`),
  check('social_accounts_handle',sql`length(${t.handle}) BETWEEN 1 AND 80`),
  check('social_accounts_display',sql`length(${t.displayName}) BETWEEN 1 AND 120`)
]);

export const socialPosts=sqliteTable('social_posts',{
  id:text('id').primaryKey(),
  platform:text('platform').notNull(),
  pillar:text('pillar').notNull(),
  title:text('title').notNull(),
  body:text('body').notNull(),
  mediaUrl:text('media_url'),
  targetPath:text('target_path').notNull(),
  utmCampaign:text('utm_campaign').notNull(),
  utmContent:text('utm_content').notNull(),
  trackedUrl:text('tracked_url').notNull(),
  status:text('status').notNull().default('draft'),
  scheduledFor:text('scheduled_for'),
  publishedAt:integer('published_at'),
  externalPostId:text('external_post_id'),
  externalPostUrl:text('external_post_url'),
  lastError:text('last_error'),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  index('social_posts_queue').on(t.status,t.scheduledFor,t.id),
  index('social_posts_platform').on(t.platform,t.status,t.createdAt),
  check('social_posts_platform',sql`${t.platform} IN ('x','instagram','tiktok','linkedin')`),
  check('social_posts_pillar',sql`${t.pillar} IN ('plan_breakdown','transfer_hack','myth_bust','interactive_hook','doctorate_fast_track')`),
  check('social_posts_status',sql`${t.status} IN ('draft','scheduled','publishing','published','failed')`),
  check('social_posts_title',sql`length(${t.title}) BETWEEN 1 AND 120`),
  check('social_posts_body',sql`length(${t.body}) BETWEEN 1 AND 3000`)
]);

export const socialPostMetrics=sqliteTable('social_post_metrics',{
  id:text('id').primaryKey(),
  postId:text('post_id').notNull().references(()=>socialPosts.id),
  capturedAt:integer('captured_at').notNull(),
  impressions:integer('impressions').notNull().default(0),
  likes:integer('likes').notNull().default(0),
  comments:integer('comments').notNull().default(0),
  shares:integer('shares').notNull().default(0),
  saves:integer('saves').notNull().default(0),
  clicks:integer('clicks').notNull().default(0),
  source:text('source').notNull()
},t=>[
  index('social_post_metrics_post').on(t.postId,t.capturedAt),
  check('social_post_metrics_source',sql`${t.source} IN ('api','manual')`)
]);

export const socialUtmEvents=sqliteTable('social_utm_events',{
  id:text('id').primaryKey(),
  utmSource:text('utm_source').notNull(),
  utmMedium:text('utm_medium').notNull(),
  utmCampaign:text('utm_campaign').notNull(),
  utmContent:text('utm_content').notNull(),
  eventType:text('event_type').notNull(),
  path:text('path').notNull(),
  sessionHash:text('session_hash').notNull(),
  createdAt:integer('created_at').notNull()
},t=>[
  index('social_utm_events_funnel').on(t.utmContent,t.eventType,t.createdAt),
  index('social_utm_events_campaign').on(t.utmSource,t.utmCampaign,t.eventType,t.createdAt),
  check('social_utm_events_medium',sql`${t.utmMedium}='social'`),
  check('social_utm_events_type',sql`${t.eventType} IN ('visit','plan_view','email_capture','plan_save','signup','course_help_start')`),
  check('social_utm_events_hash',sql`length(${t.sessionHash})=64`)
]);
