-- Every finished run. Those with a name are the leaderboard.
CREATE TABLE runs (
  id TEXT PRIMARY KEY, -- the ticket's
  at INTEGER NOT NULL, -- when it ended, in milliseconds
  season INTEGER NOT NULL,
  build TEXT NOT NULL, -- the module it was ridden on
  seed INTEGER NOT NULL,
  day TEXT, -- the daily mountain it was on
  device TEXT NOT NULL CHECK (device IN ('mobile', 'desktop')),
  secs REAL NOT NULL,
  shown INTEGER NOT NULL, -- the score the page showed. Nothing trusts it
  score INTEGER, -- the score of the replay, for runs that looked like placing
  metres INTEGER,
  how INTEGER,
  marks TEXT NOT NULL DEFAULT '',
  name TEXT,
  hidden INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE INDEX runs_ever ON runs (season, score DESC, at) WHERE name IS NOT NULL AND hidden = 0;
CREATE INDEX runs_day ON runs (season, day, score DESC, at) WHERE name IS NOT NULL AND hidden = 0;

-- What signs the tickets. Each database makes its own.
CREATE TABLE secret (id INTEGER PRIMARY KEY CHECK (id = 1), key TEXT NOT NULL) STRICT;
INSERT INTO secret VALUES (1, lower(hex(randomblob(32))));
