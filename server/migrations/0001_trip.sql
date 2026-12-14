CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 32),
  token_hash TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS packing (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  PRIMARY KEY (account_id, item)
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  cents INTEGER NOT NULL CHECK (cents BETWEEN 1 AND 10000000),
  payer TEXT NOT NULL CHECK (length(payer) BETWEEN 1 AND 40),
  state TEXT NOT NULL CHECK (state IN ('planned', 'paid')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS expenses_created ON expenses(created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS signup_limits (
  client TEXT NOT NULL,
  window INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  PRIMARY KEY (client, window)
);

CREATE INDEX IF NOT EXISTS signup_limits_window ON signup_limits(window);
