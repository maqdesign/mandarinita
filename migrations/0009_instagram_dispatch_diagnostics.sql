-- Single operational row, with no token, signatures, post data, or response bodies.
CREATE TABLE IF NOT EXISTS instagram_scheduler_dispatch (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  checked_at INTEGER NOT NULL,
  phase TEXT NOT NULL,
  http_status INTEGER
);
