#!/usr/bin/env node
// scripts/serve.mjs — zero-dependency static file server for local development.
// Usage: npm run dev   (PORT=5173 by default, override with PORT / HOST env vars)

import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }
  let target;
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      send(res, 400, 'Bad Request');
      return;
    }
    if (pathname.includes('\0')) {
      send(res, 400, 'Bad Request');
      return;
    }
    // Never serve VCS internals / dotfiles from the repo root.
    if (pathname.split(/[\\/]+/).some((seg) => seg === '.git' || seg === '.qa' || seg === 'node_modules')) {
      send(res, 403, 'Forbidden');
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    target = resolve(join(ROOT, normalize(pathname)));
    // Path traversal guard: resolved target must stay inside ROOT.
    if (target !== ROOT && !target.startsWith(ROOT + sep)) {
      send(res, 403, 'Forbidden');
      return;
    }

    let st;
    try {
      st = statSync(target);
    } catch {
      send(res, 404, `404 Not Found — ${url.pathname}`);
      return;
    }
    if (st.isDirectory()) {
      target = join(target, 'index.html');
      try {
        st = statSync(target);
      } catch {
        send(res, 404, `404 Not Found — ${url.pathname}`);
        return;
      }
    }
    if (!st.isFile()) {
      send(res, 404, '404 Not Found');
      return;
    }

    const type = MIME[extname(target).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': String(st.size),
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(target);
    stream.on('error', () => {
      if (!res.headersSent) send(res, 500, 'Internal Server Error');
      else res.destroy();
    });
    stream.pipe(res);
  } catch (err) {
    console.error('[serve] error:', err && err.message ? err.message : err);
    if (!res.headersSent) send(res, 500, 'Internal Server Error');
    else res.destroy();
  }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`[serve] port ${PORT} is already in use — try: PORT=${PORT + 1} npm run dev`);
  } else {
    console.error('[serve] failed to start:', err && err.message ? err.message : err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Sovereign Origin OS — dev server running`);
  console.log(`  local:  http://localhost:${PORT}/`);
  console.log(`  root:   ${ROOT}`);
  console.log(`  stop:   Ctrl+C`);
});
