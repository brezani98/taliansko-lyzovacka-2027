import { packing, days, mealOptions, sharedGear } from '../src/trip.mjs';
import { shoppingDefaults, shoppingGroups } from '../src/shopping.mjs';
import { additionsLimit, sharedScopes } from '../src/shared-scopes.mjs';
import { makePassword, verifyPassword } from './passwords.mjs';

const items = new Set(packing.flatMap(([, group]) => group.map(([item]) => item)));
const tokenPattern = /^[a-f0-9]{64}$/;
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const now = () => Math.floor(Date.now() / 1000);
const mealDays = new Set(days.map(([day]) => day));
const gearItems = new Set(sharedGear.map(([item]) => item));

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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Trip-Map-Code',
  };
  if (requestOrigin(request)) headers['Access-Control-Allow-Origin'] = requestOrigin(request);
  if (status === 204) return new Response(null, { status, headers });
  return Response.json(data, { status, headers });
}

async function body(request, maxBytes = 4096) {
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
    if (length > maxBytes) {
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
  if (tokenPattern.test(token || '')) {
    const tokenHash = await hash(token);
    const account = await db.prepare(`SELECT accounts.id, name, username FROM sessions JOIN accounts ON accounts.id = sessions.account_id
      WHERE sessions.token_hash = ? AND expires > ?`).bind(tokenHash, now()).first();
    if (account) return { ...account, tokenHash, legacy: false };
    const legacy = await db.prepare('SELECT id, name, username FROM accounts WHERE token_hash = ? AND username IS NULL').bind(tokenHash).first();
    if (legacy) return { ...legacy, tokenHash, legacy: true };
  }
  throw new RequestError(401, 'Prihlásenie vypršalo alebo je neplatné. Prihlás sa znova.');
}

async function limitAuth(request, db, salt, scope, limit, checkOnly = false) {
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) {
    if (!salt) throw new Error('Production rate limit secret is missing.');
    const window = Math.floor(now() / 3600);
    const client = await hash(`${salt}:${ip}:${scope}`);
    if (checkOnly) {
      const state = await db.prepare('SELECT attempts FROM signup_limits WHERE client = ? AND window = ?').bind(client, window).first();
      if (state?.attempts >= limit) throw new RequestError(429, 'Príliš veľa pokusov z tejto siete. Skús to neskôr.');
      return;
    }
    const result = await db.prepare(`INSERT INTO signup_limits (client, window, attempts) VALUES (?, ?, 1)
      ON CONFLICT(client, window) DO UPDATE SET attempts = attempts + 1 WHERE attempts < ?`).bind(client, window, limit).run();
    if (!result.meta.changes) throw new RequestError(429, 'Príliš veľa pokusov z tejto siete. Skús to neskôr.');
  }
}

async function mapTile(request, env, pathname) {
  const match = pathname.match(/^\/api\/map-tiles\/(winter|outdoor|basic)\/256\/(\d{1,2})\/(\d{1,8})\/(\d{1,8})$/);
  if (!match) throw new RequestError(404, 'Neplatná mapová dlaždica.');
  const [, style, zText, xText, yText] = match;
  const [z, x, y] = [zText, xText, yText].map(Number);
  if (z > 20 || x >= 2 ** z || y >= 2 ** z) throw new RequestError(400, 'Neplatné súradnice mapy.');
  if (!env.MAPY_API_KEY) throw new RequestError(503, 'Mapový podklad nie je pripojený.');
  // Only the configured website can load tiles in a browser. Limit usage per network as well.
  if (!requestOrigin(request) || requestOrigin(request) !== env.FRONTEND_ORIGIN) {
    throw new RequestError(403, 'Nepovolený pôvod mapy.');
  }
  await limitAuth(request, env.DB, env.SIGNUP_SALT, 'map-tiles', 3000);
  let upstream;
  try {
    upstream = await fetch(`https://api.mapy.com/v1/maptiles/${style}/256/${z}/${x}/${y}`, {
      headers: { 'X-MAPY-API-KEY': env.MAPY_API_KEY, Referer: `${env.FRONTEND_ORIGIN}/` },
    });
  } catch { throw new RequestError(502, 'Mapový podklad je dočasne nedostupný.'); }
  const type = upstream.headers.get('Content-Type') ?? '';
  if (!upstream.ok || !type.startsWith('image/')) throw new RequestError(502, 'Mapový podklad je dočasne nedostupný.');
  return new Response(upstream.body, { headers: {
    'Content-Type': type, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': requestOrigin(request), Vary: 'Origin',
  } });
}

const username = (value) => requiredText(value, 2, 32, 'Meno musí mať 2 až 32 znakov.').normalize('NFKC').toLocaleLowerCase('sk');

