const { randomBytes } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs/promises');
const { before, after, test, mock } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CSRF_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_ORIGINS = 'http://127.0.0.1:5500';
process.env.MONGOMS_DOWNLOAD_DIR = path.join(__dirname, '.mongodb-binaries');
process.env.MONGOMS_ARCH = 'x64';
process.env.CAMPUS_BUILDINGS = 'OTHER';
process.env.UPLOAD_DIR = path.join(__dirname, '.uploads');
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/test-placeholder';

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const app = require('../server/app');
const User = require('../server/models/User');
const Listing = require('../server/models/Listing');
const Claim = require('../server/models/Claim');
const { connectDatabase, disconnectDatabase } = require('../server/config/database');
const imageStorage = require('../server/services/imageStorage');

const origin = 'http://127.0.0.1:5500';
let mongo;
let server;
let base;

function cookiePair(header, name) {
  const value = (header || '').split(/, (?=[^;]+=)/).find((entry) => entry.startsWith(`${name}=`));
  return value ? value.split(';', 1)[0] : '';
}

async function request(pathname, { method = 'GET', body, cookie, csrf } = {}) {
  const headers = { Origin: origin };
  if (cookie) headers.Cookie = cookie;
  if (csrf) headers['X-CSRF-Token'] = csrf;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${base}${pathname}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

async function uploadRequest(pathname, { method = 'POST', fields, image, cookie, csrf }) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value));
  form.append('image', new Blob([image.bytes], { type: image.mimeType }), image.filename);
  return fetch(`${base}${pathname}`, { method, headers: { Origin: origin, Cookie: cookie, 'X-CSRF-Token': csrf }, body: form });
}

async function session(email) {
  const login = await request('/api/v1/auth/login', { method: 'POST', body: { email, password: 'Portal-Test-Password-42' } });
  assert.equal(login.status, 200);
  const access = cookiePair(login.headers.get('set-cookie'), 'campus_access');
  const csrfResponse = await request('/api/v1/auth/csrf', { cookie: access });
  assert.equal(csrfResponse.status, 200);
  const csrf = (await csrfResponse.json()).csrfToken;
  const csrfCookie = cookiePair(csrfResponse.headers.get('set-cookie'), 'csrfToken');
  return { cookie: `${access}; ${csrfCookie}`, csrf };
}

async function account(email) {
  const registration = await request('/api/v1/auth/register', { method: 'POST', body: { fullName: 'Portal Test User', email, password: 'Portal-Test-Password-42' } });
  assert.equal(registration.status, 201);
  return session(email);
}

before(async () => {
  mongo = await MongoMemoryServer.create({ binary: { version: '7.0.14', arch: 'x64' } });
  process.env.MONGODB_URI = mongo.getUri('campusconnect');
  await connectDatabase(process.env.MONGODB_URI);
  await Promise.all([User.init(), Listing.init(), Claim.init()]);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}, { timeout: 180_000 });

after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  await mongo?.stop();
}, { timeout: 30_000 });

