import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBracket, getMatchup } from './src/espn.js';

const PORT = Number(process.env.PORT || 8080);
const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function serveStatic(res, pathname) {
  let p = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  if (p === '/' || !extname(p)) p = '/index.html';
  const file = join(ROOT, p);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': p === '/index.html' ? 'no-cache' : 'public, max-age=300' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const demo = url.searchParams.get('demo') === '1';
  try {
    if (url.pathname === '/healthz') return sendJson(res, 200, { ok: true });
    if (url.pathname === '/api/bracket') return sendJson(res, 200, await getBracket({ demo }));
    const m = url.pathname.match(/^\/api\/matchup\/([A-Z0-9]+)$/);
    if (m) return sendJson(res, 200, await getMatchup(m[1], { demo }));
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });
    return serveStatic(res, url.pathname);
  } catch (err) {
    const status = err.status && err.status < 600 ? err.status : 500;
    console.error(req.url, err.message);
    sendJson(res, status === 401 || status === 403 ? 502 : status, {
      error: err.message,
      authProblem: status === 401 || status === 403,
    });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`Playoffs site on :${PORT}`));
