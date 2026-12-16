CREATE TABLE personal_packing_items (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS personal_packing_items_account ON personal_packing_items(account_id, created_at, id);