test('listings, claims, dashboards, admin access and workflow rules', { timeout: 180_000 }, async (t) => {
  await t.test('health reports connected MongoDB', async () => {
    const health = await request('/api/v1/health');
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json().then(({ status, database }) => ({ status, database })), { status: 'ok', database: 'connected' });
  });
  const owner = await account('listing-owner@example.invalid');
  const claimant = await account('listing-claimant@example.invalid');
  const outsider = await account('listing-outsider@example.invalid');
  await t.test('profile updates are allowlisted', async () => {
    const denied = await request('/api/v1/users/me', { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { fullName: 'Changed User', role: 'admin' } });
    assert.equal(denied.status, 422);
    const updated = await request('/api/v1/users/me', { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { fullName: 'Updated Test Owner' } });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).user.fullName, 'Updated Test Owner');
  });
  const now = new Date(Date.now() - 3600000).toISOString();
  const listingPayload = {
    title: 'Sample blue notebook', description: 'Blue cloth notebook with a small leaf pattern on the cover.',
    type: 'found', category: 'books_stationery', locationDescription: 'Quiet shared study area',
    campusBuilding: 'OTHER', campusBuildingOther: 'Unspecified building', occurredAt: now
  };

  await t.test('public search validates pagination and returns open listings only', async () => {
    const invalid = await request('/api/v1/listings?page=0');
    assert.equal(invalid.status, 422);
    const empty = await request('/api/v1/listings?keyword=%24where');
    assert.equal(empty.status, 200);
    assert.equal((await empty.json()).items.length, 0);
  });

  const created = await request('/api/v1/listings', { method: 'POST', cookie: owner.cookie, csrf: owner.csrf, body: listingPayload });
  assert.equal(created.status, 201);
  const listing = (await created.json()).listing;
  assert.equal(listing.status, 'open');
  assert.equal(listing.isOwner, true);
  assert.equal('reporterId' in listing, false);
  const listingId = listing.id;

  await t.test('listing retrieval and owner-only update are enforced', async () => {
    const publicRead = await request(`/api/v1/listings/${listingId}`);
    assert.equal(publicRead.status, 200);
    const denied = await request(`/api/v1/listings/${listingId}`, { method: 'PATCH', cookie: outsider.cookie, csrf: outsider.csrf, body: { title: 'Changed by outsider' } });
    assert.equal(denied.status, 404);
    const updated = await request(`/api/v1/listings/${listingId}`, { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { title: 'Updated blue notebook' } });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).listing.title, 'Updated blue notebook');
  });

  await t.test('owner status transitions and soft removal work', async () => {
    const payload = { ...listingPayload, title: 'Lost pencil case', type: 'lost', description: 'A teal pencil case with a plain zip and no name label.' };
    const created = await request('/api/v1/listings', { method: 'POST', cookie: owner.cookie, csrf: owner.csrf, body: payload });
    assert.equal(created.status, 201);
    const id = (await created.json()).listing.id;
    const resolved = await request(`/api/v1/listings/${id}/status`, { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { status: 'resolved' } });
    assert.equal((await resolved.json()).listing.status, 'resolved');
    const reopened = await request(`/api/v1/listings/${id}/status`, { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { status: 'open' } });
    assert.equal((await reopened.json()).listing.status, 'open');
    const removed = await request(`/api/v1/listings/${id}`, { method: 'DELETE', cookie: owner.cookie, csrf: owner.csrf });
    assert.equal((await removed.json()).listing.status, 'removed');
    assert.equal((await request(`/api/v1/listings/${id}`)).status, 404);
  });

  await t.test('image uploads verify file signatures and return a safe public URL', async () => {
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZAAAAABJRU5ErkJggg==', 'base64');
    const fields = { ...listingPayload, title: 'Image upload test' };
    const invalid = await uploadRequest('/api/v1/listings', { fields, image: { bytes: Buffer.from('not an image'), mimeType: 'image/png', filename: 'fake.png' }, cookie: owner.cookie, csrf: owner.csrf });
    assert.equal(invalid.status, 422);
    const uploaded = await uploadRequest('/api/v1/listings', { fields, image: { bytes, mimeType: 'image/png', filename: 'tiny.png' }, cookie: owner.cookie, csrf: owner.csrf });
    assert.equal(uploaded.status, 201);
    const record = (await uploaded.json()).listing;
    assert.match(record.imageUrl, /^\/uploads\/[0-9a-f-]+\.png$/i);
    const imageResponse = await fetch(`${base}${record.imageUrl}`);
    assert.equal(imageResponse.status, 200);
    assert.equal(imageResponse.headers.get('content-type'), 'image/png');
    await fs.unlink(path.join(process.env.UPLOAD_DIR, decodeURIComponent(record.imageUrl.split('/').at(-1))));

    const previousEnv = {
      nodeEnv: process.env.NODE_ENV,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      apiKey: process.env.CLOUDINARY_API_KEY,
      apiSecret: process.env.CLOUDINARY_API_SECRET
    };
    let uploadedAssetCount = 0;
    const uploadMock = mock.method(imageStorage, 'storeImage', async () => {
      const storageKey = `campusconnect-listing-test-${++uploadedAssetCount}`;
      return {
        storageKey,
        storageProvider: 'cloudinary',
        url: `https://res.cloudinary.com/test-cloud/image/upload/${storageKey}.png`,
        mimeType: 'image/png',
        sizeBytes: bytes.length
      };
    });
    const destroyMock = mock.method(imageStorage, 'destroyCloudinaryImage', async () => {});
    try {
      process.env.NODE_ENV = 'production';
      process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
      process.env.CLOUDINARY_API_KEY = 'test-api-key';
      process.env.CLOUDINARY_API_SECRET = 'test-api-secret';
      const cloudUpload = await uploadRequest('/api/v1/listings', {
        fields: { ...listingPayload, title: 'Cloudinary image test' },
        image: { bytes, mimeType: 'image/png', filename: 'cloud.png' }, cookie: owner.cookie, csrf: owner.csrf
      });
      assert.equal(cloudUpload.status, 201);
      const cloudRecord = (await cloudUpload.json()).listing;
      assert.match(cloudRecord.imageUrl, /^https:\/\/res\.cloudinary\.com\/test-cloud\//);
      let persisted = await Listing.findById(cloudRecord.id);
      assert.equal(persisted.image.storageProvider, 'cloudinary');
      assert.equal(persisted.image.url, cloudRecord.imageUrl);
      assert.match(persisted.image.storageKey, /^campusconnect-listing-/);
      const retrieved = await request(`/api/v1/listings/${cloudRecord.id}`);
      assert.equal((await retrieved.json()).listing.imageUrl, cloudRecord.imageUrl);

      const replacement = await uploadRequest(`/api/v1/listings/${cloudRecord.id}`, {
        method: 'PATCH', fields: { title: 'Cloudinary replacement test' },
        image: { bytes, mimeType: 'image/png', filename: 'replacement.png' }, cookie: owner.cookie, csrf: owner.csrf
      });
      assert.equal(replacement.status, 200);
      assert.equal(destroyMock.mock.callCount(), 1);
      const removed = await request(`/api/v1/listings/${cloudRecord.id}`, {
        method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { removeImage: true }
      });
      assert.equal(removed.status, 200);
      assert.equal((await removed.json()).listing.imageUrl, null);
      assert.equal(destroyMock.mock.callCount(), 2);
      persisted = await Listing.findById(cloudRecord.id);
      assert.equal(persisted.image, null);
    } finally {
      uploadMock.mock.restore();
      destroyMock.mock.restore();
      for (const [key, value] of [
        ['NODE_ENV', previousEnv.nodeEnv],
        ['CLOUDINARY_CLOUD_NAME', previousEnv.cloudName],
        ['CLOUDINARY_API_KEY', previousEnv.apiKey],
        ['CLOUDINARY_API_SECRET', previousEnv.apiSecret]
      ]) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  await t.test('found listing claim privacy, duplicate prevention, approval and reopen rules', async () => {
    const selfClaim = await request(`/api/v1/listings/${listingId}/claims`, { method: 'POST', cookie: owner.cookie, csrf: owner.csrf, body: { message: 'This should not be accepted as a self claim.' } });
    assert.equal(selfClaim.status, 409);
    const submitted = await request(`/api/v1/listings/${listingId}/claims`, { method: 'POST', cookie: claimant.cookie, csrf: claimant.csrf, body: { message: 'I can identify the initials written inside the front cover.' } });
    assert.equal(submitted.status, 201);
    const claim = (await submitted.json()).claim;
    const duplicate = await request(`/api/v1/listings/${listingId}/claims`, { method: 'POST', cookie: claimant.cookie, csrf: claimant.csrf, body: { message: 'A second pending claim should be rejected.' } });
    assert.equal(duplicate.status, 409);
    const privateDenied = await request(`/api/v1/claims/${claim.id}`, { cookie: outsider.cookie });
    assert.equal(privateDenied.status, 404);
    const privateAllowed = await request(`/api/v1/claims/${claim.id}`, { cookie: owner.cookie });
    assert.equal(privateAllowed.status, 200);
    const dashboard = await request('/api/v1/users/me/dashboard', { cookie: owner.cookie });
    assert.equal(dashboard.status, 200);
    assert.equal((await dashboard.json()).claimsToReview.items[0].listingTitle, 'Updated blue notebook');
    const second = await request(`/api/v1/listings/${listingId}/claims`, { method: 'POST', cookie: outsider.cookie, csrf: outsider.csrf, body: { message: 'I can identify another private mark on this item.' } });
    assert.equal(second.status, 201);
    const secondClaimId = (await second.json()).claim.id;
    const reviews = await Promise.all([claim.id, secondClaimId].map((id) => request(`/api/v1/claims/${id}/review`, { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { status: 'approved', reviewNote: 'The identifying detail matches.' } })));
    assert.deepEqual(reviews.map((response) => response.status).sort(), [200, 409]);
    const closed = await request(`/api/v1/listings/${listingId}`);
    assert.equal(closed.status, 404);
    const reopen = await request(`/api/v1/listings/${listingId}/status`, { method: 'PATCH', cookie: owner.cookie, csrf: owner.csrf, body: { status: 'open' } });
    assert.equal(reopen.status, 409);
    assert.equal(await Claim.countDocuments({ listingId, status: 'approved' }), 1);
    assert.equal(await Claim.countDocuments({ listingId, status: 'pending' }), 1);
    assert.equal(await Listing.countDocuments({ _id: listingId, status: 'resolved' }), 1);
  });

  await t.test('pending claims can be withdrawn, public registration cannot assign admin', async () => {
    const secondListing = await Listing.create({ ...listingPayload, title: 'Another found notebook', reporterId: new mongoose.Types.ObjectId(), occurredAt: new Date() });
    const pending = await request(`/api/v1/listings/${secondListing._id}/claims`, { method: 'POST', cookie: claimant.cookie, csrf: claimant.csrf, body: { message: 'I can identify a private mark inside its cover.' } });
    assert.equal(pending.status, 201);
    const claim = (await pending.json()).claim;
    const withdrawn = await request(`/api/v1/claims/${claim.id}/withdraw`, { method: 'PATCH', cookie: claimant.cookie, csrf: claimant.csrf, body: {} });
    assert.equal(withdrawn.status, 200);
    assert.equal((await withdrawn.json()).claim.status, 'withdrawn');
    const forbidden = await request('/api/v1/admin/dashboard', { cookie: claimant.cookie });
    assert.equal(forbidden.status, 403);
    const attemptedRole = await request('/api/v1/auth/register', { method: 'POST', body: { fullName: 'Attacker', email: 'role-test@example.invalid', password: 'Portal-Test-Password-42', role: 'admin' } });
    assert.equal(attemptedRole.status, 422);
  });

  await t.test('admin dashboard and statistics use protected aggregate endpoints', async () => {
    const adminHash = await bcrypt.hash('Portal-Test-Password-42', 10);
    await User.create({ fullName: 'Portal Test Admin', email: 'admin@example.invalid', passwordHash: adminHash, role: 'admin' });
    const admin = await session('admin@example.invalid');
    const dashboard = await request('/api/v1/admin/dashboard', { cookie: admin.cookie });
    assert.equal(dashboard.status, 200);
    assert.equal((await dashboard.json()).summary.listingCount, 5);
    const stats = await request('/api/v1/admin/statistics?from=2020-01-01&to=2030-01-01', { cookie: admin.cookie });
    assert.equal(stats.status, 200);
    assert.ok((await stats.json()).listingsByType.length > 0);
    const adminListings = await request('/api/v1/admin/listings?status=removed', { cookie: admin.cookie });
    assert.equal(adminListings.status, 200);
    const removedListing = (await adminListings.json()).items[0];
    const restored = await request(`/api/v1/listings/${removedListing.id}/status`, { method: 'PATCH', cookie: admin.cookie, csrf: admin.csrf, body: { status: 'open' } });
    assert.equal((await restored.json()).listing.status, 'open');
    const adminClaims = await request('/api/v1/admin/claims?status=withdrawn', { cookie: admin.cookie });
    assert.equal(adminClaims.status, 200);
  });

  await t.test('development seed is sample-only and idempotent', async () => {
    const { seedListings } = require('../server/seed/seedListings');
    const first = await seedListings();
    const second = await seedListings();
    assert.deepEqual(first, second);
    await connectDatabase(mongo.getUri('campusconnect'));
    assert.equal(await Listing.countDocuments({ isSampleData: true }), 12);
    assert.equal(await Listing.countDocuments({ isSampleData: true, status: 'open' }), 10);
    assert.equal(await User.countDocuments({ email: 'sample-owner@campusconnect.invalid' }), 1);
  });
});
