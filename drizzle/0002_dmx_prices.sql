CREATE TABLE radar_dmx_prices (day TEXT NOT NULL, code TEXT NOT NULL, sector TEXT NOT NULL, product_group TEXT NOT NULL, brand TEXT NOT NULL, price REAL NOT NULL CHECK(price > 0), checked_at TEXT NOT NULL, product_json TEXT NOT NULL, PRIMARY KEY(day, code));
--> statement-breakpoint
CREATE INDEX radar_dmx_prices_scope ON radar_dmx_prices(day, sector, product_group, brand);
