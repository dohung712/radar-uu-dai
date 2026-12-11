ALTER TABLE radar_access_requests ADD COLUMN phone TEXT;
--> statement-breakpoint
CREATE TABLE radar_contact_profiles (
  email TEXT PRIMARY KEY NOT NULL REFERENCES radar_users(email) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL
);
