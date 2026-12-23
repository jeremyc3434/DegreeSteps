import { sqliteTable, text, integer, index, primaryKey, unique, check } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const users = sqliteTable('community_users', {
  id: text('id').primaryKey(),
  alias: text('alias').notNull().default('Community member'),
  role: text('role').notNull().default('member'),
  createdAt: integer('created_at').notNull(), updatedAt: integer('updated_at').notNull()
}, t => [check('community_user_alias_length',sql`length(${t.alias}) BETWEEN 2 AND 40`),check('community_user_role',sql`${t.role} IN ('member','moderator','owner')`)]);

export const posts = sqliteTable('community_posts', {
  id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),
  context:text('context').notNull(),kind:text('kind').notNull(),title:text('title').notNull(),body:text('body').notNull(),
  url:text('url'),planJson:text('plan_json'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),deletedAt:integer('deleted_at')
},t=>[index('community_posts_feed').on(t.deletedAt,t.createdAt,t.id),index('community_posts_context').on(t.context,t.deletedAt,t.createdAt,t.id),index('community_posts_kind').on(t.kind,t.deletedAt,t.createdAt,t.id),index('community_posts_author').on(t.userId,t.deletedAt,t.createdAt,t.id),check('community_post_context_length',sql`length(${t.context}) BETWEEN 3 AND 180`),check('community_post_kind',sql`${t.kind} IN ('question','plan','template')`),check('community_post_title_length',sql`length(${t.title}) BETWEEN 3 AND 160`),check('community_post_body_length',sql`length(${t.body}) BETWEEN 1 AND 6000`)]);

export const reactions = sqliteTable('community_reactions', {
  postId:text('post_id').notNull().references(()=>posts.id),userId:text('user_id').notNull().references(()=>users.id),reaction:text('reaction').notNull(),createdAt:integer('created_at').notNull()
},t=>[primaryKey({columns:[t.postId,t.userId,t.reaction]}),index('community_reactions_user').on(t.userId,t.createdAt),check('community_reaction_kind',sql`${t.reaction} IN ('like','upvote')`)]);

export const contextReactions = sqliteTable('community_context_reactions', {
  context:text('context').notNull(),userId:text('user_id').notNull().references(()=>users.id),reaction:text('reaction').notNull(),createdAt:integer('created_at').notNull()
},t=>[primaryKey({columns:[t.context,t.userId,t.reaction]}),check('community_context_reaction_context_length',sql`length(${t.context}) BETWEEN 3 AND 180`),check('community_context_reaction_kind',sql`${t.reaction} IN ('like','upvote')`)]);

export const comments = sqliteTable('community_comments', {
  id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),context:text('context').notNull(),parentId:text('parent_id').references(()=>comments.id),body:text('body').notNull(),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),deletedAt:integer('deleted_at')
},t=>[index('community_comments_context').on(t.context,t.deletedAt,t.createdAt,t.id,t.userId),check('community_comment_context_length',sql`length(${t.context}) BETWEEN 3 AND 180`),check('community_comment_body_length',sql`length(${t.body}) BETWEEN 1 AND 3000`)]);

export const reports = sqliteTable('community_reports', {
  id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),targetType:text('target_type').notNull(),targetId:text('target_id').notNull(),reason:text('reason').notNull(),status:text('status').notNull().default('open'),createdAt:integer('created_at').notNull(),reviewedAt:integer('reviewed_at'),reviewedBy:text('reviewed_by').references(()=>users.id)
},t=>[unique('community_reports_user_target').on(t.userId,t.targetType,t.targetId),index('community_reports_queue').on(t.status,t.createdAt,t.id),check('community_report_target_type',sql`${t.targetType} IN ('post','comment')`),check('community_report_reason_length',sql`length(${t.reason}) BETWEEN 3 AND 1000`),check('community_report_status',sql`${t.status} IN ('open','reviewed','dismissed')`)]);

export const rateLimits = sqliteTable('community_rate_limits', {
  userId:text('user_id').notNull().references(()=>users.id),action:text('action').notNull(),windowStart:integer('window_start').notNull(),count:integer('count').notNull()
},t=>[primaryKey({columns:[t.userId,t.action]}),check('community_rate_action',sql`${t.action} IN ('publish','comment','reaction','report','profile','moderation','credit_post')`),check('community_rate_positive',sql`${t.count}>0`)]);

