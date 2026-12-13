-- Devices: ONLY push token, platform and timestamps. No names, districts, grades or IPs.
CREATE TABLE IF NOT EXISTS devices (
  token          TEXT PRIMARY KEY,
  platform       TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at     INTEGER NOT NULL,
  last_seen_at   INTEGER NOT NULL,
  last_nudged_at INTEGER,
  next_due_at    INTEGER NOT NULL,
  failures       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS devices_due ON devices (next_due_at);
CREATE INDEX IF NOT EXISTS devices_seen ON devices (last_seen_at);

-- Per-client request counters. `key` is a salted SHA-256 of the client IP, never the IP itself.
CREATE TABLE IF NOT EXISTS rate_limits (
  key    TEXT NOT NULL,
  window INTEGER NOT NULL,
  count  INTEGER NOT NULL,
  PRIMARY KEY (key, window)
);

-- Short-lived values reused across cron runs: APNs provider JWT, FCM access token, hash salt.
CREATE TABLE IF NOT EXISTS cache (
  name       TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
