CREATE TABLE radar_users (email TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','viewer')), status TEXT NOT NULL CHECK(status IN ('invited','active','revoked')), password_hash TEXT, salt TEXT, invite_hash TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE radar_sessions (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES radar_users(email), csrf TEXT NOT NULL, expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX radar_sessions_email ON radar_sessions(email);
--> statement-breakpoint
CREATE TABLE radar_invites (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES radar_users(email), expires_at INTEGER NOT NULL, used_at INTEGER);
--> statement-breakpoint
CREATE TABLE radar_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL);
