CREATE TABLE shopping_items (
  id TEXT PRIMARY KEY NOT NULL,
  group_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  quantity TEXT NOT NULL CHECK (length(quantity) <= 80),
  cents INTEGER CHECK (cents BETWEEN 0 AND 100000),
  created_at INTEGER NOT NULL
);

CREATE TABLE shopping_removed (
  id TEXT PRIMARY KEY NOT NULL
);
