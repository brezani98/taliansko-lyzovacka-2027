CREATE TABLE IF NOT EXISTS shared_content (
  scope TEXT NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  details TEXT NOT NULL DEFAULT '' CHECK (length(details) <= 1200),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL REFERENCES accounts(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (scope, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS shared_content_addition_id ON shared_content(id) WHERE substr(id, 1, 5) <> 'base-';

ALTER TABLE expenses ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
