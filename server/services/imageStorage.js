const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Readable } = require('node:stream');
const { AppError } = require('../middleware/errors');
const { getConfig } = require('../config/env');

const CLOUDINARY_PUBLIC_ID_PREFIX = 'campusconnect-listing-';

function actualImageType(buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function imageStorageError() {
  return new AppError(502, 'IMAGE_STORAGE_UNAVAILABLE', 'Image storage is temporarily unavailable. Please try again later.');
}

function assertCloudinaryConfigured(config) {
  const credentials = config.cloudinary || {};
  if (![credentials.cloudName, credentials.apiKey, credentials.apiSecret].every((value) => typeof value === 'string' && value.trim())) {
    throw new AppError(503, 'IMAGE_STORAGE_NOT_CONFIGURED', 'Cloudinary image storage is required but is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
  }
  return credentials;
}

function createImageStorage({ cloudinaryClient, fileSystem = fs } = {}) {
  function getCloudinary(config) {
    const credentials = assertCloudinaryConfigured(config);
    const client = cloudinaryClient || require('cloudinary').v2;
    client.config({
      cloud_name: credentials.cloudName,
      api_key: credentials.apiKey,
      api_secret: credentials.apiSecret,
      secure: true
    });
    return client;
  }

  async function uploadToCloudinary(file, config) {
    const client = getCloudinary(config);
    const publicId = `${CLOUDINARY_PUBLIC_ID_PREFIX}${randomUUID()}`;
    try {
      const result = await new Promise((resolve, reject) => {
        const stream = client.uploader.upload_stream({
          resource_type: 'image',
          public_id: publicId,
          overwrite: false
        }, (error, uploaded) => error ? reject(error) : resolve(uploaded));
        Readable.from([file.buffer]).pipe(stream);
      });
      if (!result || result.public_id !== publicId || typeof result.secure_url !== 'string' || !result.secure_url.startsWith('https://')) {
        throw new Error('Unexpected Cloudinary upload response.');
      }
      return {
        storageKey: result.public_id,
        storageProvider: 'cloudinary',
        url: result.secure_url,
        mimeType: file.mimetype,
        sizeBytes: file.size
      };
    } catch {
      throw imageStorageError();
    }
  }

  async function storeImage(file, config = getConfig()) {
    if (!file) return null;
    const mimeType = actualImageType(file.buffer);
    if (!mimeType || mimeType !== file.mimetype) throw new AppError(422, 'VALIDATION_ERROR', 'Upload must be a valid JPEG, PNG, or WebP image.');

    if (!['development', 'test'].includes(config.nodeEnv)) return uploadToCloudinary(file, config);

    const storageKey = `${randomUUID()}.${mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1]}`;
    const directory = config.uploadDir;
    await fileSystem.mkdir(directory, { recursive: true });
    await fileSystem.writeFile(path.join(directory, storageKey), file.buffer, { flag: 'wx' });
    return { storageKey, storageProvider: 'local', url: null, mimeType, sizeBytes: file.size };
  }

  async function cleanupNewUpload(image, config = getConfig()) {
    if (!image) return;
    if (image.storageProvider === 'cloudinary') {
      await destroyCloudinaryImage(image, config);
      return;
    }
    await fileSystem.unlink(path.join(config.uploadDir, image.storageKey)).catch(() => {});
  }

  async function destroyCloudinaryImage(image, config = getConfig()) {
    if (image?.storageProvider !== 'cloudinary' || !image.storageKey?.startsWith(CLOUDINARY_PUBLIC_ID_PREFIX)) return;
    const client = getCloudinary(config);
    try {
      await client.uploader.destroy(image.storageKey, { resource_type: 'image', type: 'upload', invalidate: true });
    } catch {
      throw imageStorageError();
    }
  }

  return { storeImage, cleanupNewUpload, destroyCloudinaryImage };
}

module.exports = { ...createImageStorage(), createImageStorage, actualImageType, CLOUDINARY_PUBLIC_ID_PREFIX };
