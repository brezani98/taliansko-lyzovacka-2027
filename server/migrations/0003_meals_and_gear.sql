CREATE TABLE IF NOT EXISTS meal_votes (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  meal TEXT NOT NULL,
  choice TEXT NOT NULL,
  PRIMARY KEY (account_id, day, meal)
);
CREATE INDEX IF NOT EXISTS meal_votes_group ON meal_votes(day, meal, choice);

CREATE TABLE IF NOT EXISTS shared_gear (
  item TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE
);
