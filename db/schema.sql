-- DegreePath community. Schema only; applied by the deployment migration runner.
CREATE TABLE IF NOT EXISTS community_users (
  id TEXT PRIMARY KEY,
  alias TEXT NOT NULL DEFAULT 'Community member' CHECK(length(alias) BETWEEN 2 AND 40),
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','moderator','owner')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS community_posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES community_users(id),
  context TEXT NOT NULL CHECK(length(context) BETWEEN 3 AND 180),
  kind TEXT NOT NULL CHECK(kind IN ('question','plan','template')),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 3 AND 160),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 6000),
  url TEXT,
  plan_json TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS community_posts_feed ON community_posts(deleted_at, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS community_posts_context ON community_posts(context, deleted_at, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS community_posts_kind ON community_posts(kind, deleted_at, created_at DESC, id DESC);
CREATE TABLE IF NOT EXISTS community_reactions (
  post_id TEXT NOT NULL REFERENCES community_posts(id),
  user_id TEXT NOT NULL REFERENCES community_users(id),
  reaction TEXT NOT NULL CHECK(reaction IN ('like','upvote')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(post_id, user_id, reaction)
);
CREATE INDEX IF NOT EXISTS community_reactions_user ON community_reactions(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS community_context_reactions (
  context TEXT NOT NULL CHECK(length(context) BETWEEN 3 AND 180),
  user_id TEXT NOT NULL REFERENCES community_users(id),
  reaction TEXT NOT NULL CHECK(reaction IN ('like','upvote')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(context, user_id, reaction)
);
CREATE TABLE IF NOT EXISTS community_comments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES community_users(id),
  context TEXT NOT NULL CHECK(length(context) BETWEEN 3 AND 180),
  parent_id TEXT REFERENCES community_comments(id),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 3000),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS community_comments_context ON community_comments(context, deleted_at, created_at DESC, id DESC, user_id);
CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES community_users(id),
  target_type TEXT NOT NULL CHECK(target_type IN ('post','comment')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK(length(reason) BETWEEN 3 AND 1000),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','dismissed')),
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER,
  reviewed_by TEXT REFERENCES community_users(id),
  UNIQUE(user_id, target_type, target_id)
);
CREATE INDEX IF NOT EXISTS community_reports_queue ON community_reports(status, created_at DESC, id DESC);
CREATE TABLE IF NOT EXISTS community_rate_limits (
  user_id TEXT NOT NULL REFERENCES community_users(id),
  action TEXT NOT NULL CHECK(action IN ('publish','comment','reaction','report','profile','moderation','credit_post')),
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL CHECK(count > 0),
  PRIMARY KEY(user_id, action)
);
CREATE TABLE IF NOT EXISTS community_evidence (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES community_users(id),
  target_kind TEXT NOT NULL,
  target_key TEXT NOT NULL,
  program_id TEXT,
  requirement_id TEXT,
  course_id TEXT,
  post_id TEXT REFERENCES community_posts(id),
  catalog_year TEXT NOT NULL CHECK(length(catalog_year) IN (4,6,9)),
  curriculum_fingerprint TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL CHECK(outcome IN ('success','changed','rejected')),
  evaluated_on TEXT NOT NULL CHECK(length(evaluated_on) = 10),
  details TEXT NOT NULL CHECK(length(details) BETWEEN 1 AND 1000),
  evidence_url TEXT,
  consent_at INTEGER NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','reviewed','dismissed')),
  review_note TEXT CHECK(review_note IS NULL OR length(review_note) BETWEEN 1 AND 1000),
  reviewed_at INTEGER,
  reviewed_by TEXT REFERENCES community_users(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  UNIQUE(user_id,target_key,catalog_year,curriculum_fingerprint),
  CHECK((target_kind = 'course' AND program_id IS NOT NULL AND requirement_id IS NOT NULL AND course_id IS NOT NULL AND post_id IS NULL AND curriculum_fingerprint = '') OR (target_kind = 'plan' AND program_id IS NULL AND requirement_id IS NULL AND course_id IS NULL AND post_id IS NOT NULL AND length(curriculum_fingerprint) = 64))
);
CREATE INDEX IF NOT EXISTS community_evidence_scope ON community_evidence(target_key,catalog_year,curriculum_fingerprint,deleted_at);
CREATE INDEX IF NOT EXISTS community_evidence_program ON community_evidence(program_id,catalog_year,deleted_at);
CREATE INDEX IF NOT EXISTS community_evidence_queue ON community_evidence(review_status,deleted_at,created_at,id);
CREATE TABLE IF NOT EXISTS community_evidence_flags (
  evidence_id TEXT NOT NULL REFERENCES community_evidence(id),
  user_id TEXT NOT NULL REFERENCES community_users(id),
  reason TEXT NOT NULL CHECK(length(reason) BETWEEN 3 AND 1000),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  PRIMARY KEY(evidence_id,user_id)
);
CREATE INDEX IF NOT EXISTS community_evidence_flags_queue ON community_evidence_flags(resolved_at,evidence_id);
CREATE TABLE IF NOT EXISTS credit_post_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES community_users(id),
  school_id TEXT NOT NULL CHECK(length(school_id) BETWEEN 1 AND 80 AND school_id NOT GLOB '*[^a-z0-9-]*'),
  course_key TEXT NOT NULL CHECK(length(course_key) BETWEEN 3 AND 122),
  outcome TEXT NOT NULL CHECK(outcome IN ('posted','not_posted','partial')),
  term_season TEXT NOT NULL CHECK(term_season IN ('fall','spring','summer','other')),
  term_year INTEGER NOT NULL CHECK(term_year BETWEEN 1990 AND 2100),
  term_other TEXT CHECK(term_other IS NULL OR length(term_other) BETWEEN 1 AND 40),
  note TEXT CHECK(note IS NULL OR length(note) BETWEEN 1 AND 280),
  review_status TEXT NOT NULL DEFAULT 'visible' CHECK(review_status IN ('visible','hidden')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  UNIQUE(user_id, school_id, course_key)
);
CREATE INDEX IF NOT EXISTS credit_post_reports_scope ON credit_post_reports(school_id, course_key, deleted_at, review_status);
CREATE INDEX IF NOT EXISTS credit_post_reports_course ON credit_post_reports(course_key, deleted_at, review_status);
CREATE INDEX IF NOT EXISTS credit_post_reports_queue ON credit_post_reports(review_status, deleted_at, updated_at, id);
CREATE TABLE IF NOT EXISTS credit_post_report_flags (
  report_id TEXT NOT NULL REFERENCES credit_post_reports(id),
  user_id TEXT NOT NULL REFERENCES community_users(id),
  reason TEXT NOT NULL CHECK(length(reason) BETWEEN 3 AND 1000),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  PRIMARY KEY(report_id, user_id)
);
CREATE INDEX IF NOT EXISTS credit_post_report_flags_queue ON credit_post_report_flags(resolved_at, report_id);
CREATE TABLE IF NOT EXISTS social_accounts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK(platform IN ('x','instagram','tiktok','linkedin')),
  handle TEXT NOT NULL CHECK(length(handle) BETWEEN 1 AND 80),
  display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 120),
  profile_url TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected' CHECK(status IN ('disconnected','connected','needs_review','error')),
  last_published_at INTEGER,
  last_synced_at INTEGER,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS social_accounts_platform ON social_accounts(platform);
CREATE TABLE IF NOT EXISTS social_posts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK(platform IN ('x','instagram','tiktok','linkedin')),
  pillar TEXT NOT NULL CHECK(pillar IN ('plan_breakdown','transfer_hack','myth_bust','interactive_hook','doctorate_fast_track')),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 3000),
  media_url TEXT,
  target_path TEXT NOT NULL,
  utm_campaign TEXT NOT NULL,
  utm_content TEXT NOT NULL,
  tracked_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','scheduled','publishing','published','failed')),
  scheduled_for TEXT,
  published_at INTEGER,
  external_post_id TEXT,
  external_post_url TEXT,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS social_posts_queue ON social_posts(status, scheduled_for, id);
CREATE INDEX IF NOT EXISTS social_posts_platform ON social_posts(platform, status, created_at);
CREATE TABLE IF NOT EXISTS social_post_metrics (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES social_posts(id),
  captured_at INTEGER NOT NULL,
  impressions INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  saves INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL CHECK(source IN ('api','manual'))
);
CREATE INDEX IF NOT EXISTS social_post_metrics_post ON social_post_metrics(post_id, captured_at);
CREATE TABLE IF NOT EXISTS social_utm_events (
  id TEXT PRIMARY KEY,
  utm_source TEXT NOT NULL,
  utm_medium TEXT NOT NULL CHECK(utm_medium='social'),
  utm_campaign TEXT NOT NULL,
  utm_content TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('visit','plan_view','email_capture','plan_save','signup','course_help_start')),
  path TEXT NOT NULL,
  session_hash TEXT NOT NULL CHECK(length(session_hash)=64),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS social_utm_events_funnel ON social_utm_events(utm_content, event_type, created_at);
CREATE INDEX IF NOT EXISTS social_utm_events_campaign ON social_utm_events(utm_source, utm_campaign, event_type, created_at);
CREATE TABLE IF NOT EXISTS school_community_votes (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL CHECK(length(school_id) BETWEEN 1 AND 80 AND school_id NOT GLOB '*[^a-z0-9-]*'),
  voter_hash TEXT NOT NULL CHECK(length(voter_hash)=64 AND voter_hash NOT GLOB '*[^0-9a-f]*'),
  vote TEXT NOT NULL CHECK(vote IN ('up','down')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(voter_hash, school_id)
);
CREATE INDEX IF NOT EXISTS school_community_votes_school ON school_community_votes(school_id, vote);
CREATE TABLE IF NOT EXISTS school_vote_rate_limits (
  voter_hash TEXT PRIMARY KEY CHECK(length(voter_hash)=64 AND voter_hash NOT GLOB '*[^0-9a-f]*'),
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL CHECK(count > 0)
);
CREATE TABLE IF NOT EXISTS plan_email_followups (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 8 AND 80),
  email TEXT NOT NULL CHECK(length(email) BETWEEN 3 AND 254),
  plan_slug TEXT NOT NULL CHECK(length(plan_slug) BETWEEN 1 AND 128 AND plan_slug NOT GLOB '*[^a-z0-9-]*'),
  school_slug TEXT NOT NULL CHECK(length(school_slug) BETWEEN 1 AND 80 AND school_slug NOT GLOB '*[^a-z0-9-]*'),
  step TEXT NOT NULL CHECK(step IN ('day3','day7')),
  scheduled_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','sent','skipped','failed','unsubscribed')),
  resend_message_id TEXT NOT NULL DEFAULT '' CHECK(length(resend_message_id)<=200),
  sent_at INTEGER,
  error_message TEXT NOT NULL DEFAULT '' CHECK(length(error_message)<=80),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK(scheduled_at>=created_at AND updated_at>=created_at AND (sent_at IS NULL OR sent_at>=created_at)),
  UNIQUE(email, plan_slug, step)
);
CREATE INDEX IF NOT EXISTS plan_email_followups_due ON plan_email_followups(status, scheduled_at);
CREATE INDEX IF NOT EXISTS plan_email_followups_email ON plan_email_followups(email);
CREATE INDEX IF NOT EXISTS plan_email_followups_request ON plan_email_followups(request_id);
