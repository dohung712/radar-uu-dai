CREATE TABLE radar_access_requests (
  email TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  requested_at INTEGER NOT NULL
);
