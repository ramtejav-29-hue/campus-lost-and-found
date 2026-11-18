const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { getConfig } = require('../config/env');
const { AppError } = require('./errors');

const CSRF_COOKIE = 'csrfToken';
const CSRF_TTL_MS = 15 * 60 * 1000;

function sign(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function issueCsrfToken(userId, tokenId, secret, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ sub: String(userId), jti: tokenId, exp: now + CSRF_TTL_MS, nonce: randomBytes(16).toString('base64url') })).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

function verifyCsrfToken(token, userId, tokenId, secret, now = Date.now()) {
  if (typeof token !== 'string') return false;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined || !safeEqual(signature, sign(payload, secret))) return false;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return claims.sub === String(userId) && claims.jti === tokenId && Number.isFinite(claims.exp) && claims.exp > now;
  } catch {
    return false;
  }
}

function requireCsrf(req, _res, next) {
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get('X-CSRF-Token');
  const config = getConfig();
  if (!safeEqual(cookie, header) || !verifyCsrfToken(header, req.auth?.sub, req.auth?.jti, config.csrfSecret)) {
    return next(new AppError(403, 'CSRF_VALIDATION_FAILED', 'The request could not be verified. Refresh the page and try again.'));
  }
  next();
}

module.exports = { CSRF_COOKIE, issueCsrfToken, verifyCsrfToken, requireCsrf };