export const evidence = sqliteTable('community_evidence', {
  id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),
  targetKind:text('target_kind').notNull(),targetKey:text('target_key').notNull(),
  programId:text('program_id'),requirementId:text('requirement_id'),courseId:text('course_id'),postId:text('post_id').references(()=>posts.id),
  catalogYear:text('catalog_year').notNull(),curriculumFingerprint:text('curriculum_fingerprint').notNull().default(''),
  outcome:text('outcome').notNull(),evaluatedOn:text('evaluated_on').notNull(),details:text('details').notNull(),evidenceUrl:text('evidence_url'),
  consentAt:integer('consent_at').notNull(),reviewStatus:text('review_status').notNull().default('pending'),
  reviewNote:text('review_note'),reviewedAt:integer('reviewed_at'),reviewedBy:text('reviewed_by').references(()=>users.id),
  createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),deletedAt:integer('deleted_at')
},t=>[
  unique('community_evidence_user_scope').on(t.userId,t.targetKey,t.catalogYear,t.curriculumFingerprint),
  index('community_evidence_scope').on(t.targetKey,t.catalogYear,t.curriculumFingerprint,t.deletedAt),
  index('community_evidence_program').on(t.programId,t.catalogYear,t.deletedAt),
  index('community_evidence_queue').on(t.reviewStatus,t.deletedAt,t.createdAt,t.id),
  check('community_evidence_target',sql`(${t.targetKind} = 'course' AND ${t.programId} IS NOT NULL AND ${t.requirementId} IS NOT NULL AND ${t.courseId} IS NOT NULL AND ${t.postId} IS NULL AND ${t.curriculumFingerprint} = '') OR (${t.targetKind} = 'plan' AND ${t.programId} IS NULL AND ${t.requirementId} IS NULL AND ${t.courseId} IS NULL AND ${t.postId} IS NOT NULL AND length(${t.curriculumFingerprint}) = 64)`),
  check('community_evidence_outcome',sql`${t.outcome} IN ('success','changed','rejected')`),
  check('community_evidence_date_length',sql`length(${t.evaluatedOn}) = 10`),
  check('community_evidence_catalog_length',sql`length(${t.catalogYear}) IN (4,6,9)`),
  check('community_evidence_details_length',sql`length(${t.details}) BETWEEN 1 AND 1000`),
  check('community_evidence_review_status',sql`${t.reviewStatus} IN ('pending','reviewed','dismissed')`),
  check('community_evidence_review_note_length',sql`${t.reviewNote} IS NULL OR length(${t.reviewNote}) BETWEEN 1 AND 1000`)
]);

export const evidenceFlags = sqliteTable('community_evidence_flags', {
  evidenceId:text('evidence_id').notNull().references(()=>evidence.id),userId:text('user_id').notNull().references(()=>users.id),
  reason:text('reason').notNull(),createdAt:integer('created_at').notNull(),resolvedAt:integer('resolved_at')
},t=>[primaryKey({columns:[t.evidenceId,t.userId]}),index('community_evidence_flags_queue').on(t.resolvedAt,t.evidenceId),check('community_evidence_flag_reason_length',sql`length(${t.reason}) BETWEEN 3 AND 1000`)]);

