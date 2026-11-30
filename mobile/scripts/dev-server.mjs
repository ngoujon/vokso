// Aperçu de l'app dans un navigateur : sert www/ et relaie /api et /static
// vers le site (par défaut la production), pour éviter les blocages CORS d'une
// page servie depuis localhost. Les fonctions natives (partage, hors ligne,
// écran verrouillé) se replient sur leur équivalent web ou ne font rien.
//
// Usage : npm run dev   → http://localhost:4173
// Attention : « Générer l'épisode » crée un vrai épisode sur le site relayé.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const www = join(dirname(fileURLToPath(import.meta.url)), '..', 'www');
const upstream = (process.env.VOKSO_UPSTREAM || 'https://vokso.fr').replace(/\/+$/, '');
const port = Number(process.env.PORT || 4173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const FORWARDED = ['content-type', 'range', 'accept'];

async function proxy(req, res) {
  const headers = Object.fromEntries(FORWARDED.filter((name) => req.headers[name]).map((name) => [name, req.headers[name]]));
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const response = await fetch(upstream + req.url, { method: req.method, headers, body: hasBody ? Readable.toWeb(req) : undefined, duplex: 'half' });
  const out = {};
  for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    if (response.headers.has(name)) out[name] = response.headers.get(name);
  }
  res.writeHead(response.status, out);
  if (response.body) Readable.fromWeb(response.body).pipe(res); else res.end();
}

createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path.startsWith('/api/') || path.startsWith('/static/')) return await proxy(req, res);
    const file = normalize(join(www, path === '/' ? 'index.html' : path));
    if (!file.startsWith(www) || !(await stat(file).catch(() => null))?.isFile()) {
      res.writeHead(404).end('Introuvable');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(file).pipe(res);
  } catch (error) {
    if (!res.headersSent) res.writeHead(502);
    res.end(String(error));
  }
}).listen(port, '127.0.0.1', () => console.log(`Aperçu : http://localhost:${port} (données : ${upstream})`));
