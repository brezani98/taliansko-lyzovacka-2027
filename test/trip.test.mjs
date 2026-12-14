import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { calculateSettlement } from '../public/assets/split.mjs';

test('rozúčtovanie zaplatených výdavkov sedí na cent', () => {
  assert.deepEqual(calculateSettlement([
    { state: 'paid', cents: 1000, payer: 'Zuzka', participants: ['Miro', 'Zuzka', 'Samo'] },
    { state: 'planned', cents: 900, payer: 'Miro', participants: ['Zuzka'] },
    { state: 'paid', cents: 700, payer: 'SAMO', participants: [] },
  ]), {
    included: 1,
    transfers: [{ from: 'Miro', to: 'Zuzka', cents: 334 }, { from: 'Samo', to: 'Zuzka', cents: 333 }],
  });
});

test('konto, súkromné balenie a mapa, hlasovanie a spoločné veci', { timeout: 15000 }, async (t) => {
  const server = spawn(process.execPath, ['server/local.mjs'], {
    env: { ...process.env, PORT: '0', TRIP_DB: ':memory:', TRIP_MAP_CODE: 'mapa-pre-test' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => server.kill());
  const [output] = await once(server.stdout, 'data');
  const base = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(base);
  async function endpoint(path, { method = 'GET', token, data, room, status = 200 } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (data) headers['Content-Type'] = 'application/json';
    if (room) headers['X-Trip-Map-Code'] = room;
    const response = await fetch(`${base}/api${path}`, { method, headers, body: JSON.stringify(data) });
    assert.equal(response.status, status, `${method} ${path}`);
    return response.status === 204 ? null : response.json();
  }
  const password = 'Testovacie-heslo-2027';
  const first = await endpoint('/accounts', { method: 'POST', data: { name: 'Miro', password }, status: 201 });
  const second = await endpoint('/accounts', { method: 'POST', data: { name: 'Zuzka', password }, status: 201 });
  const entered = await endpoint('/sessions', { method: 'POST', data: { name: 'MIRO', password } });
  assert.equal(entered.id, first.id);
  await endpoint('/sessions', { method: 'POST', data: { name: 'Miro', password: 'Zlé heslo' }, status: 401 });
  await endpoint('/packing/skis', { method: 'PUT', token: entered.token, data: { checked: true } });
  assert.deepEqual((await endpoint('/packing', { token: first.token })).items, ['skis']);
  assert.deepEqual((await endpoint('/packing', { token: second.token })).items, []);
  await endpoint('/sessions', { method: 'DELETE', token: entered.token, status: 204 });
  await endpoint('/me', { token: entered.token, status: 401 });

  const room = 'mapa-pre-test';
  const share = crypto.randomUUID();
  const data = { share, latitude: 46.38742, longitude: 13.4727, accuracy: 18 };
  await endpoint('/locations', { room, status: 401 });
  await endpoint('/locations', { token: second.token, room: 'ine', status: 403 });
  await endpoint('/locations', { method: 'POST', token: first.token, room, data });
  const { positions } = await endpoint('/locations', { token: second.token, room });
  assert.equal(positions[0].name, 'Miro');
  assert.equal(positions[0].latitude, 46.3874);
  await endpoint('/locations', { method: 'DELETE', token: first.token, room, data: { share } });
  assert.deepEqual((await endpoint('/locations', { token: second.token, room })).positions, []);
  await endpoint('/locations', { method: 'PUT', token: first.token, room, data, status: 409 });

  const vote = { day: '2027-02-05', meal: 'breakfast', choice: 'eggs' };
  await endpoint('/meals', { method: 'PUT', token: first.token, data: vote });
  await endpoint('/meals', { method: 'PUT', token: first.token, data: { ...vote, choice: 'ham' } });
  await endpoint('/meals', { method: 'PUT', token: second.token, data: { ...vote, choice: 'ham' } });
  assert.deepEqual((await endpoint('/meals')).totals, [{ ...vote, choice: 'ham', votes: 2 }]);
  await endpoint('/gear', { method: 'PUT', token: first.token, data: { item: 'speaker', take: true } });
  await endpoint('/gear', { method: 'PUT', token: second.token, data: { item: 'speaker', take: true }, status: 409 });
  assert.equal((await endpoint('/gear')).items[0].name, 'Miro');
  await endpoint('/gear', { method: 'PUT', token: first.token, data: { item: 'speaker', take: false } });
  assert.deepEqual((await endpoint('/gear')).items, []);

  const scope = 'program-days';
  const proposal = { scope, id: 'base-2027-02-05-plan', title: 'Program', details: 'Skorší príchod', revision: 0 };
  await endpoint('/content', { method: 'PUT', data: proposal, status: 401 });
  const initial = await endpoint('/content', { method: 'PUT', token: first.token, data: proposal });
  assert.equal(initial.revision, 1);
  const changed = await endpoint('/content', { method: 'PUT', token: second.token, data: { ...initial, details: 'Zmena programu' } });
  assert.equal(changed.editor, 'Zuzka');
  await endpoint('/content', { method: 'PUT', token: first.token, data: initial, status: 409 });
  assert.equal((await endpoint(`/content?scopes=${scope}`)).entries[0].details, 'Zmena programu');

  const addition = { id: crypto.randomUUID(), title: 'Náhradné rukavice', details: '', revision: 0 };
  await endpoint('/content', { method: 'PUT', token: second.token, data: { ...addition, scope: 'packing-equipment' } });
  await endpoint(`/packing/${addition.id}`, { method: 'PUT', token: first.token, data: { checked: true } });
  assert.ok((await endpoint('/packing', { token: first.token })).items.includes(addition.id));
  assert.deepEqual((await endpoint('/packing', { token: second.token })).items, []);

  const newDish = { ...addition, id: crypto.randomUUID(), scope: 'food-dinner', title: 'Domáce šúľance' };
  await endpoint('/content', { method: 'PUT', token: first.token, data: newDish });
  await endpoint('/meals', { method: 'PUT', token: second.token, data: { ...vote, meal: 'dinner', choice: newDish.id } });
  const newGear = { ...addition, id: crypto.randomUUID(), scope: 'packing-gear', title: 'Predlžovačka' };
  await endpoint('/content', { method: 'PUT', token: second.token, data: newGear });
  await endpoint('/gear', { method: 'PUT', token: first.token, data: { item: newGear.id, take: true } });

  const expense = { id: crypto.randomUUID(), label: 'Nákup', cents: 1000, payer: 'Miro', state: 'paid', participants: ['Miro', 'Zuzka'] };
  await endpoint('/expenses', { method: 'POST', token: first.token, data: expense, status: 201 });
  const expensePath = `/expenses/${expense.id}`;
  assert.equal((await endpoint('/expenses', { token: second.token })).expenses[0].editable, 1);
  assert.equal((await endpoint('/expenses')).expenses[0].editable, 0);
  await endpoint(expensePath, { method: 'PUT', token: second.token, data: { ...expense, cents: 1500, revision: 0 } });
  await endpoint(expensePath, { method: 'PUT', token: first.token, data: { ...expense, revision: 0 }, status: 409 });
  assert.equal((await endpoint('/expenses')).expenses[0].cents, 1500);
});
