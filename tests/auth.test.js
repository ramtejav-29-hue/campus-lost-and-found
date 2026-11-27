const { randomBytes } = require('node:crypto');
const path = require('node:path');
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const express = require('express');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CSRF_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_ORIGINS = 'http://127.0.0.1:5500';
process.env.MONGOMS_DOWNLOAD_DIR = path.join(__dirname, '.mongodb-binaries');
// MongoDB does not publish Windows ARM64 archives; Windows can run its x64 binary under emulation.
process.env.MONGOMS_ARCH = 'x64';

const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../server/app');
const User = require('../server/models/User');
const { connectDatabase, disconnectDatabase } = require('../server/config/database');
const { authenticate } = require('../server/middleware/authenticate');
const { authorize } = require('../server/middleware/authorize');
const { requestContext } = require('../server/middleware/requestContext');
const { getConfig } = require('../server/config/env');

const browserOrigin = 'http://127.0.0.1:5500';
const testPassword = 'PhaseFour-Test-Password-42';
let mongo;
let apiServer;
let probeServer;
let apiBase;
let probeBase;
let studentCookie;
let csrfCookie;
let csrfToken;
let studentId;

function cookiePair(setCookieHeader, name) {
  const value = (setCookieHeader || '').split(/, (?=[^;]+=)/).find((entry) => entry.startsWith(`${name}=`));
  return value ? value.split(';', 1)[0] : '';
}

async function send(base, path, { method = 'GET', body, cookie, csrf, origin = browserOrigin } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: '7.0.14', arch: 'x64' } });
  await connectDatabase(mongo.getUri());
  apiServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => apiServer.once('listening', resolve));
  apiBase = `http://127.0.0.1:${apiServer.address().port}`;

  const probe = express();
  probe.use(requestContext);
  probe.get('/admin-only', authenticate, authorize('admin'), (req, res) => res.json({ role: req.user.role }));
  probeServer = probe.listen(0, '127.0.0.1');
  await new Promise((resolve) => probeServer.once('listening', resolve));
  probeBase = `http://127.0.0.1:${probeServer.address().port}`;
}, { timeout: 180_000 });