export const creditPostReports = sqliteTable('credit_post_reports', {
  id:text('id').primaryKey(),
  userId:text('user_id').notNull().references(()=>users.id),
  schoolId:text('school_id').notNull(),
  courseKey:text('course_key').notNull(),
  outcome:text('outcome').notNull(),
  termSeason:text('term_season').notNull(),
  termYear:integer('term_year').notNull(),
  termOther:text('term_other'),
  note:text('note'),
  reviewStatus:text('review_status').notNull().default('visible'),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull(),
  deletedAt:integer('deleted_at')
},t=>[
  unique('credit_post_reports_user_scope').on(t.userId,t.schoolId,t.courseKey),
  index('credit_post_reports_scope').on(t.schoolId,t.courseKey,t.deletedAt,t.reviewStatus),
  index('credit_post_reports_course').on(t.courseKey,t.deletedAt,t.reviewStatus),
  index('credit_post_reports_queue').on(t.reviewStatus,t.deletedAt,t.updatedAt,t.id),
  check('credit_post_reports_school',sql`length(${t.schoolId}) BETWEEN 1 AND 80 AND ${t.schoolId} NOT GLOB '*[^a-z0-9-]*'`),
  check('credit_post_reports_course',sql`length(${t.courseKey}) BETWEEN 3 AND 122`),
  check('credit_post_reports_outcome',sql`${t.outcome} IN ('posted','not_posted','partial')`),
  check('credit_post_reports_season',sql`${t.termSeason} IN ('fall','spring','summer','other')`),
  check('credit_post_reports_year',sql`${t.termYear} BETWEEN 1990 AND 2100`),
  check('credit_post_reports_other',sql`${t.termOther} IS NULL OR length(${t.termOther}) BETWEEN 1 AND 40`),
  check('credit_post_reports_note',sql`${t.note} IS NULL OR length(${t.note}) BETWEEN 1 AND 280`),
  check('credit_post_reports_review',sql`${t.reviewStatus} IN ('visible','hidden')`)
]);

export const creditPostReportFlags = sqliteTable('credit_post_report_flags', {
  reportId:text('report_id').notNull().references(()=>creditPostReports.id),
  userId:text('user_id').notNull().references(()=>users.id),
  reason:text('reason').notNull(),
  createdAt:integer('created_at').notNull(),
  resolvedAt:integer('resolved_at')
},t=>[
  primaryKey({columns:[t.reportId,t.userId]}),
  index('credit_post_report_flags_queue').on(t.resolvedAt,t.reportId),
  check('credit_post_report_flag_reason_length',sql`length(${t.reason}) BETWEEN 3 AND 1000`)
]);

export const schoolCommunityVotes = sqliteTable('school_community_votes', {
  id:text('id').primaryKey(),
  schoolId:text('school_id').notNull(),
  voterHash:text('voter_hash').notNull(),
  vote:text('vote').notNull(),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  unique('school_community_votes_voter_school').on(t.voterHash,t.schoolId),
  index('school_community_votes_school').on(t.schoolId,t.vote),
  check('school_community_votes_school',sql`length(${t.schoolId}) BETWEEN 1 AND 80 AND ${t.schoolId} NOT GLOB '*[^a-z0-9-]*'`),
  check('school_community_votes_hash',sql`length(${t.voterHash})=64 AND ${t.voterHash} NOT GLOB '*[^0-9a-f]*'`),
  check('school_community_votes_vote',sql`${t.vote} IN ('up','down')`)
]);

export const schoolVoteRateLimits = sqliteTable('school_vote_rate_limits', {
  voterHash:text('voter_hash').primaryKey(),
  windowStart:integer('window_start').notNull(),
  count:integer('count').notNull()
},t=>[
  check('school_vote_rate_hash',sql`length(${t.voterHash})=64 AND ${t.voterHash} NOT GLOB '*[^0-9a-f]*'`),
  check('school_vote_rate_positive',sql`${t.count}>0`)
]);

