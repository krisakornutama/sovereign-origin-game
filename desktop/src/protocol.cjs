// desktop/src/protocol.cjs — pure helpers for the custom `app://sovereign-origin/` scheme.
//
// The game runs from a standard, secure scheme (not file://) so ES modules, the CSP `'self'`
// directives and origin-scoped web storage behave the same way they do on the web, while the
// main process serves only files inside the resolved web root.
'use strict';

const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'sovereign-origin';
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
const APP_URL = `${APP_ORIGIN}/index.html`;

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
});

function mimeFor(filePath) {
  return MIME_TYPES[path.extname(String(filePath || '')).toLowerCase()] || 'application/octet-stream';
}

/**
 * Map an `app://sovereign-origin/...` URL to an absolute file path inside `webRoot`.
 * Returns null for other schemes/hosts, encoded traversal, backslashes, NUL bytes or paths that
 * escape the root.
 */
function resolveAppPath(webRoot, requestUrl) {
  let url;
  try {
    url = new URL(String(requestUrl));
  } catch {
    return null;
  }
  if (url.protocol !== `${APP_SCHEME}:` || url.hostname !== APP_HOST) return null;
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0') || pathname.includes('\\')) return null;
  if (pathname === '' || pathname === '/') pathname = '/index.html';
  const root = path.resolve(webRoot);
  const target = path.resolve(root, `.${pathname}`);
  const rel = path.relative(root, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return target;
}

module.exports = { APP_SCHEME, APP_HOST, APP_ORIGIN, APP_URL, MIME_TYPES, mimeFor, resolveAppPath };
