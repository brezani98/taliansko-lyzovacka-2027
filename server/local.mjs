import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import api from './api.mjs';

const root = new URL('../dist/', import.meta.url);
const data = new URL('../.local/', import.meta.url);
await mkdir(data, { recursive: true });
const sqlite = new DatabaseSync(process.env.TRIP_DB || fileURLToPath(new URL('trip.sqlite', data)));
sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
const migrations = new URL('./migrations/', import.meta.url);
for (const name of (await readdir(migrations)).filter((file) => file.endsWith('.sql')).sort()) {
  if (sqlite.prepare('SELECT name FROM local_migrations WHERE name = ?').get(name)) continue;
  const sql = await readFile(new URL(name, migrations), 'utf8');
  sqlite.exec('BEGIN');
  try {
    sqlite.exec(sql);
    sqlite.prepare('INSERT INTO local_migrations VALUES (?)').run(name);
    sqlite.exec('COMMIT');
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}
const DB = {
  prepare(query) {
    const statement = sqlite.prepare(query);
    const bind = (...values) => ({
      first: () => statement.get(...values),
      all: () => ({ results: statement.all(...values) }),
      run: () => ({ meta: statement.run(...values) }),
    });
    return { ...bind(), bind };
  },
};

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp',
  '.png': 'image/png', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.geojson': 'application/geo+json',
  '.webmanifest': 'application/manifest+json',
};
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${server.address().port}`);
    if (url.pathname.startsWith('/api/')) {
      const { method, headers } = req;
      const init = { method, headers };
      if (['POST', 'PUT', 'DELETE'].includes(method) && headers['content-type']) Object.assign(init, { body: Readable.toWeb(req), duplex: 'half' });
      const response = await api.fetch(new Request(url, init), {
        DB, PASSWORD_PEPPER: process.env.PASSWORD_PEPPER || 'local-development',
        TRIP_MAP_CODE: process.env.TRIP_MAP_CODE || 'lokalna-mapa',
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const path = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
    const file = new URL(`.${path}`, root);
    if (!file.href.startsWith(root.href) || !types[file.pathname.match(/\.[^.]+$/)?.[0]]) {
      res.writeHead(404).end('Stránka sa nenašla.');
      return;
    }
    const contents = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[file.pathname.match(/\.[^.]+$/)[0]], 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : contents);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error.message);
    res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Stránku sa nepodarilo načítať.');
  }
});
server.listen(port, host, () => console.log(`Taliansko 2027 · http://${host}:${server.address().port}/`));
