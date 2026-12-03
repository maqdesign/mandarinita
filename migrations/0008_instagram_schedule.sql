CREATE TABLE IF NOT EXISTS instagram_schedule_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  request_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  caption TEXT NOT NULL,
  slide_count INTEGER NOT NULL CHECK (slide_count BETWEEN 2 AND 8),
  scheduled_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('scheduled','processing','published','cancelled','failed','uncertain')),
  attempt TEXT,
  message TEXT NOT NULL DEFAULT '',
  media_id TEXT,
  permalink TEXT,
  UNIQUE (owner, request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS instagram_schedule_dedup
  ON instagram_schedule_jobs(digest)
  WHERE status IN ('scheduled','processing','published','uncertain');
CREATE INDEX IF NOT EXISTS instagram_schedule_due ON instagram_schedule_jobs(status, scheduled_at);
CREATE INDEX IF NOT EXISTS instagram_schedule_owner ON instagram_schedule_jobs(owner, scheduled_at);
CREATE TABLE IF NOT EXISTS instagram_scheduler_heartbeat (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  checked_at INTEGER NOT NULL
);
