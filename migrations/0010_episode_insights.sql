-- Anonymous, aggregate engagement counters, separate from page views.
CREATE TABLE IF NOT EXISTS public_episode_opens_daily (
  day TEXT NOT NULL,
  episode_id TEXT NOT NULL,
  opens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, episode_id)
);
