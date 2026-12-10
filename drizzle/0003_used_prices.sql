CREATE TABLE radar_used_prices (day TEXT NOT NULL, unit_id TEXT NOT NULL, product_code TEXT NOT NULL, category TEXT NOT NULL, price REAL NOT NULL CHECK(price > 0), original REAL, checked_at TEXT NOT NULL, product_json TEXT NOT NULL, PRIMARY KEY(day,unit_id));
--> statement-breakpoint
CREATE INDEX radar_used_prices_day_category ON radar_used_prices(day,category);
--> statement-breakpoint
CREATE TABLE radar_used_scan_items (scan_id TEXT NOT NULL, day TEXT NOT NULL, unit_id TEXT NOT NULL, product_code TEXT NOT NULL, category TEXT NOT NULL, price REAL NOT NULL CHECK(price > 0), original REAL, checked_at TEXT NOT NULL, product_json TEXT NOT NULL, PRIMARY KEY(scan_id,unit_id));
--> statement-breakpoint
CREATE INDEX radar_used_scans_day ON radar_used_scan_items(day);
