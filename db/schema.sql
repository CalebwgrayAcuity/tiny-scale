-- Tiny Scale schema. Safe to run repeatedly: the server applies it on every start-up.

CREATE TABLE IF NOT EXISTS runs (
  id            BIGSERIAL PRIMARY KEY,
  player_name   TEXT        NOT NULL CHECK (char_length(player_name) BETWEEN 1 AND 16),
  score         INTEGER     NOT NULL CHECK (score >= 0),
  wave          INTEGER     NOT NULL CHECK (wave >= 0),
  kills         INTEGER     NOT NULL DEFAULT 0 CHECK (kills >= 0),
  shots         INTEGER     NOT NULL DEFAULT 0 CHECK (shots >= 0),
  hits          INTEGER     NOT NULL DEFAULT 0 CHECK (hits >= 0 AND hits <= shots),
  duration_sec  INTEGER     NOT NULL DEFAULT 0 CHECK (duration_sec >= 0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS runs_score_idx ON runs (score DESC, created_at ASC);

-- Handy view for poking around with psql.
CREATE OR REPLACE VIEW leaderboard AS
SELECT
  id,
  player_name AS name,
  score,
  wave,
  kills,
  CASE WHEN shots > 0 THEN round(100.0 * hits / shots)::int END AS accuracy,
  duration_sec,
  created_at
FROM runs
ORDER BY score DESC, created_at ASC;
