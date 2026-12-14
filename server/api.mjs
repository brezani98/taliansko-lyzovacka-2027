import { packing } from '../src/trip.mjs';

const items = new Set(packing.flatMap(([, group]) => group.map(([item]) => item)));
const tokenPattern = /^[a-f0-9]{64}$/;
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const hash = async (value) => toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
const requestOrigin = (request) => request.headers.get('Origin');

function send(request, data, status = 200) {
  const headers = {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  };
  if (requestOrigin(request)) headers['Access-Control-Allow-Origin'] = requestOrigin(request);
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(data, { status, headers });
}

async function body(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    throw new RequestError(415, 'Očakávam údaje vo formáte JSON.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, 'Chýbajú údaje.');
  const decoder = new TextDecoder();
  let length = 0;
  let raw = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 4096) {
      await reader.cancel();
      throw new RequestError(413, 'Odoslané údaje sú príliš dlhé.');
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(raw + decoder.decode());
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* The same response covers malformed JSON. */ }
  throw new RequestError(400, 'Odoslané údaje majú neplatný formát.');
}

function requiredText(value, min, max, message) {
  const cleaned = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
  if (cleaned.length < min || cleaned.length > max) throw new RequestError(400, message);
  return cleaned;
}

async function identify(request, db, required = true) {
  const auth = request.headers.get('Authorization');
  if (!auth && !required) return null;
  const token = auth?.startsWith('Bearer ') && auth.slice(7);
  const account = tokenPattern.test(token || '') && await db.prepare('SELECT id, name FROM accounts WHERE token_hash = ?').bind(await hash(token)).first();
  if (!account) throw new RequestError(401, 'Toto konto sa nepodarilo otvoriť. Použi platný osobný odkaz.');
  return account;
}

async function register(request, db, salt) {
  const name = requiredText((await body(request)).name, 2, 32, 'Prezývka musí mať 2 až 32 znakov.');
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) {
    if (!salt) throw new Error('Production rate limit secret is missing.');
    const window = Math.floor(Date.now() / 3600000);
    const client = await hash(`${salt}:${ip}`);
    const limit = await db.prepare(`INSERT INTO signup_limits (client, window, attempts) VALUES (?, ?, 1)
      ON CONFLICT(client, window) DO UPDATE SET attempts = attempts + 1 WHERE attempts < 12`).bind(client, window).run();
    if (!limit.meta.changes) throw new RequestError(429, 'Z tejto siete vzniklo veľa kont za krátky čas. Skús to o hodinu.');
    await db.prepare('DELETE FROM signup_limits WHERE window < ?').bind(window - 24).run();
  }
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const id = crypto.randomUUID();
  await db.prepare('INSERT INTO accounts (id, name, token_hash) VALUES (?, ?, ?)').bind(id, name, await hash(token)).run();
  return { id, name, token };
}

async function saveExpense(request, db, account, id) {
  const data = await body(request);
  const label = requiredText(data.label, 1, 80, 'Zadaj názov položky do 80 znakov.');
  const payer = requiredText(data.payer, 1, 40, 'Zadaj, kto platí, do 40 znakov.');
  const { cents, state } = data;
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 10000000) throw new RequestError(400, 'Zadaj sumu od 0,01 do 100 000 €.');
  if (state !== 'planned' && state !== 'paid') throw new RequestError(400, 'Zvoľ platný stav položky.');

  if (id) {
    const result = await db.prepare('UPDATE expenses SET label = ?, cents = ?, payer = ?, state = ? WHERE id = ? AND account_id = ?')
      .bind(label, cents, payer, state, id, account.id).run();
    if (!result.meta.changes) throw new RequestError(404, 'Položku môže upraviť konto, ktoré ju vytvorilo.');
    return { id };
  }

  if (!idPattern.test(data.id ?? '')) throw new RequestError(400, 'Položka má neplatný identifikátor.');
  const inserted = await db.prepare(`INSERT INTO expenses (id, account_id, label, cents, payer, state)
    SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM expenses) < 1000
    AND (SELECT COUNT(*) FROM expenses WHERE account_id = ?) < 100
    ON CONFLICT (id) DO NOTHING`).bind(data.id, account.id, label, cents, payer, state, account.id).run();
  if (!inserted.meta.changes) {
    const existing = await db.prepare('SELECT account_id FROM expenses WHERE id = ?').bind(data.id).first();
    if (existing?.account_id !== account.id) throw new RequestError(409, 'Položku sa nepodarilo pridať. Dosiahol sa limit alebo položka už existuje.');
  }
  return { id: data.id };
}

async function handle(request, env) {
  const { pathname, origin } = new URL(request.url);
  const from = requestOrigin(request);
  if (from && from !== origin && from !== env.FRONTEND_ORIGIN) return new Response(null, { status: 403 });
  if (request.method === 'OPTIONS') return send(request, null, 204);
  const route = `${request.method} ${pathname}`;
  const db = env.DB;

  try {
    if (route === 'GET /api/health') {
      await db.prepare('SELECT id FROM accounts LIMIT 1').first();
      return send(request, { ready: true });
    }
    if (route === 'POST /api/accounts') return send(request, await register(request, db, env.SIGNUP_SALT), 201);
    if (route === 'GET /api/me') return send(request, await identify(request, db));
    if (route === 'GET /api/packing') {
      const account = await identify(request, db);
      const { results } = await db.prepare('SELECT item FROM packing WHERE account_id = ?').bind(account.id).all();
      return send(request, { items: results.map(({ item }) => item) });
    }
    if (request.method === 'PUT' && pathname.startsWith('/api/packing/')) {
      const account = await identify(request, db);
      const item = pathname.slice('/api/packing/'.length);
      if (!items.has(item)) throw new RequestError(404, 'Táto položka v zozname neexistuje.');
      const { checked } = await body(request);
      if (typeof checked !== 'boolean') throw new RequestError(400, 'Vyber platný stav položky.');
      if (checked) await db.prepare('INSERT OR IGNORE INTO packing (account_id, item) VALUES (?, ?)').bind(account.id, item).run();
      else await db.prepare('DELETE FROM packing WHERE account_id = ? AND item = ?').bind(account.id, item).run();
      return send(request, { checked });
    }
    if (route === 'GET /api/expenses') {
      const account = await identify(request, db, false);
      const { results } = await db.prepare(`SELECT id, label, cents, payer, state, CAST(account_id = ? AS INTEGER) AS editable
        FROM expenses ORDER BY created_at DESC, id DESC`).bind(account?.id ?? '').all();
      return send(request, { expenses: results });
    }
    if (route === 'POST /api/expenses') return send(request, await saveExpense(request, db, await identify(request, db)), 201);
    const expenseId = pathname.match(/^\/api\/expenses\/([^/]+)$/)?.[1];
    if (request.method === 'PUT' && idPattern.test(expenseId ?? '')) {
      return send(request, await saveExpense(request, db, await identify(request, db), expenseId));
    }
    throw new RequestError(404, 'Táto služba neexistuje.');
  } catch (error) {
    if (error instanceof RequestError) return send(request, { error: error.message }, error.status);
    console.error(error.name, error.message);
    return send(request, { error: 'Ukladanie je dočasne nedostupné. Skús to neskôr.' }, 503);
  }
}

export default { fetch: handle };
