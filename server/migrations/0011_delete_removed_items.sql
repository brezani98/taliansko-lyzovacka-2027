-- Permanently remove previously deleted custom entries.
DELETE FROM packing
WHERE EXISTS (
  SELECT 1 FROM packing_hidden h
  WHERE h.account_id = packing.account_id AND h.list = 'packing' AND h.item = packing.item
);

DELETE FROM personal_packing_items
WHERE EXISTS (
  SELECT 1 FROM packing_hidden h
  WHERE h.account_id = personal_packing_items.account_id
    AND h.list = 'packing' AND h.item = personal_packing_items.id
);

DELETE FROM shopping_items
WHERE id IN (SELECT id FROM shopping_removed);