function readPassword(value, create) {
  if (typeof value !== 'string' || value.length > 128 || value.length < (create ? 8 : 1)) {
    throw new RequestError(400, create ? 'Heslo musí mať 8 až 128 znakov.' : 'Zadaj heslo.');
  }
  return value;
}

function confirmedPassword(data) {
  const password = readPassword(data.password, true);
  if (password !== data.confirmation) throw new RequestError(400, 'Heslá sa nezhodujú.');
  return password;
}

async function changePassword(request, env) {
  const { DB: db, PASSWORD_PEPPER: secret } = env;
  if (!secret) throw new Error('Production password secret is missing.');
  const account = await identify(request, db);
  if (account.legacy) throw new RequestError(400, 'Najprv nastav meno a heslo konta.');
  await limitAuth(request, db, env.SIGNUP_SALT, 'change-password', 20);
  const data = await body(request);
  const current = readPassword(data.currentPassword, false);
  const password = confirmedPassword(data);
  const stored = await db.prepare('SELECT password_hash FROM accounts WHERE id = ?').bind(account.id).first();
  if (!await verifyPassword(current, stored?.password_hash, secret)) throw new RequestError(401, 'Súčasné heslo nesedí.');
  const next = await makePassword(password, secret);
  const result = await db.prepare('UPDATE accounts SET password_hash = ? WHERE id = ? AND password_hash = ?')
    .bind(next, account.id, stored.password_hash).run();
  if (!result.meta.changes) throw new RequestError(409, 'Heslo sa medzitým zmenilo. Prihlás sa znova.');
  await db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(account.id).run();
  return issueSession(db, account.id, account.name);
}

async function issueSession(db, id, name) {
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  await db.prepare('INSERT INTO sessions (token_hash, account_id, expires) VALUES (?, ?, ?)')
    .bind(await hash(token), id, now() + 60 * 86400).run();
  return { id, name, token };
}

async function credentialAccount(request, env, mode) {
  const { DB: db, PASSWORD_PEPPER: secret } = env;
  if (!secret) throw new Error('Production password secret is missing.');
  await limitAuth(request, db, env.SIGNUP_SALT, mode, mode === 'login' ? 45 : 12);
  const data = await body(request);
  const key = username(data.name);
  const password = mode === 'login' ? readPassword(data.password, false) : confirmedPassword(data);
  const existing = await db.prepare('SELECT id, name, password_hash FROM accounts WHERE username = ?').bind(key).first();
  if (mode === 'login') {
    if (!await verifyPassword(password, existing?.password_hash, secret)) throw new RequestError(401, 'Meno alebo heslo nesedí.');
    return issueSession(db, existing.id, existing.name);
  }
  const upgraded = mode === 'upgrade' ? await identify(request, db) : null;
  if (upgraded && !upgraded.legacy) throw new RequestError(409, 'Toto konto už má nastavené heslo.');
  if (existing) throw new RequestError(409, 'Toto meno už niekto používa. Skús iné.');
  const name = requiredText(data.name, 2, 32, 'Meno musí mať 2 až 32 znakov.');
  const passwordHash = await makePassword(password, secret);
  const id = upgraded?.id ?? crypto.randomUUID();
  const unusedTokenHash = await hash(crypto.randomUUID());
  const result = upgraded
    ? await db.prepare(`UPDATE OR IGNORE accounts SET name = ?, username = ?, password_hash = ?, token_hash = ?
        WHERE id = ? AND username IS NULL`).bind(name, key, passwordHash, unusedTokenHash, id).run()
    : await db.prepare(`INSERT OR IGNORE INTO accounts (id, name, username, password_hash, token_hash) VALUES (?, ?, ?, ?, ?)`)
        .bind(id, name, key, passwordHash, unusedTokenHash).run();
  if (!result.meta.changes) throw new RequestError(409, 'Zmenil sa stav konta alebo je meno obsadené. Prihlás sa alebo použi iné meno.');
  return issueSession(db, id, name);
}

function expenseParticipants(value) {
  if (!Array.isArray(value) || value.length > 30) throw new RequestError(400, 'Výdavok možno rozdeliť najviac medzi 30 ľudí.');
  const unique = new Map();
  for (const raw of value) {
    const name = requiredText(raw, 1, 40, 'Meno účastníka môže mať najviac 40 znakov.');
    const key = name.normalize('NFKC').toLocaleLowerCase('sk');
    if (!unique.has(key)) unique.set(key, name);
  }
  return JSON.stringify([...unique.values()]);
}

