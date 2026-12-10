CREATE TABLE radar_timed_scan_runs (
  id TEXT PRIMARY KEY NOT NULL,
  day TEXT NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('06:00','21:10')),
  scheduled_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','complete','partial')),
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  finished_at INTEGER,
  lease_token TEXT,
  lease_until INTEGER,
  UNIQUE (day, slot)
);
--> statement-breakpoint
CREATE TABLE radar_timed_scan_jobs (
  run_id TEXT NOT NULL REFERENCES radar_timed_scan_runs(id) ON DELETE CASCADE,
  job_key TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('tgdd','dmx','used')),
  kind TEXT NOT NULL CHECK (kind IN ('catalog','groups','items')),
  category TEXT NOT NULL,
  label TEXT NOT NULL,
  page INTEGER NOT NULL,
  model TEXT NOT NULL DEFAULT '',
  cate_code TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','complete','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  PRIMARY KEY (run_id, job_key)
);
--> statement-breakpoint
CREATE INDEX radar_timed_scan_queue ON radar_timed_scan_jobs(run_id, status, attempts, job_key);
--> statement-breakpoint
CREATE TABLE radar_timed_scan_prices (
  run_id TEXT NOT NULL REFERENCES radar_timed_scan_runs(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('tgdd','dmx','used')),
  item_id TEXT NOT NULL,
  product_code TEXT NOT NULL,
  category TEXT NOT NULL,
  product_group TEXT NOT NULL,
  group_key TEXT NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL CHECK (price > 0),
  original REAL,
  checked_at TEXT NOT NULL,
  url TEXT NOT NULL,
  PRIMARY KEY (run_id, source, item_id)
);
