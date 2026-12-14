import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdir, readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import api from './api.mjs';

const root = new URL('../dist/', import.meta.url);
const data = new URL('../.local/', import.meta.url);
await mkdir(data, { recursive: true });
const sqlite = new DatabaseSync(process.env.TRIP_DB || fileURLToPath(new URL('trip.sqlite', data)));
sqlite.exec(await readFile(new URL('./migrations/0001_trip.sql', import.meta.url), 'utf8'));
const DB = {
  prepare(query) {
    const statement = sqlite.prepare(query);
    return {
      bind(...values) {
        return {
          first: () => statement.get(...values),
          all: () => ({ results: statement.all(...values) }),
          run: () => ({ meta: statement.run(...values) }),
        };
      },
      first: () => statement.get(),
    };
  },
};

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (url.pathname.startsWith('/api/')) {
      const { method, headers } = req;
      const init = { method, headers };
      if (method === 'POST' || method === 'PUT') Object.assign(init, { body: Readable.toWeb(req), duplex: 'half' });
      const response = await api.fetch(new Request(url, init), { DB });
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
}).listen(port, host, () => console.log(`Taliansko 2027 · http://${host}:${port}/`));
