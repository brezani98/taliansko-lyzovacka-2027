CREATE TABLE IF NOT EXISTS discussion_threads (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES accounts(id),
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 120),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discussion_posts (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES discussion_threads(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES accounts(id),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 1200),
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS discussion_posts_by_thread ON discussion_posts(thread_id, created_at);