export const planStarters=sqliteTable('community_plan_starters',{
 id:text('id').primaryKey(),userId:text('user_id').notNull().references(()=>users.id),revision:integer('revision').notNull(),snapshotJson:text('snapshot_json').notNull(),
 schoolId:text('school_id').notNull(),schoolName:text('school_name').notNull(),programName:text('program_name').notNull(),level:text('level').notNull(),modality:text('modality').notNull(),catalogYear:text('catalog_year').notNull(),creditSystem:text('credit_system').notNull(),
 totalCredits:integer('total_milli').notNull(),outlinedCredits:integer('outlined_milli').notNull(),requirementCount:integer('requirement_count').notNull(),choiceCount:integer('choice_count').notNull(),openChoiceCount:integer('open_choice_count').notNull(),
 parentJson:text('parent_json'),requestId:text('request_id'),requestHash:text('request_hash').notNull(),changeToken:text('change_token').notNull(),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),hiddenAt:integer('hidden_at'),hiddenReason:text('hidden_reason')
},t=>[unique('community_plan_starter_request').on(t.userId,t.requestId),index('community_plan_starters_feed').on(t.hiddenAt,t.createdAt,t.id),index('community_plan_starters_school').on(t.hiddenAt,t.schoolId,t.modality,t.catalogYear,t.createdAt,t.id),index('community_plan_starters_school_name').on(t.hiddenAt,sql`${t.schoolName} COLLATE NOCASE`,t.createdAt,t.id),index('community_plan_starters_author').on(t.userId,t.hiddenAt,t.createdAt,t.id),check('community_plan_starter_revision',sql`${t.revision}>=1`),check('community_plan_starter_total',sql`${t.totalCredits}>0 AND ${t.totalCredits}<=500000`),check('community_plan_starter_outlined',sql`${t.outlinedCredits}>0 AND ${t.outlinedCredits}<=${t.totalCredits}+1`),check('community_plan_starter_requirements',sql`${t.requirementCount}>=1 AND ${t.requirementCount}<=500`),check('community_plan_starter_choices',sql`${t.choiceCount}>=0 AND ${t.choiceCount}<=500`),check('community_plan_starter_open_choices',sql`${t.openChoiceCount}>=0 AND ${t.openChoiceCount}<=${t.requirementCount}`),check('community_plan_starter_parent',sql`${t.parentJson} IS NULL OR json_valid(${t.parentJson})`),check('community_plan_starter_request_hash',sql`length(${t.requestHash})=64`),check('community_plan_starter_hidden_reason',sql`${t.hiddenReason} IN ('author','moderation')`),check('community_plan_starter_visibility',sql`(${t.hiddenAt} IS NULL AND ${t.hiddenReason} IS NULL) OR (${t.hiddenAt} IS NOT NULL AND ${t.hiddenReason} IS NOT NULL)`)]);
export const planStarterRevisions=sqliteTable('community_plan_starter_revisions',{
 starterId:text('starter_id').notNull().references(()=>planStarters.id),revision:integer('revision').notNull(),snapshotJson:text('snapshot_json').notNull(),createdAt:integer('created_at').notNull()
},t=>[primaryKey({columns:[t.starterId,t.revision]}),check('community_plan_starter_revision_number',sql`${t.revision}>=1`)]);
export const planStarterReports=sqliteTable('community_plan_starter_reports',{
 id:text('id').primaryKey(),starterId:text('starter_id').notNull().references(()=>planStarters.id),userId:text('user_id').notNull().references(()=>users.id),reason:text('reason').notNull(),status:text('status').notNull().default('open'),createdAt:integer('created_at').notNull(),updatedAt:integer('updated_at').notNull(),reviewedAt:integer('reviewed_at'),reviewedBy:text('reviewed_by').references(()=>users.id)
},t=>[unique('community_plan_starter_report_user').on(t.starterId,t.userId),index('community_plan_starter_reports_queue').on(t.status,t.createdAt,t.id),check('community_plan_starter_report_reason',sql`length(${t.reason}) BETWEEN 3 AND 1000`),check('community_plan_starter_report_status',sql`${t.status} IN ('open','reviewed','dismissed')`)]);

export * from '../server/portal-schema.mjs';
export * from '../server/curriculum-schema.mjs';

export * from './college-schema.mjs';
export * from './research-schema.mjs';
export * from './ai-connections-schema.mjs';
export * from './research-progress-schema.mjs';
export * from './transcript-import-schema.mjs';
export * from './research-jobs-schema.mjs';
export * from './academic-coverage-schema.mjs';
export * from './growth-schema.mjs';
export * from './coach-schema.mjs';
export * from './leads-schema.mjs';
export * from './plan-email-schema.mjs';
export * from './plan-email-followup-schema.mjs';
export * from './alerts-schema.mjs';
export * from './owner-console-schema.mjs';
export {ownerContentRecords,ownerContentVersions} from './owner-content-schema.mjs';
export * from './owner-work-schema.mjs';
export * from './owner-search-schema.mjs';
export * from './learning-billing-schema.mjs';
export * from './learning-reminders-schema.mjs';
export * from './learning-subscriptions-schema.mjs';
export * from './membership-schema.mjs';
export * from './welcome-schema.mjs';
export * from './social-schema.mjs';
