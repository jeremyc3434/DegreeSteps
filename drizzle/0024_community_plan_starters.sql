-- Public requirement outlines are separate from academically reviewed templates.
CREATE TABLE IF NOT EXISTS community_plan_starters (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES community_users(id),
 revision INTEGER NOT NULL CHECK(revision>=1),
 snapshot_json TEXT NOT NULL,
 school_id TEXT NOT NULL,
 school_name TEXT NOT NULL,
 program_name TEXT NOT NULL,
 level TEXT NOT NULL,
 modality TEXT NOT NULL,
 catalog_year TEXT NOT NULL,
 credit_system TEXT NOT NULL,
 total_milli INTEGER NOT NULL CHECK(total_milli>0 AND total_milli<=500000),
 outlined_milli INTEGER NOT NULL CHECK(outlined_milli>0 AND outlined_milli<=total_milli+1),
 requirement_count INTEGER NOT NULL CHECK(requirement_count>=1 AND requirement_count<=500),
 choice_count INTEGER NOT NULL CHECK(choice_count>=0 AND choice_count<=500),
 open_choice_count INTEGER NOT NULL CHECK(open_choice_count>=0 AND open_choice_count<=requirement_count),
 parent_json TEXT CHECK(parent_json IS NULL OR json_valid(parent_json)),
 request_id TEXT,
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 change_token TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 hidden_at INTEGER,
 hidden_reason TEXT CHECK(hidden_reason IN ('author','moderation')),
 UNIQUE(user_id,request_id),
 CHECK((hidden_at IS NULL AND hidden_reason IS NULL) OR (hidden_at IS NOT NULL AND hidden_reason IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS community_plan_starters_feed ON community_plan_starters(hidden_at,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS community_plan_starters_school ON community_plan_starters(hidden_at,school_id,modality,catalog_year,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS community_plan_starters_school_name ON community_plan_starters(hidden_at,school_name COLLATE NOCASE,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS community_plan_starters_author ON community_plan_starters(user_id,hidden_at,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS community_plan_starter_revisions (
 starter_id TEXT NOT NULL REFERENCES community_plan_starters(id),
 revision INTEGER NOT NULL CHECK(revision>=1),
 snapshot_json TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 PRIMARY KEY(starter_id,revision)
);
CREATE TABLE IF NOT EXISTS community_plan_starter_reports (
 id TEXT PRIMARY KEY,
 starter_id TEXT NOT NULL REFERENCES community_plan_starters(id),
 user_id TEXT NOT NULL REFERENCES community_users(id),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 3 AND 1000),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','dismissed')),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 reviewed_at INTEGER,
 reviewed_by TEXT REFERENCES community_users(id),
 UNIQUE(starter_id,user_id)
);
CREATE INDEX IF NOT EXISTS community_plan_starter_reports_queue ON community_plan_starter_reports(status,created_at DESC,id DESC);
