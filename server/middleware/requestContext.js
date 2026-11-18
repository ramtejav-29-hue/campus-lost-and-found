const { randomUUID } = require('node:crypto');
const { AppError } = require('./errors');

function parseCookies(header = '') {
  const cookies = Object.create(null);
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    try { cookies[name] = decodeURIComponent(value); }
    catch { cookies[name] = value; }
  }
  return cookies;
}

function requestContext(req, res, next) {
  req.requestId = randomUUID();
  res.set('X-Request-Id', req.requestId);
  req.cookies = parseCookies(req.headers.cookie);
  next();
}

function createCorsMiddleware(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.get('Origin');
    res.vary('Origin');
    if (origin && !allowed.has(origin)) {
      return next(new AppError(403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed to access the portal API.'));
    }
    if (origin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Access-Control-Allow-Credentials', 'true');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
      res.set('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
}

function requireAllowedOrigin(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, _res, next) => {
    const origin = req.get('Origin');
    if (origin && !allowed.has(origin)) {
      return next(new AppError(403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed to access the portal API.'));
    }
    next();
  };
}

module.exports = { requestContext, createCorsMiddleware, requireAllowedOrigin, parseCookies };
