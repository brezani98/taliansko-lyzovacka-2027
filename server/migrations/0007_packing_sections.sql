ALTER TABLE personal_packing_items ADD COLUMN scope TEXT NOT NULL DEFAULT 'personal'
  CHECK (scope IN ('personal', 'packing-ready', 'packing-equipment', 'packing-clothes', 'packing-meds'));

CREATE TABLE packing_hidden (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  list TEXT NOT NULL CHECK (list IN ('packing', 'gear')),
  item TEXT NOT NULL,
  PRIMARY KEY (account_id, list, item)
);
