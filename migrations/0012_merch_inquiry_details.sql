CREATE TABLE IF NOT EXISTS inquiry_merch_details (
 inquiry_id TEXT PRIMARY KEY REFERENCES inquiries(id) ON DELETE CASCADE,
 product TEXT NOT NULL CHECK(product IN ('mug','hoodie','tote')),
 art_id TEXT NOT NULL,
 art_category TEXT NOT NULL CHECK(art_category IN ('logo','personaje','episodio','sticker','objeto','frase')),
 episode_id TEXT,
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),
 color TEXT NOT NULL,
 size TEXT NOT NULL,
 scale_pct INTEGER NOT NULL CHECK(scale_pct BETWEEN 35 AND 100),
 offset_x INTEGER NOT NULL CHECK(offset_x BETWEEN -100 AND 100),
 offset_y INTEGER NOT NULL CHECK(offset_y BETWEEN -100 AND 100),
 composition_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(composition_json))
);
CREATE INDEX IF NOT EXISTS inquiry_merch_details_by_art ON inquiry_merch_details(art_id, product);
CREATE INDEX IF NOT EXISTS inquiry_merch_details_by_episode ON inquiry_merch_details(episode_id);