after(async () => {
  for (const server of [apiServer, probeServer]) {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDatabase();
  await mongo?.stop();
}, { timeout: 30_000 });

test('registration, password storage, login, protected profile, role checks and logout', { timeout: 180_000 }, async (t) => {
  const invalid = await send(apiBase, '/api/v1/auth/register', {
    method: 'POST', body: { fullName: 'A', email: 'not-an-email', password: 'short' }
  });
  assert.equal(invalid.status, 422);
  assert.equal((await invalid.json()).error.code, 'VALIDATION_ERROR');

  const attemptedAdmin = await send(apiBase, '/api/v1/auth/register', {
    method: 'POST', body: { fullName: 'Sample Admin', email: 'admin-attempt@example.edu', password: testPassword, role: 'admin' }
  });
  assert.equal(attemptedAdmin.status, 422, 'public registration must reject a role field');

  const registration = await send(apiBase, '/api/v1/auth/register', {
    method: 'POST', origin: 'http://127.0.0.1:3000', body: { fullName: 'Sample Student', email: ' Sample.Student@example.edu ', password: testPassword }
  });
  assert.equal(registration.status, 201);
  assert.equal(registration.headers.get('access-control-allow-origin'), 'http://127.0.0.1:3000');
  assert.equal(registration.headers.get('access-control-allow-credentials'), 'true');
  const registered = await registration.json();
  assert.equal(registered.user.role, 'student');
  assert.equal(registered.user.email, 'sample.student@example.edu');
  assert.equal('passwordHash' in registered.user, false);
  studentId = registered.user.id;

  const persisted = await User.findById(studentId).select('+passwordHash');
  assert.ok(persisted, 'registration must persist a MongoDB document');
  assert.notEqual(persisted.passwordHash, testPassword, 'the password must not be stored as plain text');
  assert.match(persisted.passwordHash, /^\$2[aby]\$/);
  assert.equal(persisted.role, 'student');
  assert.ok(persisted.createdAt instanceof Date);
  assert.ok(persisted.updatedAt instanceof Date);

  const duplicate = await send(apiBase, '/api/v1/auth/register', {
    method: 'POST', body: { fullName: 'Duplicate Sample', email: 'sample.student@example.edu', password: testPassword }
  });
  assert.equal(duplicate.status, 409);

  const unauthenticated = await send(apiBase, '/api/v1/auth/me');
  assert.equal(unauthenticated.status, 401);
  const disallowedOrigin = await send(apiBase, '/api/v1/auth/me', { origin: 'https://untrusted.example' });
  assert.equal(disallowedOrigin.status, 403);

  const badLogin = await send(apiBase, '/api/v1/auth/login', {
    method: 'POST', body: { email: 'sample.student@example.edu', password: 'Wrong-Password-42' }
  });
  assert.equal(badLogin.status, 401);
  const badLoginBody = await badLogin.json();
  assert.equal(badLoginBody.error.code, 'INVALID_CREDENTIALS');

  const login = await send(apiBase, '/api/v1/auth/login', {
    method: 'POST', origin: 'http://localhost:3000', body: { email: 'sample.student@example.edu', password: testPassword }
  });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('access-control-allow-origin'), 'http://localhost:3000');
  assert.equal((await login.json()).user.role, 'student');
  studentCookie = cookiePair(login.headers.get('set-cookie'), 'campus_access');
  assert.ok(studentCookie);
  assert.match(login.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(login.headers.get('set-cookie'), /SameSite=Strict/i);

  const csrfResponse = await send(apiBase, '/api/v1/auth/csrf', { cookie: studentCookie });
  assert.equal(csrfResponse.status, 200);
  csrfToken = (await csrfResponse.json()).csrfToken;
  csrfCookie = cookiePair(csrfResponse.headers.get('set-cookie'), 'csrfToken');
  assert.ok(csrfToken);
  assert.ok(csrfCookie);

  const profile = await send(apiBase, '/api/v1/auth/me', { cookie: studentCookie, origin: 'http://127.0.0.1:3000' });
  assert.equal(profile.status, 200);
  assert.deepEqual(await profile.json(), { user: { id: studentId, fullName: 'Sample Student', email: 'sample.student@example.edu', role: 'student' } });
  const compatibilityProfile = await send(apiBase, '/api/v1/users/me', { cookie: studentCookie });
  assert.equal(compatibilityProfile.status, 200);

  const noCsrf = await send(apiBase, '/api/v1/auth/logout', { method: 'POST', cookie: studentCookie, body: {} });
  assert.equal(noCsrf.status, 403);

  const studentAdminAccess = await send(probeBase, '/admin-only', { cookie: studentCookie });
  assert.equal(studentAdminAccess.status, 403);

  await t.test('an admin account passes the admin authorization middleware', async () => {
    const adminHash = await bcrypt.hash(testPassword, 12);
    await User.create({ fullName: 'Test Admin', email: 'test-admin@example.edu', passwordHash: adminHash, role: 'admin' });
    const adminLogin = await send(apiBase, '/api/v1/auth/login', {
      method: 'POST', body: { email: 'test-admin@example.edu', password: testPassword }
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = cookiePair(adminLogin.headers.get('set-cookie'), 'campus_access');
    const allowed = await send(probeBase, '/admin-only', { cookie: adminCookie });
    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), { role: 'admin' });
  });

  const logoutCookie = `${studentCookie}; ${csrfCookie}`;
  const logout = await send(apiBase, '/api/v1/auth/logout', {
    method: 'POST', cookie: logoutCookie, csrf: csrfToken, body: {}
  });
  assert.equal(logout.status, 204);
  const revoked = await send(apiBase, '/api/v1/auth/me', { cookie: studentCookie });
  assert.equal(revoked.status, 401, 'logout must revoke the old access token');
});

test('development CORS includes exact local app origins while production requires explicit HTTPS origins', () => {
  const previous = {
    nodeEnv: process.env.NODE_ENV,
    clientOrigins: process.env.CLIENT_ORIGINS,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    cloudKey: process.env.CLOUDINARY_API_KEY,
    cloudSecret: process.env.CLOUDINARY_API_SECRET
  };
  try {
    process.env.NODE_ENV = 'development';
    process.env.CLIENT_ORIGINS = 'http://127.0.0.1:5500,http://localhost:5500';
    const developmentOrigins = getConfig().clientOrigins;
    for (const origin of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5500',
      'http://127.0.0.1:5500'
    ]) assert.ok(developmentOrigins.includes(origin), `development should allow ${origin}`);

    process.env.NODE_ENV = 'production';
    process.env.CLIENT_ORIGINS = 'https://campusconnect.example,http://localhost:3000,http://127.0.0.1:5500,*';
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    assert.throws(() => getConfig(), /Cloudinary image storage configuration is required.*CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET/);
    process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
    process.env.CLOUDINARY_API_KEY = 'test-api-key';
    process.env.CLOUDINARY_API_SECRET = 'test-api-secret';
    assert.deepEqual(getConfig().clientOrigins, ['https://campusconnect.example']);
  } finally {
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.clientOrigins === undefined) delete process.env.CLIENT_ORIGINS;
    else process.env.CLIENT_ORIGINS = previous.clientOrigins;
    for (const [key, value] of [
      ['CLOUDINARY_CLOUD_NAME', previous.cloudName],
      ['CLOUDINARY_API_KEY', previous.cloudKey],
      ['CLOUDINARY_API_SECRET', previous.cloudSecret]
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
