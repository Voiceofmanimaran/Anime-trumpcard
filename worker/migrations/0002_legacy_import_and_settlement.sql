ALTER TABLE users ADD COLUMN active_match_id TEXT;
ALTER TABLE matches ADD COLUMN settled INTEGER NOT NULL DEFAULT 0 CHECK (settled IN (0, 1));
ALTER TABLE daily_rewards ADD COLUMN claim_token TEXT;

CREATE TABLE IF NOT EXISTS usernames (
  username_lower TEXT PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE REFERENCES users(uid),
  username TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS legacy_imports (
  uid TEXT PRIMARY KEY,
  checked_at TEXT NOT NULL,
  imported_profile INTEGER NOT NULL CHECK (imported_profile IN (0, 1))
);

CREATE INDEX IF NOT EXISTS legacy_imports_checked_at ON legacy_imports(checked_at);
