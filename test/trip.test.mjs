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
    minimum: true,
    transfers: [{ from: 'Miro', to: 'Zuzka', cents: 334 }, { from: 'Samo', to: 'Zuzka', cents: 333 }],
  });
});

test('vyúčtovanie nájde optimálne tri prevody aj keď najväčšie zostatky k sebe nepasujú', () => {
  const expenses = [['A', 'X', 800], ['B', 'X', 400], ['B', 'Y', 300], ['C', 'Y', 500]]
    .map(([debtor, creditor, cents]) => ({ state: 'paid', payer: creditor, participants: [debtor], cents }));
  const result = calculateSettlement(expenses);
  assert.equal(result.transfers.length, 3);
  assert.equal(result.minimum, true);
  const repayments = result.transfers.map(({ from, to, cents }) => ({ state: 'paid', kind: 'transfer', payer: from, participants: [to], cents }));
  assert.deepEqual(calculateSettlement([...expenses, ...repayments]).transfers, []);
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
  await endpoint('/accounts', { method: 'POST', data: { name: 'Miro', password, confirmation: 'Iné heslo' }, status: 400 });
  const first = await endpoint('/accounts', { method: 'POST', data: { name: 'Miro', password, confirmation: password }, status: 201 });
  const second = await endpoint('/accounts', { method: 'POST', data: { name: 'Zuzka', password, confirmation: password }, status: 201 });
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
  await endpoint('/gear', { status: 401 });
  assert.equal((await endpoint('/gear', { token: first.token })).items[0].name, 'Miro');
  await endpoint('/gear', { method: 'PUT', token: first.token, data: { item: 'speaker', take: false } });
  assert.deepEqual((await endpoint('/gear', { token: first.token })).items, []);
  await endpoint('/shopping', { status: 401 });
  const shoppingDefault = await endpoint('/shopping', { token: first.token });
  assert.equal(shoppingDefault.canEdit, true);
  assert.ok(shoppingDefault.items.some(({ id }) => id === 'base-eggs'));
  const purchase = { id: '84c68e4c-c2cb-45a3-b87e-d210ab3d2c19', group: 'tortillas', title: 'Paprika', quantity: '2 balenia', cents: 398 };
  await endpoint('/shopping', { method: 'POST', data: purchase, status: 401 });
  await endpoint('/shopping', { method: 'POST', token: first.token, data: { ...purchase, group: 'unknown' }, status: 400 });
  assert.deepEqual(await endpoint('/shopping', { method: 'POST', token: first.token, data: purchase, status: 201 }), purchase);
  await endpoint('/shopping', { method: 'POST', token: first.token, data: purchase, status: 201 });
  const sharedShopping = await endpoint('/shopping', { token: second.token });
  assert.equal(sharedShopping.canEdit, true);
  assert.deepEqual(sharedShopping.items.filter(({ id }) => id === purchase.id), [purchase]);
  await endpoint('/shopping', { method: 'DELETE', token: second.token, data: { id: purchase.id } });
  await endpoint('/shopping', { method: 'DELETE', token: second.token, data: { id: 'base-eggs' } });
  assert.ok(!(await endpoint('/shopping', { token: first.token })).items.some(({ id }) => id === purchase.id || id === 'base-eggs'));
  await endpoint('/shopping', { method: 'PUT', token: first.token, data: { id: 'base-eggs' }, status: 404 });
  assert.ok(!(await endpoint('/shopping', { token: first.token })).items.some(({ id }) => id === 'base-eggs'));

  const newGear = { id: crypto.randomUUID(), title: 'Predlžovačka' };
  await endpoint('/gear', { method: 'POST', data: newGear, status: 401 });
  await endpoint('/gear', { method: 'POST', token: second.token, data: newGear, status: 201 });
  await endpoint('/gear', { method: 'POST', token: second.token, data: newGear, status: 201 });
  assert.deepEqual((await endpoint('/gear', { token: first.token })).customItems, [newGear]);
  assert.deepEqual((await endpoint('/gear', { token: first.token })).customItems, [newGear]);
  await endpoint('/content?scopes=packing-gear', { status: 401 });
  assert.deepEqual((await endpoint('/content?scopes=packing-gear', { token: first.token })).entries.map(({ id }) => id), [newGear.id]);
  await endpoint('/content', { method: 'PUT', token: second.token, data: { ...newGear, scope: 'packing-gear', revision: 1 }, status: 405 });
  await endpoint('/gear', { method: 'PUT', token: first.token, data: { item: newGear.id, take: true } });
  assert.ok((await endpoint('/gear', { token: first.token })).items.some(({ item }) => item === newGear.id));

  const sharedItem = { id: crypto.randomUUID(), title: 'Projektor' };
  await endpoint('/gear', { method: 'POST', token: first.token, data: sharedItem, status: 201 });
  await endpoint('/gear', { method: 'PUT', token: second.token, data: { item: sharedItem.id, take: true } });
  await endpoint('/gear', { method: 'DELETE', data: { item: sharedItem.id }, status: 401 });
  await endpoint('/gear', { method: 'DELETE', token: first.token, data: { item: sharedItem.id } });
  const sharedAfterDelete = await endpoint('/gear', { token: second.token });
  assert.ok(sharedAfterDelete.removedItems.includes(sharedItem.id));
  assert.ok(!sharedAfterDelete.customItems.some(({ id }) => id === sharedItem.id));
  assert.ok(!sharedAfterDelete.items.some(({ item }) => item === sharedItem.id));
  await endpoint('/gear', { method: 'PUT', token: second.token, data: { item: sharedItem.id, take: true }, status: 400 });

  const proposal = { scope: 'program-days', id: 'base-2027-02-05-plan', title: 'Program', details: 'Skorší príchod', revision: 0 };
  await endpoint('/content', { method: 'PUT', data: proposal, status: 405 });
  await endpoint('/content', { method: 'PUT', token: first.token, data: proposal, status: 405 });
  assert.deepEqual((await endpoint('/content?scopes=program-days')).entries, []);

  const personal = { id: crypto.randomUUID(), title: 'Náhradné rukavice' };
  const createPersonal = { method: 'POST', token: first.token, data: personal, status: 201 };
  await endpoint('/packing', { method: 'POST', data: personal, status: 401 });
  assert.deepEqual(await endpoint('/packing', createPersonal), personal);
  assert.deepEqual(await endpoint('/packing', createPersonal), personal);
  await endpoint('/packing', { ...createPersonal, token: second.token, status: 409 });
  assert.deepEqual((await endpoint('/packing', { token: first.token })).personalItems, [personal]);
  assert.deepEqual((await endpoint('/packing', { token: second.token })).personalItems, []);
  await endpoint(`/packing/${personal.id}`, { method: 'PUT', token: second.token, data: { checked: true }, status: 404 });
  await endpoint(`/packing/${personal.id}`, { method: 'PUT', token: first.token, data: { checked: true } });
  assert.ok((await endpoint('/packing', { token: first.token })).items.includes(personal.id));
  assert.deepEqual((await endpoint('/packing', { token: second.token })).items, []);
  await endpoint('/packing', { status: 401 });
  const clothes = { id: '36a5baf4-6a48-4275-9a9e-c25688dc4395', title: 'Náhradné rukavice', scope: 'packing-clothes' };
  await endpoint('/packing', { method: 'POST', token: first.token, data: { ...clothes, scope: 'gear' }, status: 400 });
  assert.deepEqual(await endpoint('/packing', { method: 'POST', token: first.token, data: clothes, status: 201 }), clothes);
  assert.ok((await endpoint('/packing', { token: first.token })).personalItems.some(({ id, scope }) => id === clothes.id && scope === 'packing-clothes'));
  const removePacking = (token, item, status = 200) =>
    endpoint('/packing', { method: 'DELETE', token, data: { item }, status });
  await removePacking(undefined, 'skis', 401);
  await removePacking(second.token, clothes.id, 404);
  await removePacking(first.token, clothes.id);
  await removePacking(first.token, personal.id);
  await removePacking(first.token, 'skis');
  const afterDelete = await endpoint('/packing', { token: first.token });
  assert.deepEqual(afterDelete.personalItems, []);
  assert.ok(!afterDelete.items.includes(personal.id));
  assert.ok(afterDelete.deletedItems.includes('skis'));
  assert.deepEqual((await endpoint('/packing', { token: second.token })).deletedItems, []);
  await endpoint('/packing-visibility', { method: 'PUT', token: first.token, data: { list: 'packing', hidden: false }, status: 404 });

  const expense = { id: crypto.randomUUID(), label: 'Nákup', cents: 1000, payer: 'Miro', state: 'paid', participants: ['Miro', 'Zuzka'] };
  await endpoint('/expenses', { method: 'POST', token: first.token, data: expense, status: 201 });
  const receipt = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0z8AAAAASUVORK5CYII=';
  await endpoint('/expenses/' + expense.id, { method: 'PUT', token: first.token, data: { ...expense, receipt, revision: 0 } });
  assert.equal((await endpoint('/expense-receipts/' + expense.id, { token: second.token })).receipt, receipt);
  await endpoint('/expense-receipts/' + expense.id, { status: 401 });
  await endpoint('/expenses/' + expense.id, { method: 'PUT', token: first.token, data: { ...expense, receipt: 'data:image/png;base64,AAAA', revision: 1 }, status: 400 });
  const expensePath = `/expenses/${expense.id}`;
  assert.equal((await endpoint('/expenses', { token: second.token })).expenses[0].editable, 1);
  await endpoint('/expenses', { status: 401 });
  await endpoint(expensePath, { method: 'PUT', token: second.token, data: { ...expense, cents: 1500, revision: 1 } });
  await endpoint(expensePath, { method: 'PUT', token: first.token, data: { ...expense, revision: 0 }, status: 409 });
  assert.equal((await endpoint('/expenses', { token: first.token })).expenses[0].cents, 1500);
  const repayment = { id: crypto.randomUUID(), label: 'Prevod', kind: 'transfer', cents: 750, state: 'paid', payer: 'Zuzka', participants: ['Miro'] };
  await endpoint('/expenses', { method: 'POST', token: second.token, data: { ...repayment, participants: ['Zuzka'] }, status: 400 });
  await endpoint('/expenses', { method: 'POST', token: second.token, data: repayment, status: 201 });
  const symmetric = await endpoint('/expenses', { token: first.token });
  assert.equal(symmetric.expenses.find(({ id }) => id === repayment.id).kind, 'transfer');
  assert.deepEqual(calculateSettlement(symmetric.expenses).transfers, []);
  await endpoint(expensePath, { method: 'DELETE', data: { revision: 2 }, status: 401 });
  await endpoint(expensePath, { method: 'DELETE', token: second.token, data: { revision: 1 }, status: 409 });
  await endpoint(expensePath, { method: 'DELETE', token: second.token, data: { revision: 2 } });
  const remaining = await endpoint('/expenses', { token: first.token });
  assert.ok(!remaining.expenses.some(({ id }) => id === expense.id));
  assert.deepEqual(calculateSettlement(remaining.expenses).transfers.length > 0, true);
  const next = 'Nové-testovacie-heslo';
  const change = { currentPassword: password, password: next, confirmation: next };
  await endpoint('/me/change-password', { method: 'PUT', data: change, status: 401 });
  await endpoint('/me/change-password', { method: 'PUT', token: first.token, data: { ...change, confirmation: password }, status: 400 });
  await endpoint('/me/change-password', { method: 'PUT', token: first.token, data: { ...change, currentPassword: 'nesprávne' }, status: 401 });
  const changed = await endpoint('/me/change-password', { method: 'PUT', token: first.token, data: change });
  await endpoint('/me', { token: first.token, status: 401 });
  await endpoint('/sessions', { method: 'POST', data: { name: 'Miro', password }, status: 401 });
  assert.equal((await endpoint('/sessions', { method: 'POST', data: { name: 'Miro', password: next } })).id, first.id);
  assert.equal((await endpoint('/me', { token: changed.token })).id, first.id);
  assert.equal((await endpoint('/me', { token: second.token })).id, second.id);
});