async function saveExpense(request, db, account, id) {
  const data = await body(request, 1400000);
  const receipt = data.receipt;
  if (receipt !== undefined && receipt !== null) {
    if (typeof receipt !== 'string' || receipt.length > 1350000 ||
      !/^data:(?:image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/]+={0,2}$/.test(receipt)) {
      throw new RequestError(400, 'Účtenka musí byť obrázok alebo PDF do 1 MB.');
    }
    const [header, encoded] = receipt.split(',');
    let bytes;
    try { bytes = atob(encoded); } catch { throw new RequestError(400, 'Neplatná účtenka.'); }
    const valid = header.includes('image/jpeg') ? bytes.startsWith('\xFF\xD8\xFF')
      : header.includes('image/png') ? bytes.startsWith('\x89PNG\r\n\x1A\n')
      : header.includes('image/webp') ? bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP'
      : bytes.startsWith('%PDF-');
    if (!valid || bytes.length > 1000000) throw new RequestError(400, 'Účtenka musí byť obrázok alebo PDF do 1 MB.');
  }
  const label = requiredText(data.label, 1, 80, 'Zadaj názov položky do 80 znakov.');
  const payer = requiredText(data.payer, 1, 40, 'Zadaj, kto platí, do 40 znakov.');
  const { cents, state, kind = 'expense' } = data;
  const participants = expenseParticipants(data.participants ?? []);
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 10000000) throw new RequestError(400, 'Zadaj sumu od 0,01 do 100 000 €.');
  if (state !== 'planned' && state !== 'paid') throw new RequestError(400, 'Zvoľ platný stav položky.');
  if (!['expense', 'transfer'].includes(kind)) throw new RequestError(400, 'Zvoľ výdavok alebo prevod.');
  const names = JSON.parse(participants);
  if (kind === 'transfer' && (state !== 'paid' || names.length !== 1 ||
    names[0].normalize('NFKC').toLocaleLowerCase('sk') === payer.normalize('NFKC').toLocaleLowerCase('sk'))) {
    throw new RequestError(400, 'Pri prevode zadaj odosielateľa a jedného iného príjemcu.');
  }
  if (kind === 'expense' && state === 'paid' && !names.length) throw new RequestError(400, 'Pridaj aspoň jedného účastníka.');

  if (id) {
    if (!Number.isInteger(data.revision) || data.revision < 0) throw new RequestError(400, 'Obnov rozpočet a otvor položku znova.');
    const result = await db.prepare(`UPDATE expenses SET label = ?, cents = ?, payer = ?, state = ?, participants = ?, kind = ?,
      receipt = CASE WHEN ? = 1 THEN ? ELSE receipt END, revision = revision + 1
      WHERE id = ? AND revision = ?`).bind(label, cents, payer, state, participants, kind, Number(receipt !== undefined), receipt ?? null, id, data.revision).run();
    if (!result.meta.changes) throw new RequestError(409, 'Položku medzitým niekto zmenil. Obnov rozpočet a skontroluj aktuálnu verziu.');
    return { id, revision: data.revision + 1 };
  }

  if (!idPattern.test(data.id ?? '')) throw new RequestError(400, 'Položka má neplatný identifikátor.');
  const inserted = await db.prepare(`INSERT INTO expenses (id, account_id, label, cents, payer, state, participants, kind, receipt)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM expenses) < 1000
    AND (SELECT COUNT(*) FROM expenses WHERE account_id = ?) < 100
    ON CONFLICT (id) DO NOTHING`).bind(data.id, account.id, label, cents, payer, state, participants, kind, receipt ?? null, account.id).run();
  if (!inserted.meta.changes) {
    const existing = await db.prepare('SELECT account_id, label, cents, payer, state, participants, kind, receipt FROM expenses WHERE id = ?').bind(data.id).first();
    if (existing?.account_id !== account.id || existing.label !== label || existing.cents !== cents ||
      existing.payer !== payer || existing.state !== state || existing.participants !== participants || existing.kind !== kind || existing.receipt !== (receipt ?? null)) {
      throw new RequestError(409, 'Položku sa nepodarilo pridať. Obnov zoznam a skontroluj uložené výdavky.');
    }
  }
  return { id: data.id };
}

async function sharedContent(request, db) {
  const scopes = new URL(request.url).searchParams.get('scopes')?.split(',') ?? [];
  const selected = [...new Set(scopes)].filter((scope) => sharedScopes.has(scope)).slice(0, 12);
  if (!selected.length) return { entries: [] };
  if (selected.some((scope) => scope.startsWith('packing-'))) await identify(request, db);
  const placeholders = selected.map(() => '?').join(',');
  const { results } = await db.prepare(`SELECT scope, shared_content.id, title, details, revision, name AS editor
    FROM shared_content JOIN accounts ON updated_by = accounts.id WHERE scope IN (${placeholders}) ORDER BY created_at, shared_content.id`)
    .bind(...selected).all();
  return { entries: results };
}

