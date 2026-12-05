-- Nặng Nhẹ schema. Time is stored as UTC ISO strings; every "day" is a Vietnam (UTC+7) calendar date.
-- A user is identified by the email Cloudflare Access authenticates them with.

CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  consent_at TEXT,
  consent_version TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL
);

-- One active couple per person is enforced here, not in the Worker: `active` goes to 0 on unpair.
CREATE TABLE IF NOT EXISTS couples (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('active', 'unpaired')),
  paired_at TEXT NOT NULL,
  unpaired_at TEXT,
  -- Streak counts only from this day on; set when a user clears all their data.
  reset_on TEXT
);

CREATE TABLE IF NOT EXISTS couple_members (
  couple_id TEXT NOT NULL REFERENCES couples (id),
  user_id TEXT NOT NULL REFERENCES users (email),
  joined_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (couple_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS couple_members_one_active ON couple_members (user_id) WHERE active = 1;
CREATE INDEX IF NOT EXISTS couple_members_couple ON couple_members (couple_id);

CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  from_user_id TEXT NOT NULL REFERENCES users (email),
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'expired', 'cancelled')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  accepted_by_user_id TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS invites_one_pending ON invites (from_user_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  -- Client-generated id for offline logs: retrying a queued log never creates a second event.
  client_id TEXT,
  user_id TEXT NOT NULL REFERENCES users (email),
  couple_id TEXT REFERENCES couples (id),
  type TEXT NOT NULL CHECK (type IN ('stool', 'urine')),
  logged_at TEXT NOT NULL,
  bristol_type INTEGER CHECK (bristol_type BETWEEN 1 AND 7),
  color TEXT,
  urgency INTEGER CHECK (urgency BETWEEN 1 AND 3),
  pain INTEGER CHECK (pain IN (0, 1)),
  note TEXT,
  visibility TEXT NOT NULL DEFAULT 'shared' CHECK (visibility IN ('shared', 'private')),
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  CHECK (bristol_type IS NULL OR type = 'stool')
);
CREATE UNIQUE INDEX IF NOT EXISTS events_client_id ON events (user_id, client_id) WHERE client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS events_user_time ON events (user_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS events_couple_time ON events (couple_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS events_day ON events (couple_id, logged_at);

CREATE TABLE IF NOT EXISTS reactions (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events (id),
  user_id TEXT NOT NULL REFERENCES users (email),
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS reactions_event ON reactions (event_id);
CREATE INDEX IF NOT EXISTS reactions_user_time ON reactions (user_id, created_at);

-- One row per couple per Vietnam day, written at 23:59 or lazily when a past day is read.
CREATE TABLE IF NOT EXISTS streak_snapshots (
  couple_id TEXT NOT NULL REFERENCES couples (id),
  local_date TEXT NOT NULL,
  a_logged INTEGER NOT NULL,
  b_logged INTEGER NOT NULL,
  streak_value INTEGER NOT NULL,
  PRIMARY KEY (couple_id, local_date)
);

CREATE TABLE IF NOT EXISTS settings (
  user_id TEXT PRIMARY KEY REFERENCES users (email),
  remind_enabled INTEGER NOT NULL DEFAULT 1,
  react_enabled INTEGER NOT NULL DEFAULT 1,
  log_enabled INTEGER NOT NULL DEFAULT 1,
  window_start TEXT NOT NULL DEFAULT '08:00',
  window_end TEXT NOT NULL DEFAULT '22:00',
  interval_hours INTEGER NOT NULL DEFAULT 3,
  max_per_day INTEGER NOT NULL DEFAULT 5,
  -- A per-viewer switch: one person can turn the comparison off without changing the other's view.
  recap_compare INTEGER NOT NULL DEFAULT 1
);

-- What was actually pushed, so reminder and reaction caps can be counted and digests merged.
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (email),
  slot TEXT NOT NULL,
  sent_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_user_time ON notifications (user_id, sent_at);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (email),
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user ON push_subscriptions (user_id);

-- Internal analytics (Q28). Never contains a note, a name, an email or an avatar.
CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  name TEXT NOT NULL,
  props TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS analytics_events_name_time ON analytics_events (name, created_at);

-- Q32: export is handled by hand within 7 working days. This table is the request queue.
CREATE TABLE IF NOT EXISTS data_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (email),
  created_at TEXT NOT NULL,
  done_at TEXT
);
CREATE INDEX IF NOT EXISTS data_requests_open ON data_requests (done_at, created_at);

-- A deleted identity stays deleted after its data is purged: signing in again must not resurrect an account.
CREATE TABLE IF NOT EXISTS deleted_identities (
  email TEXT PRIMARY KEY,
  deleted_at TEXT NOT NULL
);
