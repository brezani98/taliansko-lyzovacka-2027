import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveReader, priorDate } from '../public/assets/cameras.mjs';

test('archív načíta šesť záberov a pokračuje staršími dňami', async () => {
  const days = [];
  const reader = archiveReader({
    provider: 'panomax', id: 1, now: new Date('2027-02-05T12:00:00Z'),
    dayLoader: async (_, date) => {
      days.push(date);
      return Array.from({ length: 4 }, (_, i) => ({ date, src: `https://example.com/${date}/${i}` }));
    },
    photoLoader: async (src) => !src.endsWith('/1'),
  });
  const first = await reader.take(6);
  assert.equal(first.length, 6);
  assert.deepEqual(days, ['2027-02-05', '2027-02-04']);
  const older = await reader.take(1, new Set(first.map(({ src }) => src)));
  assert.equal(older.length, 1);
  assert.ok(!first.some(({ src }) => src === older[0].src));
  assert.equal(priorDate('2027-02-01', 1), '2027-01-31');
});