async function discussions(request, db) {
  if (request.method === 'GET') {
    const { results: threads } = await db.prepare(`SELECT t.id, t.subject, t.created_at, a.name AS author,
      (SELECT COUNT(*) FROM discussion_posts p WHERE p.thread_id = t.id) AS replies
      FROM discussion_threads t JOIN accounts a ON a.id = t.author_id ORDER BY t.created_at DESC LIMIT 100`).all();
    const { results: posts } = await db.prepare(`SELECT p.id, p.thread_id, p.message, p.created_at, a.name AS author
      FROM discussion_posts p JOIN accounts a ON a.id = p.author_id ORDER BY p.created_at`).all();
    return { threads, posts };
  }
  const account = await identify(request, db);
  const data = await body(request);
  if (data.threadId) {
    if (!idPattern.test(data.threadId)) throw new RequestError(400, 'Diskusné vlákno nemá platný identifikátor.');
    const thread = await db.prepare('SELECT id FROM discussion_threads WHERE id = ?').bind(data.threadId).first();
    if (!thread) throw new RequestError(404, 'Toto vlákno už neexistuje.');
    const message = requiredText(data.message, 1, 1200, 'Komentár musí mať najviac 1200 znakov.');
    const id = crypto.randomUUID();
    await db.prepare('INSERT INTO discussion_posts (id, thread_id, author_id, message, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, data.threadId, account.id, message, now()).run();
    return { id, threadId: data.threadId, message, author: account.name, created_at: now() };
  }
  const subject = requiredText(data.subject, 1, 120, 'Téma musí mať najviac 120 znakov.');
  const message = requiredText(data.message, 1, 1200, 'Popis musí mať najviac 1200 znakov.');
  const id = crypto.randomUUID();
  const created_at = now();
  const result = await db.prepare('INSERT INTO discussion_threads (id, author_id, subject, created_at) SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM discussion_threads) < 300')
    .bind(id, account.id, subject, created_at).run();
  if (!result.meta.changes) throw new RequestError(409, 'Dosiahol sa limit tém.');
  const postId = crypto.randomUUID();
  await db.prepare('INSERT INTO discussion_posts (id, thread_id, author_id, message, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(postId, id, account.id, message, created_at).run();
  return { thread: { id, subject, created_at, author: account.name, replies: 1 }, post: { id: postId, thread_id: id, message, created_at, author: account.name } };
}

async function containsAddition(db, id, type, scope = '') {
  if (!idPattern.test(id ?? '')) return false;
  const scopes = scope ? [scope] : [...sharedScopes].filter(([, value]) => value === type).map(([name]) => name);
  const placeholders = scopes.map(() => '?').join(',');
  return Boolean(await db.prepare(`SELECT id FROM shared_content WHERE id = ? AND scope IN (${placeholders})`).bind(id, ...scopes).first());
}

async function mapLocation(request, env) {
  const db = env.DB;
  const account = await identify(request, db);
  if (account.legacy) throw new RequestError(403, 'Najprv nastav meno a heslo v konte.');
  if (!env.TRIP_MAP_CODE) throw new RequestError(503, 'Súkromná mapa skupiny zatiaľ nie je zapnutá.');
  const code = request.headers.get('X-Trip-Map-Code');
  await limitAuth(request, db, env.SIGNUP_SALT, `map:${account.id}`, 30, true);
  if (!code || code.length > 128 || await hash(code) !== await hash(env.TRIP_MAP_CODE)) {
    await limitAuth(request, db, env.SIGNUP_SALT, `map:${account.id}`, 30);
    throw new RequestError(403, 'Kód skupiny nesedí.');
  }
  if (request.method === 'GET') {
    const { results } = await db.prepare(`SELECT accounts.id, name, latitude, longitude, accuracy, expires
      FROM positions JOIN accounts ON accounts.id = positions.account_id WHERE expires > ? ORDER BY name`).bind(now()).all();
    return { me: account.id, positions: results };
  }
  const { share, latitude, longitude, accuracy } = await body(request);
  if (!idPattern.test(share ?? '')) throw new RequestError(400, 'Chýba platný identifikátor zdieľania.');
  if (request.method === 'DELETE') {
    await db.prepare('DELETE FROM positions WHERE account_id = ? AND share_id = ?').bind(account.id, share).run();
    return { active: false };
  }
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180
    || !Number.isInteger(accuracy) || accuracy < 0 || accuracy > 100000) throw new RequestError(400, 'Poloha nemá platné súradnice.');
  const lat = Number(latitude.toFixed(4));
  const lng = Number(longitude.toFixed(4));
  if (request.method === 'POST') {
    await db.prepare(`INSERT INTO positions (account_id, share_id, latitude, longitude, accuracy, expires) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET share_id = excluded.share_id, latitude = excluded.latitude, longitude = excluded.longitude,
      accuracy = excluded.accuracy, expires = excluded.expires`).bind(account.id, share, lat, lng, accuracy, now() + 60).run();
  } else {
    const updated = await db.prepare(`UPDATE positions SET latitude = ?, longitude = ?, accuracy = ?, expires = ?
      WHERE account_id = ? AND share_id = ? AND expires > ?`).bind(lat, lng, accuracy, now() + 60, account.id, share, now()).run();
    if (!updated.meta.changes) throw new RequestError(409, 'Zdieľanie sa skončilo. Zapni ho znovu.');
  }
  return { active: true };
}

async function mealPlan(request, db) {
  const account = await identify(request, db, request.method !== 'GET');
  if (request.method === 'GET') {
    const { results: totals } = await db.prepare('SELECT day, meal, choice, COUNT(*) AS votes FROM meal_votes GROUP BY day, meal, choice').all();
    const mine = account ? (await db.prepare('SELECT day, meal, choice FROM meal_votes WHERE account_id = ?').bind(account.id).all()).results : [];
    return { totals, mine };
  }
  const { day, meal, choice } = await body(request);
  if (!mealDays.has(day) || !Object.hasOwn(mealOptions, meal)) throw new RequestError(400, 'Vyber platný deň a jedlo.');
  if (choice !== '' && !mealOptions[meal].some(([id]) => id === choice) && !await containsAddition(db, choice, 'meal', `food-${meal}`)) {
    throw new RequestError(400, 'Táto voľba v jedálnom pláne neexistuje.');
  }
  if (choice) {
    await db.prepare(`INSERT INTO meal_votes (account_id, day, meal, choice) VALUES (?, ?, ?, ?)
      ON CONFLICT (account_id, day, meal) DO UPDATE SET choice = excluded.choice`).bind(account.id, day, meal, choice).run();
  } else {
    await db.prepare('DELETE FROM meal_votes WHERE account_id = ? AND day = ? AND meal = ?').bind(account.id, day, meal).run();
  }
  return { choice };
}

async function newListItem(request) {
  const { id, title, scope } = await body(request);
  if (typeof id !== 'string' || !idPattern.test(id)) throw new RequestError(400, 'Položka má neplatný identifikátor.');
  return { id, title: requiredText(title, 1, 160, 'Zadaj názov do 160 znakov.'), scope };
}

async function addPersonalItem(request, db, account) {
  const { id, title, scope = 'personal' } = await newListItem(request);
  if (!['personal', 'packing-ready', 'packing-equipment', 'packing-clothes', 'packing-meds'].includes(scope)) {
    throw new RequestError(400, 'Vyber platnú sekciu balenia.');
  }
  const saved = await db.prepare(`INSERT INTO personal_packing_items (id, account_id, title, created_at, scope)
    SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM personal_packing_items WHERE account_id = ?) < ?
    ON CONFLICT DO NOTHING`).bind(id, account.id, title, now(), scope, account.id, additionsLimit).run();
  if (!saved.meta.changes) {
    const existing = await db.prepare('SELECT title, scope FROM personal_packing_items WHERE id = ? AND account_id = ?')
      .bind(id, account.id).first();
    if (existing?.title !== title || existing.scope !== scope) throw new RequestError(409, 'Položku sa nepodarilo pridať. Môžeš mať najviac 50 osobných položiek.');
  }
  return scope === 'personal' ? { id, title } : { id, title, scope };
}

async function hiddenItems(db, accountId, list) {
  const { results } = await db.prepare('SELECT item FROM packing_hidden WHERE account_id = ? AND list = ?')
    .bind(accountId, list).all();
  return results.map(({ item }) => item);
}

async function deletePackingItem(request, db) {
  const account = await identify(request, db);
  const { item } = await body(request);
  if (typeof item !== 'string') throw new RequestError(400, 'Vyber platnú položku.');
  const personal = idPattern.test(item) && await db.prepare('SELECT id FROM personal_packing_items WHERE id = ? AND account_id = ?')
    .bind(item, account.id).first();
  if (personal) {
    await db.prepare('DELETE FROM personal_packing_items WHERE id = ? AND account_id = ?').bind(item, account.id).run();
    await db.prepare('DELETE FROM packing WHERE account_id = ? AND item = ?').bind(account.id, item).run();
    await db.prepare("DELETE FROM packing_hidden WHERE account_id = ? AND list = 'packing' AND item = ?").bind(account.id, item).run();
    return { deleted: true };
  }
  if (!items.has(item) && !await containsAddition(db, item, 'packing')) {
    throw new RequestError(404, 'Táto položka v zozname neexistuje.');
  }
  // Built-in items live in the source list. Record their permanent deletion for this account.
  await db.prepare("INSERT OR IGNORE INTO packing_hidden (account_id, list, item) VALUES (?, 'packing', ?)")
    .bind(account.id, item).run();
  await db.prepare('DELETE FROM packing WHERE account_id = ? AND item = ?').bind(account.id, item).run();
  return { deleted: true };
}

async function addSharedGear(request, db, account) {
  const { id, title } = await newListItem(request);
  const saved = await db.prepare(`INSERT INTO shared_content (scope, id, title, updated_by, created_at)
    SELECT 'packing-gear', ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM shared_content
      WHERE scope = 'packing-gear' AND substr(id, 1, 5) <> 'base-') < ?
    ON CONFLICT DO NOTHING`).bind(id, title, account.id, now(), additionsLimit).run();
  if (!saved.meta.changes) {
    const existing = await db.prepare(`SELECT title, updated_by FROM shared_content WHERE scope = 'packing-gear' AND id = ?`).bind(id).first();
    if (existing?.title !== title || existing.updated_by !== account.id) {
      throw new RequestError(409, 'Vec sa nepodarilo pridať. Zoznam môže mať najviac 50 pridaných spoločných vecí.');
    }
  }
  return { id, title };
}

async function removedGear(db) {
  const { results } = await db.prepare("SELECT id FROM shared_content WHERE scope = 'packing-gear-removed'").all();
  return new Set(results.map(({ id }) => id.slice('base-removed-'.length)));
}

async function gearPlan(request, db) {
  const account = await identify(request, db);
  const removed = await removedGear(db);
  if (request.method === 'GET') {
    const { results } = await db.prepare(`SELECT item, accounts.name, CAST(account_id = ? AS INTEGER) AS mine
      FROM shared_gear JOIN accounts ON accounts.id = shared_gear.account_id`).bind(account?.id ?? '').all();
    const { results: customItems } = await db.prepare(`SELECT id, title FROM shared_content
      WHERE scope = 'packing-gear' AND substr(id, 1, 5) <> 'base-' ORDER BY created_at, id`).all();
    return { items: results.filter(({ item }) => !removed.has(item)),
      customItems: customItems.filter(({ id }) => !removed.has(id)), removedItems: [...removed],
      hiddenItems: account ? await hiddenItems(db, account.id, 'gear') : [] };
  }
  if (request.method === 'DELETE') {
    const { item } = await body(request);
    if (typeof item !== 'string' || (!removed.has(item) && !gearItems.has(item) && !await containsAddition(db, item, 'gear'))) {
      throw new RequestError(400, 'Vyber platnú vec zo zoznamu.');
    }
    await db.prepare(`INSERT OR IGNORE INTO shared_content (scope, id, title, updated_by, created_at)
      VALUES ('packing-gear-removed', ?, 'Odstránené', ?, ?)`).bind('base-removed-' + item, account.id, now()).run();
    await db.prepare('DELETE FROM shared_gear WHERE item = ?').bind(item).run();
    await db.prepare("DELETE FROM shared_content WHERE scope = 'packing-gear' AND id = ?").bind(item).run();
    return { removed: true };
  }
  const { item, take } = await body(request);
  if (typeof take !== 'boolean' || removed.has(item) || (!gearItems.has(item) && !await containsAddition(db, item, 'gear'))) throw new RequestError(400, 'Vyber platnú vec zo zoznamu.');
  if (!take) {
    await db.prepare('DELETE FROM shared_gear WHERE item = ? AND account_id = ?').bind(item, account.id).run();
    return { taken: false };
  }
  const claim = await db.prepare('INSERT OR IGNORE INTO shared_gear VALUES (?, ?)').bind(item, account.id).run();
  if (!claim.meta.changes) {
    const old = await db.prepare('SELECT account_id FROM shared_gear WHERE item = ?').bind(item).first();
    if (old?.account_id !== account.id) throw new RequestError(409, 'Túto vec už berie niekto zo skupiny.');
  }
  return { taken: true };
}

const shoppingDefaultIds = new Set(shoppingDefaults.map(({ id }) => id));

async function shoppingPlan(request, db) {
  const account = await identify(request, db);
  if (request.method === 'GET') {
    const { results: added } = await db.prepare(`SELECT id, group_id AS "group", title, quantity, cents
      FROM shopping_items ORDER BY created_at, id`).all();
    const { results: removed } = await db.prepare('SELECT id FROM shopping_removed').all();
    const excluded = new Set(removed.map(({ id }) => id));
    return { items: [...shoppingDefaults, ...added].filter(({ id }) => !excluded.has(id)), canEdit: Boolean(account) };
  }
  const data = await body(request);
  const { id } = data;
  if (request.method === 'POST') {
    const { group, cents } = data;
    if (typeof id !== 'string' || !idPattern.test(id) || !shoppingGroups.has(group)
      || (cents !== null && (!Number.isInteger(cents) || cents < 0 || cents > 100000))) {
      throw new RequestError(400, 'Skontroluj skupinu a odhad ceny do 1 000 €.');
    }
    const title = requiredText(data.title, 1, 160, 'Zadaj názov do 160 znakov.');
    const quantity = requiredText(data.quantity ?? '', 0, 80, 'Zadaj množstvo do 80 znakov.');
    const result = await db.prepare(`INSERT INTO shopping_items (id, group_id, title, quantity, cents, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM shopping_items WHERE id NOT IN (SELECT id FROM shopping_removed)) < 250
      ON CONFLICT DO NOTHING`).bind(id, group, title, quantity, cents, now()).run();
    if (!result.meta.changes) {
      const current = await db.prepare('SELECT group_id, title, quantity, cents FROM shopping_items WHERE id = ?').bind(id).first();
      if (!current || current.group_id !== group || current.title !== title || current.quantity !== quantity || current.cents !== cents) {
        throw new RequestError(409, 'Položku sa nepodarilo pridať. Zoznam má limit 250 pridaných položiek.');
      }
    }
    return { id, group, title, quantity, cents };
  }
  const exists = typeof id === 'string' && (shoppingDefaultIds.has(id) || (idPattern.test(id) &&
    await db.prepare('SELECT id FROM shopping_items WHERE id = ?').bind(id).first()));
  if (!exists) throw new RequestError(404, 'Položka v nákupnom zozname neexistuje.');
  if (request.method !== 'DELETE') throw new RequestError(405, 'Odstránenú položku nemožno obnoviť.');
  if (shoppingDefaultIds.has(id)) {
    await db.prepare('INSERT OR IGNORE INTO shopping_removed (id) VALUES (?)').bind(id).run();
  } else {
    await db.prepare('DELETE FROM shopping_items WHERE id = ?').bind(id).run();
    await db.prepare('DELETE FROM shopping_removed WHERE id = ?').bind(id).run();
  }
  return { id, deleted: true };
}

async function handle(request, env) {
  const { pathname, origin } = new URL(request.url);
  const from = requestOrigin(request);
  if (from && from !== origin && from !== env.FRONTEND_ORIGIN) return new Response(null, { status: 403 });
  if (request.method === 'OPTIONS') return send(request, null, 204);
  const route = `${request.method} ${pathname}`;
  const db = env.DB;

  try {
    if (request.method === 'GET' && pathname.startsWith('/api/map-tiles/')) return await mapTile(request, env, pathname);
    if (route === 'GET /api/health') {
      await db.prepare('SELECT id FROM accounts LIMIT 1').first();
      return send(request, { ready: true });
    }
    if (route === 'DELETE /api/packing') return send(request, await deletePackingItem(request, db));
    if (pathname === '/api/shopping' && ['GET', 'POST', 'DELETE'].includes(request.method)) {
      return send(request, await shoppingPlan(request, db), request.method === 'POST' ? 201 : 200);
    }
    if (route === 'POST /api/accounts') return send(request, await credentialAccount(request, env, 'register'), 201);
    if (route === 'POST /api/sessions') return send(request, await credentialAccount(request, env, 'login'));
    if (route === 'PUT /api/me/password') return send(request, await credentialAccount(request, env, 'upgrade'));
    if (route === 'PUT /api/me/change-password') return send(request, await changePassword(request, env));
    if (route === 'GET /api/me') {
      const { id, name, legacy } = await identify(request, db);
      return send(request, { id, name, legacy });
    }
    if (route === 'DELETE /api/sessions') {
      const { tokenHash } = await identify(request, db);
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
      return send(request, null, 204);
    }
    if (pathname === '/api/locations' && ['GET', 'POST', 'PUT', 'DELETE'].includes(request.method)) return send(request, await mapLocation(request, env));
    if (pathname === '/api/meals' && ['GET', 'PUT'].includes(request.method)) return send(request, await mealPlan(request, db));
    if (route === 'POST /api/gear') return send(request, await addSharedGear(request, db, await identify(request, db)), 201);
    if (pathname === '/api/gear' && ['GET', 'PUT', 'DELETE'].includes(request.method)) return send(request, await gearPlan(request, db));
    if (route === 'GET /api/content') return send(request, await sharedContent(request, db));
    if (pathname === '/api/content') throw new RequestError(405, 'Obsah plánu sa upravuje v zdrojovom kóde.');
    if (pathname === '/api/discussions' && ['GET', 'POST'].includes(request.method)) return send(request, await discussions(request, db));
    if (route === 'GET /api/packing') {
      const account = await identify(request, db);
      const { results } = await db.prepare('SELECT item FROM packing WHERE account_id = ?').bind(account.id).all();
      const { results: personalItems } = await db.prepare(`SELECT id, title, scope FROM personal_packing_items
        WHERE account_id = ? ORDER BY created_at, id`).bind(account.id).all();
      const deletedItems = await hiddenItems(db, account.id, 'packing');
      return send(request, {
        items: results.map(({ item }) => item),
        personalItems: personalItems.map(({ id, title, scope }) => scope === 'personal' ? { id, title } : { id, title, scope }),
        deletedItems,
      });
    }
    if (route === 'POST /api/packing') return send(request, await addPersonalItem(request, db, await identify(request, db)), 201);
    if (request.method === 'PUT' && pathname.startsWith('/api/packing/')) {
      const account = await identify(request, db);
      const item = pathname.slice('/api/packing/'.length);
      const deleted = await db.prepare("SELECT item FROM packing_hidden WHERE account_id = ? AND list = 'packing' AND item = ?")
        .bind(account.id, item).first();
      if (deleted) throw new RequestError(404, 'Táto položka bola odstránená.');
      if (!items.has(item)) {
        const personal = idPattern.test(item) && await db.prepare('SELECT id FROM personal_packing_items WHERE id = ? AND account_id = ?')
          .bind(item, account.id).first();
        if (!personal && !await containsAddition(db, item, 'packing')) throw new RequestError(404, 'Táto položka v zozname neexistuje.');
      }
      const { checked } = await body(request);
      if (typeof checked !== 'boolean') throw new RequestError(400, 'Vyber platný stav položky.');
      if (checked) await db.prepare('INSERT OR IGNORE INTO packing (account_id, item) VALUES (?, ?)').bind(account.id, item).run();
      else await db.prepare('DELETE FROM packing WHERE account_id = ? AND item = ?').bind(account.id, item).run();
      return send(request, { checked });
    }
    if (route === 'GET /api/expenses') {
      const account = await identify(request, db);
      const { results } = await db.prepare(`SELECT id, label, cents, payer, state, participants, kind, revision, receipt IS NOT NULL AS hasReceipt, 1 AS editable
        FROM expenses ORDER BY created_at DESC, id DESC`).all();
      const { results: accounts } = await db.prepare('SELECT name FROM accounts ORDER BY name').all();
      return send(request, { viewer: account.name, users: accounts.map(({ name }) => name), expenses: results.map((expense) => ({ ...expense, participants: JSON.parse(expense.participants) })) });
    }
    const receiptId = pathname.match(/^\/api\/expense-receipts\/([^/]+)$/)?.[1];
    if (request.method === 'GET' && idPattern.test(receiptId ?? '')) {
      await identify(request, db);
      const row = await db.prepare('SELECT receipt FROM expenses WHERE id = ?').bind(receiptId).first();
      if (!row?.receipt) throw new RequestError(404, 'Účtenka sa nenašla.');
      return send(request, { receipt: row.receipt });
    }
    if (route === 'POST /api/expenses') return send(request, await saveExpense(request, db, await identify(request, db)), 201);
    const expenseId = pathname.match(/^\/api\/expenses\/([^/]+)$/)?.[1];
    if (request.method === 'PUT' && idPattern.test(expenseId ?? '')) {
      return send(request, await saveExpense(request, db, await identify(request, db), expenseId));
    }
    if (request.method === 'DELETE' && idPattern.test(expenseId ?? '')) {
      await identify(request, db);
      const { revision } = await body(request);
      if (!Number.isInteger(revision) || revision < 0) throw new RequestError(400, 'Neplatná verzia položky.');
      const result = await db.prepare('DELETE FROM expenses WHERE id = ? AND revision = ?').bind(expenseId, revision).run();
      if (!result.meta.changes) throw new RequestError(409, 'Položka sa medzitým zmenila alebo bola odstránená.');
      return send(request, { id: expenseId, deleted: true });
    }
    throw new RequestError(404, 'Táto služba neexistuje.');
  } catch (error) {
    if (error instanceof RequestError) return send(request, { error: error.message }, error.status);
    console.error(error.name, error.message);
    return send(request, { error: 'Ukladanie je dočasne nedostupné. Skús to neskôr.' }, 503);
  }
}

export default {
  fetch: handle,
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM positions WHERE expires <= ?').bind(now()),
      env.DB.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now()),
      env.DB.prepare('DELETE FROM signup_limits WHERE window < ?').bind(Math.floor(now() / 3600) - 24),
    ]);
  },
};
