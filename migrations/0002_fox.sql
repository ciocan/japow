-- Leave every earlier run on the mountain. A fox run can only place on its own date.
ALTER TABLE runs ADD COLUMN fox INTEGER NOT NULL DEFAULT 0 CHECK (fox IN (0, 1) AND (fox = 0 OR day IS NOT NULL));
CREATE INDEX runs_fox ON runs (season, day, score DESC, at) WHERE fox = 1 AND name IS NOT NULL AND hidden = 0;
