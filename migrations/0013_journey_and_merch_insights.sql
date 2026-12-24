-- Anonymous aggregate counters only. 0012 is reserved for merchandise requests.
CREATE TABLE IF NOT EXISTS public_reader_journey_daily (
 day TEXT NOT NULL, channel TEXT NOT NULL CHECK(channel IN ('instagram','facebook','whatsapp','search','shared','direct','other')),
 stage TEXT NOT NULL CHECK(stage IN ('arrival','open','eligible','finish','next','returned')),
 events INTEGER NOT NULL DEFAULT 0 CHECK(events >= 0),
 PRIMARY KEY(day,channel,stage)
);
CREATE TABLE IF NOT EXISTS public_merch_interest_daily (
 day TEXT NOT NULL, product TEXT NOT NULL CHECK(product IN ('mug','hoodie','tote')),
 art_id TEXT NOT NULL, art_category TEXT NOT NULL CHECK(art_category IN ('logo','personaje','episodio','sticker','objeto','frase')),
 episode_id TEXT, trials INTEGER NOT NULL DEFAULT 0 CHECK(trials >= 0),
 PRIMARY KEY(day,product,art_id)
);
