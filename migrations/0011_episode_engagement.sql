-- Anonymous aggregate reader engagement. Counts are not unique people.
CREATE TABLE IF NOT EXISTS public_episode_engagement_daily (
  day TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  tracked_opens INTEGER NOT NULL DEFAULT 0,
  eligible_opens INTEGER NOT NULL DEFAULT 0,
  finishes INTEGER NOT NULL DEFAULT 0,
  nexts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, episode_id)
);
