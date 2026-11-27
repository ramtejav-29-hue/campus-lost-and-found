const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Writable } = require('node:stream');
const { createImageStorage, CLOUDINARY_PUBLIC_ID_PREFIX } = require('../server/services/imageStorage');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZAAAAABJRU5ErkJggg==', 'base64');
const validFile = { buffer: png, mimetype: 'image/png', size: png.length };
const cloudConfig = {
  nodeEnv: 'production',
  uploadDir: path.join(__dirname, '.uploads', 'cloudinary-tests'),
  cloudinary: { cloudName: 'test-cloud', apiKey: 'test-api-key', apiSecret: 'test-api-secret' }
};

function mockCloudinary({ uploadError } = {}) {
  const state = { configured: null, uploads: [], destroyed: [] };
  const client = {
    config(config) { state.configured = config; },
    uploader: {
      upload_stream(options, callback) {
        const stream = new Writable({
          write(chunk, _encoding, done) { state.uploads.push(Buffer.from(chunk)); done(); }
        });
        stream.on('finish', () => {
          if (uploadError) return callback(uploadError);
          callback(null, {
            public_id: options.public_id,
            secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${options.public_id}.png`,
            bytes: png.length
          });
        });
        return stream;
      },
      async destroy(...args) { state.destroyed.push(args); return { result: 'ok' }; }
    }
  };
  return { client, state };
}

test('development uploads stay local and do not require Cloudinary credentials', async (t) => {
  const uploadDir = path.join(__dirname, '.uploads', `local-${process.pid}-${Date.now()}`);
  t.after(() => fs.rm(uploadDir, { recursive: true, force: true }));
  const storage = createImageStorage({ cloudinaryClient: { config() { throw new Error('Cloudinary must not be configured in development.'); } } });
  const stored = await storage.storeImage(validFile, { nodeEnv: 'development', uploadDir, cloudinary: {} });
  assert.equal(stored.storageProvider, 'local');
  assert.equal(stored.url, null);
  assert.equal(stored.mimeType, 'image/png');
  assert.deepEqual(await fs.readFile(path.join(uploadDir, stored.storageKey)), png);
  await storage.cleanupNewUpload(stored, { nodeEnv: 'development', uploadDir, cloudinary: {} });
  await assert.rejects(fs.access(path.join(uploadDir, stored.storageKey)));
});

test('production uploads use Cloudinary and save the secure URL metadata', async () => {
  const { client, state } = mockCloudinary();
  const storage = createImageStorage({ cloudinaryClient: client });
  const stored = await storage.storeImage(validFile, cloudConfig);
  assert.equal(stored.storageProvider, 'cloudinary');
  assert.ok(stored.storageKey.startsWith(CLOUDINARY_PUBLIC_ID_PREFIX));
  assert.match(stored.url, /^https:\/\/res\.cloudinary\.com\//);
  assert.equal(stored.sizeBytes, png.length);
  assert.equal(state.configured.cloud_name, cloudConfig.cloudinary.cloudName);
  assert.equal(state.uploads.reduce((sum, chunk) => sum + chunk.length, 0), png.length);
});

test('production upload fails clearly when Cloudinary is missing and never writes locally', async () => {
  let localWrites = 0;
  const fileSystem = {
    async mkdir() {},
    async writeFile() { localWrites += 1; }
  };
  const storage = createImageStorage({ fileSystem, cloudinaryClient: mockCloudinary().client });
  await assert.rejects(
    storage.storeImage(validFile, { ...cloudConfig, cloudinary: {} }),
    (error) => error.status === 503 && error.code === 'IMAGE_STORAGE_NOT_CONFIGURED' && /CLOUDINARY_CLOUD_NAME/.test(error.message)
  );
  assert.equal(localWrites, 0);
});

test('Cloudinary upload failures are sanitized and do not fall back to local files', async () => {
  let localWrites = 0;
  const { client, state } = mockCloudinary({ uploadError: new Error('provider failure with test-api-secret') });
  const storage = createImageStorage({
    cloudinaryClient: client,
    fileSystem: { async mkdir() {}, async writeFile() { localWrites += 1; } }
  });
  await assert.rejects(storage.storeImage(validFile, cloudConfig), (error) => {
    assert.equal(error.status, 502);
    assert.equal(error.code, 'IMAGE_STORAGE_UNAVAILABLE');
    assert.doesNotMatch(error.message, /test-api-secret|provider failure/);
    return true;
  });
  assert.equal(localWrites, 0);
  assert.equal(state.uploads.reduce((sum, chunk) => sum + chunk.length, 0), png.length);
});

test('Cloudinary cleanup only targets this application’s generated listing assets', async () => {
  const { client, state } = mockCloudinary();
  const storage = createImageStorage({ cloudinaryClient: client });
  await storage.destroyCloudinaryImage({ storageProvider: 'cloudinary', storageKey: 'unrelated/customer-asset' }, cloudConfig);
  assert.equal(state.destroyed.length, 0);
  await storage.destroyCloudinaryImage({ storageProvider: 'local', storageKey: `${CLOUDINARY_PUBLIC_ID_PREFIX}local-file` }, cloudConfig);
  assert.equal(state.destroyed.length, 0);
  const publicId = `${CLOUDINARY_PUBLIC_ID_PREFIX}owned-test-asset`;
  await storage.destroyCloudinaryImage({ storageProvider: 'cloudinary', storageKey: publicId }, cloudConfig);
  assert.deepEqual(state.destroyed, [[publicId, { resource_type: 'image', type: 'upload', invalidate: true }]]);
});
