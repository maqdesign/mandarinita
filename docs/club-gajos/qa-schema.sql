-- QA-only schema proposal: never run in production or place under auto-applied migrations.
-- Requires separate storage and a transactional admission strategy before implementation.
PRAGMA foreign_keys=ON;
CREATE TABLE club_member(
  id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
  provider TEXT NOT NULL CHECK(length(provider) BETWEEN 2 AND 32),
  subject_digest TEXT NOT NULL CHECK(length(subject_digest)=64 AND subject_digest NOT GLOB '*[^0-9a-f]*'),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
  marketing INTEGER NOT NULL DEFAULT 0 CHECK(marketing IN (0,1)),
  created_at INTEGER NOT NULL,
  UNIQUE(provider,subject_digest)
);
CREATE TABLE club_consent(
  id TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES club_member(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK(scope='promotions'),
  choice INTEGER NOT NULL CHECK(choice IN (0,1)),
  version TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX club_consent_member ON club_consent(member_id,at);
CREATE TABLE club_comment(
  id TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES club_member(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 600 AND length(trim(body))>0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  created_at INTEGER NOT NULL,
  moderator_id TEXT,
  moderated_at INTEGER,
  CHECK((status='pending' AND moderator_id IS NULL AND moderated_at IS NULL) OR
         (status IN ('approved','rejected') AND moderator_id IS NOT NULL AND moderated_at IS NOT NULL)),
  UNIQUE(member_id,request_id)
);
CREATE INDEX club_comment_episode_status ON club_comment(episode_id,status);
CREATE INDEX club_comment_member_rate ON club_comment(member_id,created_at);
CREATE TABLE club_event_receipt(
  event_id TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES club_member(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('read','comment')),
  target TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('credited','duplicate','rate-limited')),
  at INTEGER NOT NULL,
  UNIQUE(event_id,member_id,kind,target,status)
);
CREATE TABLE club_reward(
  id TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES club_member(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('read','comment')),
  target TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  event_status TEXT NOT NULL DEFAULT 'credited' CHECK(event_status='credited'),
  points INTEGER NOT NULL CHECK((kind='read' AND points=5) OR (kind='comment' AND points=3)),
  at INTEGER NOT NULL,
  FOREIGN KEY(event_id,member_id,kind,target,event_status) REFERENCES club_event_receipt(event_id,member_id,kind,target,status),
  UNIQUE(member_id,kind,target)
);
CREATE INDEX club_reward_member_rate ON club_reward(member_id,kind,at);
