-- Mathachoo aggregate statistics schema v2 (fresh database only).
-- Daily aggregate counters only: no raw submissions, sessions,
-- streams, offsets, timestamps, IPs, headers, or identifiers.
-- CHECK constraints and triggers are a second line of defence below
-- the Worker, which validates exact tuple shapes before merging.
CREATE TABLE IF NOT EXISTS counters (
  day TEXT NOT NULL CHECK (
    length(day) = 10 AND day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  schema INTEGER NOT NULL CHECK (schema = 1),
  release_key TEXT NOT NULL CHECK (
    release_key = 'unattributed'
    OR (length(release_key) = 40 AND release_key NOT GLOB '*[^0-9a-f]*')),
  metric_type TEXT NOT NULL CHECK (
    metric_type IN ('event', 'pair', 'triple', 'pair_time')),
  canonical_key TEXT NOT NULL CHECK (
    length(canonical_key) BETWEEN 1 AND 160
    AND canonical_key NOT GLOB '*[^a-z0-9._|-]*'
    AND canonical_key LIKE metric_type || '|%'),
  value INTEGER NOT NULL CHECK (value BETWEEN 0 AND 1000000000),
  PRIMARY KEY (day, schema, release_key, metric_type, canonical_key)
) WITHOUT ROWID;

-- Global accepted-request quota: 60/hour and 1,440/day, enforced by
-- trigger inside the same transaction as the counter merges, so a
-- quota abort rolls back every increment. No identity is recorded;
-- rows are kept only 48 hours for the daily cap.
CREATE TABLE IF NOT EXISTS quota (
  day TEXT NOT NULL CHECK (
    length(day) = 10 AND day GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  hour INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
  requests INTEGER NOT NULL CHECK (requests BETWEEN 0 AND 60),
  PRIMARY KEY (day, hour)
) WITHOUT ROWID;

CREATE TRIGGER IF NOT EXISTS quota_insert_cap
BEFORE INSERT ON quota
WHEN NEW.requests > 60
  OR (SELECT COALESCE(SUM(requests), 0) FROM quota WHERE day = NEW.day)
     + NEW.requests > 1440
BEGIN
  SELECT RAISE(ABORT, 'quota exceeded');
END;

CREATE TRIGGER IF NOT EXISTS quota_update_cap
BEFORE UPDATE ON quota
WHEN NEW.requests > 60
  OR (SELECT COALESCE(SUM(requests), 0) FROM quota WHERE day = NEW.day)
     - OLD.requests + NEW.requests > 1440
BEGIN
  SELECT RAISE(ABORT, 'quota exceeded');
END;

-- No future-dated counters (would evade retention cleanup).
CREATE TRIGGER IF NOT EXISTS counters_day_not_future
BEFORE INSERT ON counters
WHEN NEW.day > date('now', '+1 day') OR date(NEW.day) IS NULL OR date(NEW.day) <> NEW.day
BEGIN
  SELECT RAISE(ABORT, 'invalid counter day');
END;
